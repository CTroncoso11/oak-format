import { grown, type Box, type Point, type LineEnd } from '../../render/geometry.js';
import { isSeen, isUnder, pairsOf, type Check } from '../check.js';
import { apart, bottom, boxGap, boxOf, clipToBox, comesNear, cross, dot, lengthOf, lineRegionGap, mix, norm, pointSegment, regionGap, regionOfBox, right, segmentGap, segments, sharedArea, sidesOf, simplified, sub, touching, unionOf, unit, type Region } from '../../geometry.js';
import { Index, pairs } from '../indexing.js';
import { findRoute, meetingsOf, type RouteEnd } from '../../routing.js';
import type { LabelItem, MarkerItem, NodeItem, RouteItem } from '../types.js';
import { SEEN } from './common.js';
import type { Side } from '../../render/route.js';
import { center } from '../../geometry-rotation.js';

const DEGREES = 180 / Math.PI;

/** The line that says where a connection goes: its corners when it has them, and what is painted for a curve. */
export const linesOf = (route: RouteItem): Point[][] => (route.contract === 'curved' || route.corners.length === 0 ? route.subpaths.map((s) => s.points) : route.corners.map((line) => simplified(line)));

/** Whether two lines go together on purpose. */
const areTogether = (a: RouteItem | undefined, b: RouteItem | undefined): boolean =>
  a !== undefined && b !== undefined && ((a.bundle !== undefined && a.bundle === b.bundle) || a.ports?.some((port) => b.ports?.includes(port)) === true);

interface Way extends RouteItem {
  lines: Point[][];
}

const waysOf = (check: Check): readonly Way[] => check.snapshot.routes.filter((r) => r.contract !== 'band').map((r) => ({ ...r, lines: linesOf(r) }));

interface Run {
  id: string;
  box: Box;
  a: Point;
  b: Point;
  way: Way;
  line: number;
  place: number;
  /** The length of the line before it. */
  gone: number;
}

const runsOf = (check: Check): readonly Run[] =>
  check.once(waysOf).flatMap((way) => {
    let gone = 0;
    return way.lines.flatMap((points, line) => {
      // The hole between two parts of a line counts as length: what is on each side of it is not one run.
      const [end, start] = [way.lines[line - 1]?.at(-1), points[0]];
      if (end && start) gone += apart(end, start);
      return points.slice(1).map((b, i): Run => {
        const a = points[i] as Point;
        const run: Run = { id: `${way.id}/${line}/${i}`, box: boxOf([a, b]) as Box, a, b, way, line, place: i, gone };
        gone += apart(a, b);
        return run;
      });
    });
  });

export function routeOrientation(check: Check): void {
  const ways = check.once(waysOf).filter((r) => r.contract === 'ortho');
  if (ways.length === 0) return check.na();
  for (const way of ways) {
    let worst: { off: number; a: Point; b: Point } | undefined;
    for (const line of way.lines) {
      for (let i = 1; i < line.length; i++) {
        const [a, b] = [line[i - 1] as Point, line[i] as Point];
        const off = Math.min(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
        if (off > (worst?.off ?? 0.01)) worst = { off, a, b };
      }
    }
    if (!worst) {
      check.pass();
      continue;
    }
    const { off, a, b } = worst;
    const angle = Math.atan2(off, Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y))) * DEGREES;
    check.fail({ severity: 'high', on: [way.id], measurement: { value: off, unit: 'u', operator: '<=', threshold: 0.01, angle }, at: mix(a, b, 0.5), line: [a, b], say: (t) => t.slanted(check.nameOf(way.id), off, angle), suggestions: [{ kind: 'reroute' }] });
  }
}

/** The ways out of a point of a line. */
function branches(line: readonly Point[], at: Point): Point[] {
  const out: Point[] = [];
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1] as Point, line[i] as Point];
    const foot = segmentGap(at, at, a, b);
    if (foot.distance > 1e-4) continue;
    if (apart(at, a) > 1e-4) out.push(unit(sub(a, at)));
    if (apart(at, b) > 1e-4) out.push(unit(sub(b, at)));
  }
  return out.filter((p, i) => out.findIndex((q) => apart(p, q) < 1e-6) === i);
}

/** Whether two lines that touch in a point go from one side of the other to the other side. */
function goesAcross(one: readonly Point[], two: readonly Point[], at: Point): boolean {
  const [a, b] = [branches(one, at), branches(two, at)];
  if (a.length !== 2 || b.length !== 2 || a.some((p) => b.some((q) => apart(p, q) < 1e-3))) return false;
  const order = [...a.map((p) => ({ p, mine: true })), ...b.map((p) => ({ p, mine: false }))].sort((x, y) => Math.atan2(x.p.y, x.p.x) - Math.atan2(y.p.y, y.p.x));
  return order.every((x, i) => x.mine !== (order[(i + 1) % 4] as (typeof order)[0]).mine);
}

/** Whether one of the two lines opens where they cross, so that the eye sees which one goes over. */
const isBridged = (a: RouteItem, b: RouteItem, at: Point, air: number): boolean =>
  [[a, b] as const, [b, a] as const].some(([under, top]) => under.subpaths.length > under.corners.length && under.subpaths.every(({ points }) => points.slice(1).every((q, i) => pointSegment(at, points[i] as Point, q).distance >= top.width / 2 + air - 1e-6)));

