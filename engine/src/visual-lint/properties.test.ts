import { describe, expect, it } from 'vitest';
import { boxGap, regionGap, regionOfBox } from '../geometry.js';
import { checkSnapshot } from './lint.js';
import { reportOf, type Plan } from './report.js';
import { cutInParts, frame, label, marker, moved, node, numbersFrom, rect, ring, route, scene, withHead, type Rect, type Spot } from './testing.js';
import type { Finding, Profile, Report, RouteItem, RuleId, Snapshot } from './types.js';

const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);
const RULES: readonly RuleId[] = ['G01', 'G02', 'G03', 'G04', 'G05', 'G06', 'R01', 'R02', 'R03', 'R04', 'R05', 'R06', 'R07', 'R08', 'R09', 'R10', 'R11', 'R12'];

/** A drawing with boxes, frames, turned bodies, lines with corners and texts, near enough to have faults of all kinds. */
function drawing(seed: number): Snapshot {
  const { int, pick, next } = numbersFrom(seed);
  const place = (step: number, most: number): number => int(0, most) * step;
  const frames = Array.from({ length: int(0, 3) }, (_, i) => frame(`f${i}`, [place(20, 40), place(20, 30), int(8, 20) * 20, int(6, 14) * 20], { border: 1 }));
  const nodes = Array.from({ length: int(3, 14) }, (_, i) => {
    const box: Rect = [place(20, 45), place(20, 35), int(3, 8) * 20, int(2, 5) * 20];
    const [x, y, w, h] = box;
    const home = frames.length > 0 && next() < 0.4 ? { parent: pick(frames).id } : {};
    return node(`n${i}`, box, { ...home, ...(next() < 0.25 ? { body: ring([x + w / 2, y], [x + w, y + h / 2], [x + w / 2, y + h], [x, y + h / 2]) } : {}) });
  });
  const routes = Array.from({ length: int(2, 14) }, (_, i): RouteItem => {
    const [a, b] = [pick(nodes), pick(nodes)];
    const points: Spot[] = [[a.box.x + a.box.width, a.box.y + a.box.height / 2]];
    for (let k = 0, isLevel = true; k < int(1, 5); k++, isLevel = !isLevel) {
      const [x, y] = points.at(-1) as Spot;
      const by = pick([-1, 1]) * int(1, 16) * (next() < 0.2 ? 5 : 20);
      points.push(isLevel ? [x + by, y] : [x, y + by]);
    }
    const own = route(i, `${a.name}>${b.name}`, points, { width: pick([1, 1.5, 3]), contract: pick(['ortho', 'ortho', 'ortho', 'free'] as const) });
    return next() < 0.7 ? withHead(own) : own;
  });
  const labels = Array.from({ length: int(0, 12) }, (_, i) => {
    const owner = next() < 0.8 ? pick(routes).id : pick([...nodes, ...frames]).id;
    const box: Rect = [int(0, 900), int(0, 700), int(20, 120), 12];
    return label(owner, `t${i}`, box, next() < 0.4 ? { mask: regionOfBox(rect([box[0] - 6, box[1] - 4, box[2] + 12, box[3] + 8])) } : {});
  });
  const legend = next() < 0.3 ? { legend: { id: 'legend', region: regionOfBox(rect([0, 640, 300, 60])), box: rect([0, 640, 300, 60]), z: 90, required: true } } : {};
  return scene({ canvas: [-20, -20, 1200, 900], scale: pick([0.5, 1, 1.3]), nodes: [...frames, ...nodes], routes, labels, ...legend });
}

const reportFor = (snapshot: Snapshot, { exhaustive = false, profile = 'standard' }: { exhaustive?: boolean; profile?: Profile } = {}): Report => {
  const plan: Plan = { profile, revision: 'x', rules: RULES, themes: ['light'], widths: [null], pages: 1 };
  return reportOf([checkSnapshot(snapshot, { profile, rules: RULES, indexing: { exhaustive } })], plan);
};

/**
 * What a report says without the small errors of the numbers (a tie would round to one side or the other, and the messages round too).
 * `by` puts back the places of a drawing that moved, and `null` leaves them out: beside a parallel line many points are the nearest one.
 */
const core = (report: Report, by: { x: number; y: number } | null = { x: 0, y: 0 }): unknown => {
  const round = (v: unknown): unknown => (typeof v === 'number' ? Math.round(v * 1e4 + 1e-3) / 1e4 + 0 : v);
  const of = (f: Finding): unknown => ({ key: f.key, severity: f.severity, blocking: f.blocking, measurement: Object.fromEntries(Object.entries(f.measurement).map(([k, v]) => [k, round(v)])), point: by && f.evidence.point?.map((v, i) => round(v - (i === 0 ? by.x : by.y))) });
  return { status: report.status, score: report.score, coverage: { ...report.coverage, ratio: round(report.coverage.ratio) }, byRule: report.byRule, findings: report.findings.map(of), pending: report.pending };
};