export function edgeCrossing(check: Check): void {
  const ways = check.once(waysOf);
  if (ways.length === 0) return check.na();
  const found = new Map<string, { a: Way; b: Way; at: Point; angle: number }[]>();
  for (const [p, q] of pairs(check.once(runsOf), 0, check.indexing)) {
    if (p.way === q.way && p.line === q.line && Math.abs(p.place - q.place) <= 1) continue;
    const met = segments(p.a, p.b, q.a, q.b);
    if (met.kind !== 'cross' && met.kind !== 'touch') continue;
    if (met.kind === 'touch') {
      const [one, two] = [p.way.lines[p.line] ?? [], q.way.lines[q.line] ?? []];
      if (p.way === q.way || !goesAcross(one, two, met.at)) continue;
    }
    const [a, b] = p.way.id < q.way.id ? [p.way, q.way] : [q.way, p.way];
    if ((a !== b && areTogether(a, b)) || isBridged(a, b, met.at, check.units(1))) continue;
    const key = `${a.id}+${b.id}`;
    const list = found.get(key) ?? [];
    // Where a corner of one is on the other, both runs of the corner find it.
    if (list.some((c) => apart(c.at, met.at) < 0.01)) continue;
    const angle = Math.acos(Math.min(1, Math.abs(dot(unit(sub(p.b, p.a)), unit(sub(q.b, q.a)))))) * DEGREES;
    list.push({ a, b, at: met.at, angle });
    found.set(key, list);
  }
  let crossings = 0;
  for (const list of found.values()) {
    list.sort((x, y) => x.at.x - y.at.x || x.at.y - y.at.y);
    crossings += list.length;
    list.forEach(({ a, b, at, angle }, i) =>
      check.fail(
        {
          severity: 'high',
          on: [a.id, b.id],
          anchor: list.length > 1 ? String(i) : '',
          measurement: { value: list.length, unit: 'count', operator: '=', threshold: 0, angle, isSharp: angle < 25 },
          at,
          say: (t) => t.crossing(check.nameOf(a.id), check.nameOf(b.id), angle),
          suggestions: [{ kind: 'reroute' }],
        },
        i === 0 ? 1 : 0,
      ),
    );
  }
  check.metric('crossings', crossings);
  check.pass(pairsOf(ways.length) - found.size);
}

/** The runs that touch, joined. */
function joined(list: { from: number; to: number; points: [Point, Point]; isAgainst: boolean }[]): typeof list {
  const out: typeof list = [];
  for (const run of list.sort((a, b) => a.from - b.from)) {
    const last = out.at(-1);
    if (last && run.from - last.to < 1e-3 && last.isAgainst === run.isAgainst) {
      if (run.to > last.to) {
        last.to = run.to;
        last.points = [last.points[0], run.points[1]];
      }
    } else out.push({ ...run });
  }
  return out;
}

/** How long a shared run must be to confuse, in units, and how near and how long two lines beside each other. */
const CORRIDOR = 8;
const BESIDE_PX = 2;
const BESIDE_LONG_PX = 16;

export function ambiguousCorridor(check: Check): void {
  const ways = check.once(waysOf);
  if (ways.length < 2) return check.na();
  const shared = new Map<string, { a: Way; b: Way; runs: Parameters<typeof joined>[0]; near: { gap: number; length: number; at: Point }[] }>();
  const widest = Math.max(...ways.map((w) => w.width));
  for (const [p, q] of pairs(check.once(runsOf), check.units(BESIDE_PX) + widest, check.indexing)) {
    if (p.way === q.way || areTogether(p.way, q.way)) continue;
    const [one, two] = p.way.id < q.way.id ? [p, q] : [q, p];
    const key = `${one.way.id}+${two.way.id}`;
    const entry = shared.get(key) ?? { a: one.way, b: two.way, runs: [], near: [] };
    const met = segments(one.a, one.b, two.a, two.b);
    if (met.kind === 'along') {
      entry.runs.push({ from: one.gone + met.t[0] * apart(one.a, one.b), to: one.gone + met.t[1] * apart(one.a, one.b), points: [met.from, met.to], isAgainst: !met.sameWay });
      shared.set(key, entry);
    } else if (met.kind === 'parallel') {
      const [u, length] = [unit(sub(one.b, one.a)), apart(one.a, one.b)];
      const [s, e] = [dot(sub(two.a, one.a), u), dot(sub(two.b, one.a), u)];
      const [lo, hi] = [Math.max(0, Math.min(s, e)), Math.min(length, Math.max(s, e))];
      const across = Math.abs(cross(u, sub(two.a, one.a)));
      const gap = check.px(across - (one.way.width + two.way.width) / 2);
      if (check.px(hi - lo) < BESIDE_LONG_PX || !isUnder(gap, BESIDE_PX)) continue;
      entry.near.push({ gap: Math.max(0, gap), length: check.px(hi - lo), at: mix(one.a, one.b, (lo + hi) / 2 / length) });
      shared.set(key, entry);
    }
  }
  let failed = 0;
  for (const { a, b, runs, near } of shared.values()) {
    const long = joined(runs);
    const total = long.reduce((sum, r) => sum + r.to - r.from, 0);
    const most = long.reduce((x, y) => (y.to - y.from > x.to - x.from ? y : x), long[0] as (typeof long)[0]);
    if (most && most.to - most.from >= CORRIDOR - 1e-6) {
      failed++;
      const length = most.to - most.from;
      check.fail({
        severity: 'high',
        on: [a.id, b.id],
        measurement: { value: length, unit: 'u', operator: '<', threshold: CORRIDOR, total, isAgainst: most.isAgainst },
        at: mix(...most.points, 0.5),
        line: most.points,
        say: (t) => t.corridor(check.nameOf(a.id), check.nameOf(b.id), length, most.isAgainst),
        suggestions: [{ kind: 'reroute' }],
      });
    } else if (near.length > 0) {
      failed++;
      const worst = near.reduce((x, y) => (y.length > x.length ? y : x));
      check.fail({ severity: 'medium', on: [a.id, b.id], anchor: 'near', measurement: { value: worst.gap, unit: 'px', operator: '>=', threshold: BESIDE_PX, length: worst.length }, at: worst.at, say: (t) => t.tooClose(check.nameOf(a.id), check.nameOf(b.id), worst.gap, worst.length), suggestions: [{ kind: 'reroute' }] });
    }
  }
  check.pass(pairsOf(ways.length) - failed);
}

const hidesOf = (label: LabelItem): Region => (label.mask ? label.mask : label.runs.flatMap((run) => run.ink));

export function arrowheadCollision(check: Check): void {
  const { snapshot, limits, routes } = check;
  const heads: MarkerItem[] = snapshot.routes.flatMap((r) => r.markers);
  if (heads.length === 0) return check.na();
  const room = check.units(limits.headGapPx);
  let failed = 0;
  for (const [a, b] of pairs(heads, room, check.indexing)) {
    const [one, two] = [routes.get(a.route), routes.get(b.route)];
    if (a.route === b.route || areTogether(one, two)) continue;
    const shared = sharedArea(a.region, b.region);
    const area = check.px(check.px(shared.area));
    const gap = check.px(regionGap(a.region, b.region).distance);
    if (area <= SEEN && !isUnder(gap, limits.headGapPx)) continue;
    failed++;
    const confidence = a.isEstimated || b.isEstimated ? 'estimated' : 'verified';
    if (area > SEEN) check.fail({ severity: 'high', on: [a.route, b.route], anchor: `${a.at}/${b.at}`, measurement: { value: area, unit: 'px²', operator: '<=', threshold: SEEN, mode: 'head-head' }, at: a.tip, ...(shared.box ? { box: shared.box } : {}), confidence, say: (t) => t.headsMeet(check.nameOf(a.route), check.nameOf(b.route), area), suggestions: [{ kind: 'spread-ports' }] });
    else check.fail({ severity: 'medium', on: [a.route, b.route], anchor: `${a.at}/${b.at}`, measurement: { value: gap, unit: 'px', operator: '>=', threshold: limits.headGapPx, mode: 'head-head' }, at: a.tip, confidence, say: (t) => t.headsNear(check.nameOf(a.route), check.nameOf(b.route), gap), suggestions: [{ kind: 'spread-ports' }] });
  }
  const labels = new Index(snapshot.labels.filter((l) => (l.role === 'edge' || l.role === 'end') && l.runs.some(isSeen)).map((label) => ({ id: label.id, box: boxOf([...hidesOf(label), ...label.runs.flatMap((run) => run.ink)].flat()) ?? label.box, label })), check.indexing);
  const bodies = new Index(snapshot.nodes.filter((n) => n.kind === 'node' && isSeen(n)), check.indexing);
  for (const head of heads) {
    const route = routes.get(head.route);
    for (const { label } of labels.near(head.box)) {
      // A plate over the head hides it, and a head under the letters spoils both.
      const shared = sharedArea(head.region, label.z > head.z ? hidesOf(label) : label.runs.flatMap((run) => run.ink));
      const area = check.px(check.px(shared.area));
      if (area <= SEEN) continue;
      failed++;
      check.fail({ severity: 'high', on: [head.route, label.id], anchor: head.at, measurement: { value: area, unit: 'px²', operator: '<=', threshold: SEEN, mode: 'head-text' }, at: head.tip, ...(shared.box ? { box: shared.box } : {}), confidence: 'estimated', say: (t) => t.headOnText(check.nameOf(head.route), check.nameOf(label.id), area), suggestions: [{ kind: 'move-label' }] });
    }
    const own = head.at === 'start' ? route?.from : route?.to;
    for (const node of bodies.near(head.box)) {
      if (node.name === own) continue;
      const shared = sharedArea(head.region, node.body);
      const area = check.px(check.px(shared.area));
      if (area <= SEEN) continue;
      failed++;
      check.fail({ severity: 'high', on: [head.route, node.id], anchor: head.at, measurement: { value: area, unit: 'px²', operator: '<=', threshold: SEEN, mode: 'head-node' }, at: head.tip, ...(shared.box ? { box: shared.box } : {}), say: (t) => t.headOnNode(check.nameOf(head.route), node.name, area), suggestions: [{ kind: 'reroute' }] });
    }
  }
  check.pass(pairsOf(heads.length) + heads.length * (labels.items.length + bodies.items.length) - failed);
}