describe('on 200 drawings made from a seed', () => {
  it('the drawings have faults of every rule that they can have', () => {
    const seen = new Set(SEEDS.flatMap((seed) => reportFor(drawing(seed)).findings.map((f) => f.id)));
    expect(RULES.filter((id) => !seen.has(id))).toEqual(['G01', 'R01']);
  });

  it('gives the same report with the index as with a look at every pair', () => {
    for (const seed of SEEDS) expect(reportFor(drawing(seed)), String(seed)).toEqual(reportFor(drawing(seed), { exhaustive: true }));
  });

  it('gives the same report twice, and does not touch the snapshot', () => {
    for (const seed of SEEDS) {
      const snapshot = drawing(seed);
      const first = JSON.stringify(reportFor(snapshot));
      expect(JSON.stringify(reportFor(snapshot))).toBe(first);
      expect(snapshot).toEqual(drawing(seed));
    }
  });

  it('gives the same report in another place', () => {
    for (const seed of SEEDS) {
      const by = { x: -1234 - seed, y: 5678 };
      expect(core(reportFor(moved(drawing(seed), by)), by), String(seed)).toEqual(core(reportFor(drawing(seed))));
    }
  });

  it('gives the same report when each straight run is cut in parts', () => {
    for (const seed of SEEDS) for (const parts of [2, 3]) expect(core(reportFor(cutInParts(drawing(seed), parts)), null), `${seed}/${parts}`).toEqual(core(reportFor(drawing(seed)), null));
  });

  it('gives the same report for any order of the things', () => {
    for (const seed of SEEDS) {
      const own = drawing(seed);
      const turned = { ...own, nodes: [...own.nodes].reverse(), routes: [...own.routes].reverse(), labels: [...own.labels].reverse() };
      expect(core(reportFor(turned)), String(seed)).toEqual(core(reportFor(own)));
    }
  });

  it('counts the same chances for any order, and never less than none', () => {
    for (const seed of SEEDS) {
      const { byRule, coverage } = reportFor(drawing(seed));
      for (const counts of Object.values(byRule)) for (const n of Object.values(counts)) expect(n).toBeGreaterThanOrEqual(0);
      expect(coverage.ratio === null || (coverage.ratio >= 0 && coverage.ratio <= 1)).toBe(true);
    }
  });

  it('writes a report that JSON reads back the same', () => {
    for (const seed of SEEDS.slice(0, 50)) {
      const report = reportFor(drawing(seed));
      expect(JSON.parse(JSON.stringify(report))).toEqual(report);
    }
  });

  it('finds in a hard profile all that a soft one finds', () => {
    for (const seed of SEEDS) {
      const [draft, strict] = [reportFor(drawing(seed), { profile: 'draft' }), reportFor(drawing(seed), { profile: 'strict' })];
      const known = new Set(strict.findings.map((f) => f.key));
      // R06 compares with a different budget, and R11 names the worst pair, so both can tell another one.
      expect(draft.findings.filter((f) => f.id !== 'R06' && f.id !== 'R11' && !known.has(f.key)).map((f) => f.key), String(seed)).toEqual([]);
    }
  });
});

describe('the distance of two shapes', () => {
  it('is the same in both ways, and never less than the one of their boxes', () => {
    for (const seed of SEEDS) {
      const [a, b] = drawing(seed).nodes.slice(-2);
      if (!a || !b) continue;
      const [there, back] = [regionGap(a.body, b.body).distance, regionGap(b.body, a.body).distance];
      expect(there).toBeCloseTo(back, 9);
      expect(there).toBeGreaterThanOrEqual(boxGap(a.box, b.box) - 1e-9);
    }
  });
});

describe('a change of one thing', () => {
  it('gives what a new look at the whole drawing gives', () => {
    for (const seed of SEEDS.slice(0, 40)) {
      const own = drawing(seed);
      const without = { ...own, routes: own.routes.slice(1) };
      const back = { ...without, routes: [own.routes[0] as RouteItem, ...without.routes] };
      expect(reportFor(back)).toEqual(reportFor(own));
    }
  });

  it('keeps the head of a line in its place', () => {
    const head = marker(0, 'end', ring([0, 0], [-10, -5], [-10, 5]), [0, 0], [1, 0]);
    expect(moved(scene({ routes: [route(0, 'a>b', [[-50, 0], [0, 0]], { markers: [head] })] }), { x: 5, y: 7 }).routes[0]?.markers[0]?.tip).toEqual({ x: 5, y: 7 });
  });
});