/** The run whose two round corners take more than it has: the line goes back between them. */
function eatenRun({ corners, cuts }: RouteItem): { useful: number; a: Point; b: Point } | undefined {
  let worst: { useful: number; a: Point; b: Point } | undefined;
  corners.forEach((line, k) => {
    line.forEach((a, i) => {
      const own = cuts.get(`${k}:${i}`);
      // Between two round corners there is only the point where the first one ends.
      const next = [i + 1, i + 2].find((j) => cuts.has(`${k}:${j}`));
      const [b, cut] = [next === undefined ? undefined : line[next], cuts.get(`${k}:${next}`)];
      if (!own || !b || !cut) return;
      const useful = apart(a, b) - own.after - cut.before;
      if (useful < -0.01 && useful < (worst?.useful ?? 0)) worst = { useful, a, b };
    });
  });
  return worst;
}

export function routeRhythm(check: Check): void {
  const { limits } = check;
  const ways = check.once(waysOf).filter((r) => r.contract === 'ortho');
  if (ways.length === 0) return check.na();
  for (const way of ways) {
    const eaten = eatenRun(way);
    if (eaten) {
      const { useful, a, b } = eaten;
      check.fail({ severity: 'high', on: [way.id], measurement: { value: useful, unit: 'u', operator: '>=', threshold: 0, isMicro: false }, at: mix(a, b, 0.5), line: [a, b], say: (t) => t.micro(check.nameOf(way.id), useful, 0), suggestions: [{ kind: 'reroute' }] });
      continue;
    }
    let worst: { length: number; least: number; a: Point; b: Point } | undefined;
    for (const line of way.lines) {
      for (let i = 1; i < line.length; i++) {
        const [a, b] = [line[i - 1] as Point, line[i] as Point];
        const length = apart(a, b);
        const isInside = i > 1 && i < line.length - 1;
        const least = length < limits.microU - 1e-6 ? limits.microU : isInside && length < limits.interiorU - 1e-6 ? limits.interiorU : undefined;
        if (least !== undefined && length < (worst?.length ?? Infinity)) worst = { length, least, a, b };
      }
    }
    if (!worst) check.pass();
    else {
      const { length, least, a, b } = worst;
      check.fail({ severity: 'medium', on: [way.id], measurement: { value: length, unit: 'u', operator: '>=', threshold: least, isMicro: least === limits.microU }, at: mix(a, b, 0.5), line: [a, b], say: (t) => t.micro(check.nameOf(way.id), length, least), suggestions: [{ kind: 'reroute' }] });
    }
  }
}

/** What a line keeps off the boxes when it looks for another way. */
const ROUTE_ROOM = 10;
const STUB = 18;

const axisOf = (v: Point): Point => (Math.abs(v.x) >= Math.abs(v.y) ? { x: Math.sign(v.x), y: 0 } : { x: 0, y: Math.sign(v.y) });

/** The two ends of a line, with the way it leaves each box. */
export function endsOf(line: readonly Point[], stub = STUB): { from: RouteEnd; to: RouteEnd } | undefined {
  const [a, b, y, z] = [line[0], line[1], line.at(-2), line.at(-1)];
  if (!a || !b || !y || !z) return undefined;
  return { from: { point: a, normal: axisOf(sub(b, a)), stub: Math.min(stub, apart(a, b)) }, to: { point: z, normal: axisOf(sub(y, z)), stub: Math.min(stub, apart(y, z)) } };
}

/** The boxes that a route must go around: every body, its own ones too, and the titles of the frames. */
export function obstaclesFor(check: Check, room = ROUTE_ROOM): Box[] {
  const { nodes, labels } = check.snapshot;
  return [...nodes.filter((n) => n.kind === 'node' && isSeen(n)).map((n) => grown(n.box, room)), ...labels.filter((l) => l.role === 'frame').map((l) => grown(l.box, 3))];
}

/** Whether it goes back over the way it came by. */
const goesBack = (line: readonly Point[]): boolean => {
  const [a, z] = [line[0], line.at(-1)];
  if (!a || !z) return false;
  return line.slice(1).some((b, i) => {
    const p = line[i] as Point;
    return (b.x - p.x) * (z.x - a.x) < -1e-6 || (b.y - p.y) * (z.y - a.y) < -1e-6;
  });
};

/** The fewest bends that two ends allow, with nothing in the middle. */
function leastBends({ from, to }: { from: RouteEnd; to: RouteEnd }): number {
  if (Math.abs(cross(from.normal, to.normal)) > 0.5) return 1;
  return Math.abs(cross(from.normal, sub(to.point, from.point))) < 1e-6 ? 0 : 2;
}

/** How much longer a way with fewer bends can be, and how much shorter one with the same bends must be. */
const LONGER = 1.05;
const SHORTER = 0.85;

/** The part of the drawing where a way of this length can go, and four walls around it. */
function windowOf(a: Point, z: Point, length: number): { area: Box; walls: Box[] } {
  const room = Math.max(0, (length - Math.abs(z.x - a.x) - Math.abs(z.y - a.y)) / 2) + 1;
  const area = grown(boxOf([a, z]) as Box, room);
  const [w, h] = [area.width + 2, area.height + 2];
  return { area, walls: [{ x: area.x - 1, y: area.y - 1, width: w, height: 1 }, { x: area.x - 1, y: bottom(area), width: w, height: 1 }, { x: area.x - 1, y: area.y - 1, width: 1, height: h }, { x: right(area), y: area.y - 1, width: 1, height: h }] };
}

/** How many corners the searches of one drawing look at in all, when it has more boxes than this. A smaller drawing is always searched whole. */
const MOST_WORK = 2_000_000;
const WHOLE = 150;

const walked = (line: readonly Point[]): number => line.slice(1).reduce((sum, b, i) => sum + Math.abs(b.x - (line[i] as Point).x) + Math.abs(b.y - (line[i] as Point).y), 0);

export function unnecessaryBends(check: Check): void {
  const { limits } = check;
  const ways = check.once(waysOf).filter((r) => r.contract === 'ortho' && r.from !== r.to && r.lines.length === 1);
  if (ways.length === 0) return check.na();
  const obstacles = obstaclesFor(check);
  const looked = new Set(ways);
  const runs = check.once(runsOf).filter(({ way }) => looked.has(way));
  // A way that goes over the text of another line, or along a border, only changes one fault for another.
  const texts = outerLabels(check).filter((l) => l.role !== 'frame').map((label) => ({ owner: label.owner, box: unionOf([...hidesOf(label), ...label.runs.flatMap((run) => run.ink)].flatMap((ring) => boxOf(ring) ?? [])) ?? label.box }));
  const borders = check.snapshot.nodes.filter((n) => n.kind === 'frame' && isSeen(n)).flatMap((n) => n.body.flatMap(sidesOf));
  const isOnBorder = (points: readonly Point[]): boolean => borders.some(([p, q]) => points.some((b, i) => i > 0 && segments(points[i - 1] as Point, b, p, q).kind === 'along'));
  const work = { corners: 0 };
  const most = check.snapshot.nodes.filter((n) => n.kind === 'node').length > WHOLE ? MOST_WORK : Infinity;
  for (const way of ways) {
    const line = way.lines[0] ?? [];
    const [a, z] = [line[0], line.at(-1)];
    const bends = line.length - 2;
    const length = walked(line);
    const direct = a && z ? Math.abs(z.x - a.x) + Math.abs(z.y - a.y) : 0;
    const stretch = direct > 1e-6 ? length / direct : null;
    const isLong = bends > limits.bends || (stretch !== null && stretch > limits.detour) || goesBack(line);
    const ends = endsOf(line);
    if (!isLong || !ends || (bends <= leastBends(ends) && direct > SHORTER * length)) {
      check.pass();
      continue;
    }
    if (work.corners >= most) {
      check.unknown(check.texts.pending.budget);
      continue;
    }
    // Only what is near can matter: a way that goes farther is too long to be better.
    const { area, walls: around } = windowOf(ends.from.point, ends.to.point, LONGER * length);
    const others = runs.filter((o) => o.way !== way && touching(o.box, area)).map(({ a: from, b: to }) => [from, to]);
    // Its own boxes let it out by its ends: a wall that holds one of them opens there.
    const holds = (o: Box, p: Point): boolean => p.x >= o.x - 1e-6 && p.x <= right(o) + 1e-6 && p.y >= o.y - 1e-6 && p.y <= bottom(o) + 1e-6;
    const walls = obstacles.filter((o) => touching(o, area)).flatMap((o) => (holds(o, ends.from.point) || holds(o, ends.to.point) ? [grown(o, -ROUTE_ROOM)] : [o])).filter((o) => o.width > 0 && o.height > 0);
    const plates = texts.filter((t) => t.owner !== way.id && touching(t.box, area)).map((t) => grown(t.box, check.units(limits.labelRoutePx) + way.width / 2));
    const answer = findRoute({ ...ends, obstacles: [...walls, ...plates, ...around], others, gap: 10, work });
    if (answer.status === 'exhausted') {
      check.unknown(check.texts.pending.budget);
      continue;
    }
    const shorter = answer.status === 'found' ? walked(answer.points) : Infinity;
    const now = meetingsOf(line, others);
    const isBetter = answer.status === 'found' && ((answer.bends < bends && shorter <= LONGER * length) || (shorter <= SHORTER * length && answer.bends <= bends));
    const then = answer.status === 'found' && isBetter ? meetingsOf(answer.points, others) : undefined;
    if (answer.status !== 'found' || !then || then.crossings > now.crossings || then.shared > now.shared + 1e-6 || isOnBorder(answer.points)) {
      check.pass();
      continue;
    }
    check.fail({
      severity: 'medium',
      on: [way.id],
      measurement: { value: bends, unit: 'count', operator: '<=', threshold: answer.bends, length, direct, stretch, shorter },
      at: mix(line[Math.floor(line.length / 2) - 1] as Point, line[Math.floor(line.length / 2)] as Point, 0.5),
      line: answer.points,
      say: (t) => t.bends(check.nameOf(way.id), bends, answer.bends, length, shorter),
      suggestions: [{ kind: 'reroute' }],
    });
  }
}

export function containerBorderRun(check: Check): void {
  const frames = check.snapshot.nodes.filter((n) => n.kind === 'frame' && isSeen(n));
  const ways = check.once(waysOf);
  if (frames.length === 0 || ways.length === 0) return check.na();
  const index = new Index(frames, check.indexing);
  const widest = Math.max(...frames.map((f) => f.border));
  let failed = 0;
  for (const way of ways) {
    for (const frame of index.near(way.box, 4 + check.units(1) + way.width + widest)) {
      if (way.from === frame.name || way.to === frame.name) continue;
      let [length, near] = [0, 0];
      let gap = Infinity;
      let where: [Point, Point] | undefined;
      let beside: Point | undefined;
      for (const [p, q] of frame.body.flatMap(sidesOf)) {
        if (apart(p, q) < 4) continue;
        for (const line of way.lines) {
          for (let i = 1; i < line.length; i++) {
            const [a, b] = [line[i - 1] as Point, line[i] as Point];
            const met = segments(a, b, p, q);
            if (met.kind === 'along') {
              if (!where || met.length > length) where = [met.from, met.to];
              length += met.length;
            } else if (met.kind === 'parallel') {
              const u = unit(sub(q, p));
              const [s, e] = [dot(sub(a, p), u), dot(sub(b, p), u)];
              const common = Math.min(apart(p, q), Math.max(s, e)) - Math.max(0, Math.min(s, e));
              const off = norm(sub(sub(a, p), { x: u.x * s, y: u.y * s })) - (way.width + frame.border) / 2;
              if (check.px(common) >= CORRIDOR && check.px(off) < 1 && common > near) {
                near = common;
                gap = Math.max(0, check.px(off));
                beside = mix(a, b, 0.5);
              }
            }
          }
        }
      }
      if (length > 1e-3) {
        failed++;
        check.fail({ severity: 'high', on: [way.id, frame.id], measurement: { value: length, unit: 'u', operator: '<=', threshold: 0 }, ...(where ? { at: mix(...where, 0.5), line: where } : {}), say: (t) => t.borderRun(check.nameOf(way.id), frame.name, length), suggestions: [{ kind: 'reroute' }] });
      } else if (near > 0) {
        failed++;
        check.fail({ severity: 'medium', on: [way.id, frame.id], measurement: { value: gap, unit: 'px', operator: '>=', threshold: 1, length: check.px(near) }, ...(beside ? { at: beside } : {}), say: (t) => t.borderNear(check.nameOf(way.id), frame.name, gap, check.px(near)), suggestions: [{ kind: 'reroute' }] });
      }
    }
  }
  check.pass(ways.length * frames.length - failed);
}

const lineGap = (route: RouteItem, region: Region, most = Infinity): { distance: number; at: Point } => {
  let best = { distance: Infinity, at: { x: 0, y: 0 } };
  if (route.region) return regionGap(route.region, region);
  for (const { points } of route.subpaths) {
    const gap = lineRegionGap(points, region, Math.min(best.distance, most));
    if (gap.distance < best.distance) best = gap;
  }
  return best;
};

/** The labels that stand on their own over the lines. The text of a piece is inside it, where no line should be. */
const outerLabels = (check: Check): LabelItem[] => check.snapshot.labels.filter((l) => ['edge', 'end', 'frame', 'loose'].includes(l.role) && l.runs.some(isSeen));

export function labelRouteClearance(check: Check): void {
  const { snapshot, limits } = check;
  const labels = outerLabels(check);
  const routes = snapshot.routes.filter((r) => r.contract !== 'band');
  if (labels.length === 0 || routes.length === 0) return check.na();
  const index = new Index(routes, check.indexing);
  const room = check.units(limits.labelRoutePx) + Math.max(...routes.map((r) => r.width));
  let failed = 0;
  for (const label of labels) {
    const all = [...(label.mask ? [label.mask] : []), ...label.runs.map((run) => run.ink)];
    const whole = unionOf(all.flatMap((part) => boxOf(part.flat()) ?? [])) ?? label.box;
    for (const route of index.near(whole, room)) {
      if (route.id === label.owner || !(route.region || route.subpaths.some(({ points }) => comesNear(points, whole, room)))) continue;
      let best = { distance: Infinity, at: { x: 0, y: 0 } };
      for (const part of all) {
        const gap = lineGap(route, part);
        if (gap.distance < best.distance) best = gap;
      }
      const free = check.px(Math.max(0, best.distance - route.width / 2));
      if (!isUnder(free, limits.labelRoutePx)) continue;
      failed++;
      check.fail({
        severity: 'high',
        on: [label.id, route.id],
        measurement: { value: free, unit: 'px', operator: '>=', threshold: limits.labelRoutePx, axis: check.px(best.distance), hidden: label.mask && label.z > route.z ? check.px(hiddenUnder(route, label.mask)) : 0 },
        at: best.at,
        box: label.box,
        confidence: 'estimated',
        say: (t) => t.labelOnRoute(check.nameOf(label.id), check.nameOf(route.id), free, limits.labelRoutePx),
        suggestions: [{ kind: 'move-label' }],
      });
    }
  }
  check.pass(labels.length * routes.length - failed);
}

/** The length of a line under a plate. */
const hiddenUnder = (route: RouteItem, mask: Region): number => {
  const box = boxOf(mask.flat());
  if (!box) return 0;
  return route.subpaths.reduce((sum, { points }) => sum + points.slice(1).reduce((s, b, i) => s + (clipToBox(points[i] as Point, b, box)?.length ?? 0), 0), 0);
};

/** The nearest route to a label besides its own one, when it is at most a little farther than its own. */
function nearest(check: Check, routes: Index<RouteItem>, label: LabelItem, own: RouteItem): { route?: RouteItem; distance: number; at: Point; mine: number } {
  const box = regionOfBox(label.box);
  const mine = lineGap(own, box).distance;
  const most = mine + check.units(1) + 1e-3;
  let best: { route?: RouteItem; distance: number; at: Point } = { distance: Infinity, at: center(label.box) };
  // A line that is not drawn is at no distance: then any other one can be the nearest.
  for (const route of Number.isFinite(most) ? routes.near(label.box, most + 1e-6) : routes.items) {
    if (route === own || route.contract === 'band' || boxGap(route.box, label.box) > Math.min(best.distance, most)) continue;
    const gap = lineGap(route, box, Math.min(best.distance, most));
    if (gap.distance > most) continue;
    // Of two at the same distance, always the same one, whatever their order.
    if (gap.distance < best.distance || (gap.distance === best.distance && best.route && route.id < best.route.id)) best = { route, ...gap };
  }
  return { ...best, mine };
}

const namesRoute = (check: Check): LabelItem[] => check.snapshot.labels.filter((l) => l.role === 'edge' && l.runs.some(isSeen));

export function labelOwnership(check: Check): void {
  const labels = namesRoute(check);
  if (labels.length === 0) return check.na();
  const routes = new Index(check.snapshot.routes, check.indexing);
  for (const label of labels) {
    const own = check.routes.get(label.owner ?? '');
    if (!own) {
      check.unknown(check.texts.pending.owner);
      continue;
    }
    const { route, distance, mine, at } = nearest(check, routes, label, own);
    const margin = check.px(distance - mine);
    const isWrong = margin < -1 - 1e-6;
    const isUnclear = Math.abs(margin) <= 1 + 1e-6 && check.px(distance) <= 8 && check.px(mine) <= 8;
    if (!route || label.hasGuide || own.contract === 'band' || (!isWrong && !isUnclear)) {
      check.pass();
      continue;
    }
    check.fail({
      severity: 'medium',
      on: [label.id, own.id, route.id],
      measurement: { value: margin, unit: 'px', operator: '>=', threshold: -1, own: check.px(mine), other: check.px(distance) },
      at,
      box: label.box,
      confidence: 'estimated',
      say: (t) => (isWrong ? t.labelOwner : t.labelUnclear)(check.nameOf(label.id), check.nameOf(own.id), check.nameOf(route.id)),
      suggestions: [{ kind: 'move-label' }],
    });
  }
}

const DRIFT = 24;

export function labelDrift(check: Check): void {
  const labels = namesRoute(check);
  if (labels.length === 0) return check.na();
  for (const label of labels) {
    const own = check.routes.get(label.owner ?? '');
    if (!own) {
      check.unknown(check.texts.pending.owner);
      continue;
    }
    const { distance, at } = lineGap(own, regionOfBox(label.box));
    if (distance <= DRIFT + 1e-6 || label.hasGuide) check.pass();
    else check.fail({ severity: 'medium', on: [label.id, own.id], measurement: { value: distance, unit: 'u', operator: '<=', threshold: DRIFT }, at, box: label.box, say: (t) => t.labelFar(check.nameOf(label.id), check.nameOf(own.id), distance, DRIFT), suggestions: [{ kind: 'move-label' }] });
  }
}

export interface Port {
  route: RouteItem;
  at: LineEnd;
  point: Point;
  half: number;
  side: Side;
}

/** The side of a box that an end is on. */
export function sideOf(b: Box, p: Point): Side {
  const gaps: [Side, number][] = [['left', Math.abs(p.x - b.x)], ['right', Math.abs(p.x - right(b))], ['top', Math.abs(p.y - b.y)], ['bottom', Math.abs(p.y - bottom(b))]];
  return gaps.reduce((x, y) => (y[1] < x[1] ? y : x))[0];
}

/** The ends of the lines on each side of each piece, in their order along it. */
export function portsOf(check: Check): { node: NodeItem; side: Side; ports: Port[] }[] {
  const { snapshot } = check;
  if (snapshot.type === 'sequence') return [];
  const byName = new Map(snapshot.nodes.filter((n) => n.kind === 'node' || n.kind === 'frame').map((n) => [n.name, n]));
  const groups = new Map<string, { node: NodeItem; side: Side; ports: Port[] }>();
  for (const route of snapshot.routes) {
    if (route.contract === 'band') continue;
    const lines = linesOf(route);
    for (const at of ['start', 'end'] as const) {
      const node = byName.get((at === 'start' ? route.from : route.to) ?? '');
      const line = at === 'start' ? lines[0] : lines.at(-1);
      const point = at === 'start' ? line?.[0] : line?.at(-1);
      if (!node || !point) continue;
      const side = sideOf(node.box, point);
      const marker = route.markers.find((m) => m.at === at);
      const key = `${node.id}|${side}`;
      const group = groups.get(key) ?? { node, side, ports: [] };
      group.ports.push({ route, at, point, half: Math.max(marker?.half ?? 0, route.width / 2), side });
      groups.set(key, group);
    }
  }
  return [...groups.values()];
}

/** What a side leaves free at each of its corners, in units. */
const CORNER_ROOM = 4;

export function portCrowding(check: Check): void {
  const { limits } = check;
  const groups = portsOf(check);
  if (groups.length === 0) return check.na();
  const gap = check.units(limits.headGapPx);
  for (const { node, side, ports } of groups) {
    const axis = side === 'left' || side === 'right' ? 'y' : 'x';
    ports.sort((a, b) => a.point[axis] - b.point[axis] || a.route.index - b.route.index);
    // The lines of one trunk end in one place, so they need the room of one.
    const apiece = ports.filter((p, i) => i === 0 || !areTogether(p.route, ports[i - 1]?.route));
    const needs = 2 * CORNER_ROOM + apiece.reduce((sum, p) => sum + 2 * p.half, 0) + (apiece.length - 1) * gap;
    const has = axis === 'y' ? node.box.height : node.box.width;
    let worst: { a: Port; b: Port; free: number } | undefined;
    for (let i = 1; i < ports.length; i++) {
      const [a, b] = [ports[i - 1] as Port, ports[i] as Port];
      if (areTogether(a.route, b.route)) continue;
      const free = apart(a.point, b.point) - a.half - b.half;
      if (free < gap - 1e-6 && free < (worst?.free ?? Infinity)) worst = { a, b, free };
    }
    if (apiece.length < 2 || !(worst || needs > has + 1e-6)) {
      check.pass();
      continue;
    }
    // Without two that are near, they fit only because the ones at the ends are on the corners.
    const [first, last] = [ports[0] as Port, ports.at(-1) as Port];
    const { a, b, free } = worst ?? { a: first, b: last, free: has - needs };
    const isSame = apart(a.point, b.point) < 0.5;
    check.fail({
      severity: 'high',
      on: [node.id, a.route.id, b.route.id],
      anchor: side,
      measurement: { value: check.px(free), unit: 'px', operator: '>=', threshold: limits.headGapPx, side, needs, has, count: ports.length },
      at: mix(a.point, b.point, 0.5),
      say: (t) => (isSame ? t.samePort(node.name, check.nameOf(a.route.id), check.nameOf(b.route.id)) : t.crowded(node.name, ports.length, Math.max(needs - has, gap - free))),
      suggestions: [{ kind: 'spread-ports' }],
    });
  }
}

export function legendClearance(check: Check): void {
  const { snapshot, limits } = check;
  if (snapshot.isLegendMissing) return check.fail({ severity: 'high', on: ['legend'], measurement: { value: 0, unit: 'count', operator: '>=', threshold: 1 }, say: (t) => t.legendMissing });
  const { legend } = snapshot;
  if (!legend) return check.na();
  const things: { id: string; box: Box; gap: () => { distance: number; at: Point }; region: Region }[] = [
    ...snapshot.routes.map((r) => ({ id: r.id, box: grown(r.box, r.width / 2), region: [], gap: () => { const g = lineGap(r, legend.region); return { ...g, distance: g.distance - r.width / 2 }; } })),
    ...outerLabels(check).map((l) => ({ id: l.id, box: l.box, region: l.runs.flatMap((run) => run.ink), gap: () => regionGap(legend.region, l.runs.flatMap((run) => run.ink)) })),
    ...snapshot.nodes.filter((n) => n.kind === 'node' && isSeen(n)).map((n) => ({ id: n.id, box: n.box, region: n.body, gap: () => regionGap(legend.region, n.body) })),
  ];
  const index = new Index(things, check.indexing);
  let failed = 0;
  for (const thing of index.near(legend.box, check.units(limits.legendPx))) {
    const { distance, at } = thing.gap();
    const free = Math.max(0, check.px(distance));
    if (!isUnder(free, limits.legendPx)) continue;
    failed++;
    check.fail({ severity: 'high', on: [thing.id, 'legend'], measurement: { value: free, unit: 'px', operator: '>=', threshold: limits.legendPx }, at, say: (t) => t.legendNear(check.nameOf(thing.id), free, limits.legendPx), suggestions: [{ kind: 'move-legend' }] });
  }
  for (const reserve of snapshot.reserves) {
    const area = check.px(check.px(sharedArea(regionOfBox(reserve.box), legend.region).area));
    if (area <= SEEN) continue;
    failed++;
    check.fail({ severity: 'high', on: [reserve.id, 'legend'], measurement: { value: area, unit: 'px²', operator: '<=', threshold: SEEN }, at: center(reserve.box), say: (t) => t.legendCovered(reserve.id, area), suggestions: [{ kind: 'move-legend' }] });
  }
  check.pass(things.length + snapshot.reserves.length - failed);
}

