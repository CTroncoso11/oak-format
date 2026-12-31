import { describe, expect, it } from 'vitest';
import { readPath, regionOfBox } from '../../geometry.js';
import { frame, label, look, marker, node, rect, ring, route, scene, withHead, type Rect, type Scene, type Spot } from '../testing.js';
import type { RouteItem, RuleId, Snapshot } from '../types.js';

type Options = Parameters<typeof look>[2];
const values = (id: RuleId, snapshot: Snapshot, options?: Options): (number | null)[] => look(id, snapshot, options).findings.map((f) => f.measurement.value);
const told = (id: RuleId, snapshot: Snapshot, options?: Options): string[] => look(id, snapshot, options).findings.map((f) => `${f.severity} ${f.subject.join(' / ')}`);
const lines = (...routes: RouteItem[]): Snapshot => scene({ routes });
const nothing = { pass: 0, fail: 0, unknown: 0, suppressed: 0, na: 1 };

describe('the routes, when there are none', () => {
  it('has nothing to say', () => {
    for (const id of ['R01', 'R02', 'R03', 'R04', 'R05', 'R06', 'R07', 'R08', 'R09', 'R10', 'R11', 'R12'] as const) expect(look(id, scene({ nodes: [node('a', [0, 0, 10, 10])] })).counts, id).toEqual(nothing);
  });
});

describe('R01 route-orientation', () => {
  it('measures how far a run is from straight', () => {
    const { findings } = look('R01', lines(route(0, 'a>b', [[0, 0], [10, 0.2]])));
    expect(findings).toMatchObject([{ severity: 'high', measurement: { value: 0.2 }, evidence: { line: [[0, 0], [10, 0.2]] } }]);
    expect(findings[0]?.measurement.angle).toBeCloseTo(1.1458, 3);
    expect(values('R01', lines(route(0, 'a>b', [[0, 0], [4, 8]])))).toEqual([4]);
    expect(values('R01', lines(route(0, 'a>b', [[0, 0], [0, 8]])))).toEqual([]);
  });

  it('forgives a hundredth', () => {
    expect([0.009, 0.01, 0.011].map((y) => values('R01', lines(route(0, 'a>b', [[0, 0], [10, y]]))).length)).toEqual([0, 0, 1]);
  });

  it('says nothing of a line that promises nothing', () => {
    for (const contract of ['free', 'curved', 'straight', 'band'] as const) expect(look('R01', lines(route(0, 'a>b', [[0, 0], [10, 0.2]], { contract }))).counts.na).toBe(1);
  });
});

describe('R02 edge-crossing', () => {
  const level = route(0, 'a>b', [[0, 5], [10, 5]]);

  it('finds the point and the angle', () => {
    expect(look('R02', lines(level, route(1, 'c>d', [[5, 0], [5, 10]]))).findings).toMatchObject([{ severity: 'high', subject: ['a -> b', 'c -> d'], measurement: { value: 1, angle: 90, isSharp: false }, evidence: { point: [5, 5] } }]);
    expect(look('R02', lines(level, route(1, 'c>d', [[0, 3], [10, 7]], { contract: 'free' }))).findings[0]?.measurement.isSharp).toBe(true);
  });

  it('knows a union that was said, but not one in another part of the graph', () => {
    const with_ = (one: string, two: string): Snapshot => lines({ ...level, bundle: one }, route(1, 'a>d', [[5, 0], [5, 10]], { bundle: two }));
    expect(values('R02', with_('t', 't'))).toEqual([]);
    expect(values('R02', with_('t', 'u'))).toEqual([1]);
  });

  it('does not call a crossing what only touches', () => {
    expect(values('R02', lines(level, route(1, 'c>d', [[5, 0], [5, 5]])))).toEqual([]);
    expect(values('R02', lines(level, route(1, 'c>d', [[0, 0], [5, 0], [5, 5], [10, 5], [10, 0]])))).toEqual([]);
    expect(values('R02', lines(level, route(1, 'c>d', [[10, 5], [20, 5]])))).toEqual([]);
  });

  it('finds a crossing on a corner, once', () => {
    // Each one turns in (5,5), and they change sides there.
    expect(values('R02', lines(route(0, 'a>b', [[0, 5], [5, 5], [5, 10]], { contract: 'free' }), route(1, 'c>d', [[5, 0], [5, 5], [0, 10]], { contract: 'free' })))).toEqual([1]);
    // And here they only touch there.
    expect(values('R02', lines(route(0, 'a>b', [[0, 5], [5, 5], [5, 0]]), route(1, 'c>d', [[10, 5], [5, 5], [5, 10]])))).toEqual([]);
  });

  it('tells each one of two crossings of a pair and counts one pair', () => {
    const { findings, counts, check } = look('R02', lines(route(0, 'a>b', [[0, 5], [30, 5]]), route(1, 'c>d', [[5, 0], [5, 10], [20, 10], [20, 0]])));
    expect(findings.map((f) => [f.evidence.point, f.key])).toEqual([[[5, 5], 'R02|edge:0+edge:1|0'], [[20, 5], 'R02|edge:0+edge:1|1']]);
    expect(counts).toMatchObject({ pass: 0, fail: 1 });
    expect(check.metrics.crossings).toBe(2);
  });

  it('finds a line that crosses itself', () => {
    expect(values('R02', lines(route(0, 'a>b', [[0, 5], [20, 5], [20, 15], [10, 15], [10, 0]])))).toEqual([1]);
  });

  it('accepts a line that opens where the other one goes over', () => {
    const under = (from: number, to: number): RouteItem => ({ ...route(1, 'c>d', [[[5, -20], [5, from]], [[5, to], [5, 30]]]), corners: [[{ x: 5, y: -20 }, { x: 5, y: 30 }]] });
    // Half of its width and one pixel of air: 0.5 + 1.
    expect(values('R02', lines(level, under(3.5, 6.5)))).toEqual([]);
    expect(values('R02', lines(level, under(3.6, 6.5)))).toEqual([1]);
  });
});

describe('R03 ambiguous-corridor', () => {
  const long = route(0, 'a>b', [[0, 0], [100, 0]]);
  const beside = (points: Spot[] | Spot[][], extra = {}): Snapshot => lines(long, route(1, 'c>d', points, extra));

  it('joins the parts of one run, and not the ones with a hole', () => {
    expect(look('R03', beside([[10, 0], [15, 0], [20, 0]])).findings).toMatchObject([{ severity: 'high', measurement: { value: 10, total: 10, isAgainst: false }, evidence: { line: [[10, 0], [20, 0]] } }]);
    expect(values('R03', beside([[[10, 0], [15, 0]], [[15, 0], [20, 0]]]))).toEqual([10]);
    expect(values('R03', beside([[[10, 0], [15, 0]], [[18, 0], [23, 0]]]))).toEqual([]);
    // The line with the hole can also be the first one of the pair.
    expect(values('R03', lines(route(0, 'a>b', [[[10, 0], [15, 0]], [[18, 0], [23, 0]]]), route(1, 'c>d', [[0, 0], [100, 0]])))).toEqual([]);
  });

  it('starts at eight units', () => {
    expect([7.99, 8, 8.01].map((n) => values('R03', beside([[10, 0], [10 + n, 0]])).length)).toEqual([0, 1, 1]);
  });

  it('says when they go against each other', () => {
    expect(look('R03', beside([[30, 0], [10, 0]])).findings[0]?.measurement).toMatchObject({ value: 20, isAgainst: true });
  });

  it('lets a trunk that was said be one line', () => {
    expect(values('R03', lines({ ...long, bundle: 't' }, route(1, 'a>d', [[10, 0], [50, 0]], { bundle: 't' })))).toEqual([]);
    const ports = (one: string[], two: string[]): Snapshot => lines({ ...long, ports: one }, route(1, 'a>d', [[10, 0], [50, 0]], { ports: two }));
    expect(values('R03', ports(['a:right:0.5', 'b:left:0.5'], ['a:right:0.5']))).toEqual([]);
    expect(values('R03', ports(['a:right:0.5'], ['a:right:0.2']))).not.toEqual([]);
  });

  it('warns of two lines too near for a while', () => {
    // Two lines of width 1 at 2.9 leave 1.9 of air.
    expect(look('R03', beside([[10, 2.9], [40, 2.9]])).findings).toMatchObject([{ severity: 'medium', measurement: { unit: 'px', length: 30 } }]);
    expect(values('R03', beside([[10, 3], [40, 3]]))).toEqual([]);
    expect([15.99, 16].map((n) => values('R03', beside([[10, 2], [10 + n, 2]])).length)).toEqual([0, 1]);
  });
});

describe('R04 arrowhead-collision', () => {
  const heads = (dx: number, dy: number): Snapshot => lines(
    route(0, 'a>b', [[-50, 0], [0, 0]], { markers: [marker(0, 'end', ring([0, 0], [-10, -5], [-10, 5]), [0, 0], [1, 0])] }),
    route(1, 'c>d', [[-50, dy], [dx, dy]], { markers: [marker(1, 'end', ring([dx, dy], [dx - 10, dy - 5], [dx - 10, dy + 5]), [dx, dy], [1, 0])] }),
  );

  it('measures what two heads share', () => {
    // Two equal triangles moved across by d share a triangle: 10·5·(1 − d/10)².
    const d = 10 * (1 - Math.sqrt(3 / 50));
    expect(look('R04', heads(0, d)).findings).toMatchObject([{ severity: 'high', measurement: { mode: 'head-head', unit: 'px²' } }]);
    expect(values('R04', heads(0, d))[0]).toBeCloseTo(3, 6);
  });

  it('asks for two pixels between them', () => {
    expect(values('R04', heads(0, 12))).toEqual([]);
    expect(look('R04', heads(0, 11.9)).findings).toMatchObject([{ severity: 'medium', measurement: { unit: 'px', threshold: 2 } }]);
    expect(values('R04', heads(0, 11.9))[0]).toBeCloseTo(1.9);
    expect(values('R04', heads(0, 11.9), { profile: 'draft' })).toEqual([]);
    expect(values('R04', heads(0, 12), { profile: 'presentation' })).toEqual([2]);
  });

  it('finds a head under a plate and a head on the letters', () => {
    const head = withHead(route(0, 'a>b', [[0, 0], [50, 0]]));
    const plate = (z: number): Snapshot => scene({ routes: [head], labels: [label('edge:0', 'uno', [20, 5, 10, 8], { mask: regionOfBox(rect([10, -10, 50, 25])), z })] });
    expect(look('R04', plate(99)).findings).toMatchObject([{ severity: 'high', measurement: { value: 32, mode: 'head-text' } }]);
    expect(values('R04', plate(1))).toEqual([]);
    expect(values('R04', scene({ routes: [head], labels: [label('edge:0', 'uno', [42, -2, 20, 4], { z: 1 })] }))[0]).toBeGreaterThan(0.5);
  });

  it('finds a head on a box that is not the one it goes to', () => {
    const at = (ends: string): Snapshot => scene({ routes: [withHead(route(0, ends, [[0, 0], [50, 0]]))], nodes: [node('b', [40, -20, 40, 40])] });
    expect(told('R04', at('a>x'))).toEqual(['high a -> x / b']);
    expect(told('R04', at('a>b'))).toEqual([]);
  });
});

describe('R05 route-rhythm', () => {
  const steps = (...runs: number[]): Snapshot => {
    const points: Spot[] = [[0, 0]];
    runs.forEach((n, i) => { const [x, y] = points.at(-1) as Spot; points.push(i % 2 === 0 ? [x + n, y] : [x, y + n]); });
    return lines(route(0, 'a>b', points));
  };

  it('finds a run that is too short, once for each line', () => {
    expect(look('R05', steps(20, 15, 20)).findings).toMatchObject([{ severity: 'medium', measurement: { value: 15, threshold: 16, isMicro: false } }]);
    expect(values('R05', steps(20, 16, 20))).toEqual([]);
    expect(look('R05', steps(10, 7, 10)).findings).toMatchObject([{ measurement: { value: 7, threshold: 8, isMicro: true } }]);
    expect(values('R05', steps(10, 16, 10))).toEqual([]);
  });

  it('asks for less at the ends', () => {
    expect(values('R05', steps(8, 30, 8))).toEqual([]);
    expect(values('R05', steps(7.99, 30, 8))).toEqual([7.99]);
    expect(values('R05', steps(4, 8, 4), { profile: 'draft' })).toEqual([]);
  });

  it('joins what goes on straight before it measures', () => {
    expect(values('R05', lines(route(0, 'a>b', [[0, 0], [5, 0], [20, 0], [20, 5], [20, 20], [40, 20]])))).toEqual([]);
  });

  it('finds two round corners that take more than the run between them', () => {
    const drawn = (gap: number): Snapshot => {
      const { corners, cuts, subpaths } = readPath(`M0 0H20Q30 0 30 10L30 ${gap - 10}Q30 ${gap} 40 ${gap}H80`);
      return lines(route(0, 'a>b', [[0, 0], [80, gap]], { corners, cuts, subpaths }));
    };
    expect(look('R05', drawn(17)).findings).toMatchObject([{ severity: 'high', measurement: { value: -3, threshold: 0 } }]);
    expect(values('R05', drawn(20))).toEqual([]);
  });
});

describe('R06 unnecessary-bends', () => {
  const detour: Spot[] = [[0, 0], [30, 0], [30, 20], [70, 20], [70, 0], [100, 0]];
  const ends = [node('a', [-50, -20, 50, 40]), node('b', [100, -20, 50, 40])];

  it('finds the straight way', () => {
    expect(look('R06', scene({ nodes: ends, routes: [route(0, 'a>b', detour)] })).findings).toMatchObject([{ severity: 'medium', measurement: { value: 4, threshold: 0, length: 140, direct: 100, stretch: 1.4, shorter: 100 }, evidence: { line: [[0, 0], [100, 0]] } }]);
  });

  it('says nothing when a box makes it go around', () => {
    expect(look('R06', scene({ nodes: [...ends, node('c', [42, -300, 16, 309])], routes: [route(0, 'a>b', detour)] })).counts).toMatchObject({ pass: 1, fail: 0 });
  });

  it('does not look for another way when it has few bends and is short', () => {
    expect(look('R06', scene({ nodes: ends, routes: [route(0, 'a>b', [[0, 0], [50, 0], [50, 10], [100, 10]])] })).counts).toMatchObject({ pass: 1 });
  });

  it('does not offer a way that crosses more', () => {
    const wall = route(1, 'x>y', [[50, -900], [50, 15]]);
    const at = scene({ nodes: ends, routes: [route(0, 'a>b', [[0, 0], [30, 0], [30, 40], [70, 40], [70, 0], [100, 0]]), wall] });
    expect(look('R06', at).findings.filter((f) => f.evidence.line?.some(([x, y]) => x === 50 && y < 15))).toEqual([]);
    for (const f of look('R06', at).findings) expect(look('R02', scene({ routes: [route(0, 'a>b', (f.evidence.line ?? []) as Spot[]), wall] })).findings).toEqual([]);
  });

  it('does not offer a way over the text of another line, or along a border', () => {
    const own = { nodes: ends, routes: [route(0, 'a>b', detour)] };
    expect(values('R06', scene({ ...own, labels: [label('edge:9', 'uno', [40, -300, 20, 316])] }))).toEqual([]);
    expect(values('R06', scene({ ...own, labels: [label('edge:0', 'uno', [40, -6, 20, 12])] }))).toEqual([4]);
    expect(values('R06', scene({ ...own, nodes: [...ends, frame('k', [20, 0, 60, 90])] }))).toEqual([]);
  });

  describe('in a large drawing', () => {
    const LINES = 120;
    /** Rows of boxes, and lines to one with four walls around it: each search looks at all the room before it knows that there is no way. */
    const crowd = (boxes: number): Snapshot => {
      const walls = [node('w0', [-60, -60, 220, 10]), node('w1', [-60, 90, 220, 10]), node('w2', [-60, -50, 10, 140]), node('w3', [150, -50, 10, 140])];
      const rows = Array.from({ length: boxes - 5 }, (_, i) => node(`n${i}`, [300 + (i % 12) * 97, -500 + Math.floor(i / 12) * 83, 60, 40]));
      const routes = Array.from({ length: LINES }, (_, i) => {
        const { x, y } = rows[i]?.box ?? { x: 0, y: 0 };
        return route(i, `n${i}>goal`, [[x, y + 20], [x - 15, y + 20], [x - 15, 700 + i], [-200 - i, 700 + i], [-200 - i, 20], [0, 20]]);
      });
      return scene({ nodes: [node('goal', [0, 0, 100, 40]), ...walls, ...rows], routes });
    };

    it('searches all of one of 150 boxes, however much there is to look at', () => {
      expect(look('R06', crowd(150)).counts.unknown).toBe(0);
    });

    it('has one limit of work for all the lines of a larger one, and says what it did not look at', () => {
      const { counts, check } = look('R06', crowd(151));
      const looked = counts.pass + counts.fail;
      expect(counts.unknown).toBeGreaterThan(0);
      expect(looked).toBeGreaterThan(0);
      expect(looked + counts.unknown).toBe(LINES);
      expect(check.pending).toEqual([{ id: 'R06', reason: check.texts.pending.budget, count: counts.unknown }]);
      // The limit is of work and not of time: it is always the same.
      expect(look('R06', crowd(151)).findings).toEqual(check.findings);
    });
  });

  it('has nothing to say of a loop or of a curve', () => {
    expect(look('R06', scene({ nodes: ends, routes: [route(0, 'a>a', detour)] })).counts.na).toBe(1);
    expect(look('R06', scene({ nodes: ends, routes: [route(0, 'a>b', detour, { contract: 'curved' })] })).counts.na).toBe(1);
  });
});

describe('R07 container-border-run', () => {
  const at = (points: Spot[], extra: Partial<RouteItem> = {}): Snapshot => scene({ nodes: [frame('k', [10, 0, 100, 20], { border: 0 })], routes: [route(0, 'a>b', points, extra)] });

  it('measures the run on the border', () => {
    expect(look('R07', at([[10, 4], [10, 12]])).findings).toMatchObject([{ severity: 'high', subject: ['a -> b', 'k'], measurement: { value: 8 }, evidence: { line: [[10, 4], [10, 12]] } }]);
    expect(values('R07', at([[0, 5], [30, 5]]))).toEqual([]);
  });

  it('warns of a line that goes along it without air', () => {
    // A line of width 1 at 1.4 leaves 0.9.
    const near = look('R07', at([[8.6, 4], [8.6, 16]])).findings;
    expect(near).toMatchObject([{ severity: 'medium', measurement: { threshold: 1, length: 12 } }]);
    expect(near[0]?.measurement.value).toBeCloseTo(0.9);
    expect(values('R07', at([[8.5, 4], [8.5, 16]]))).toEqual([]);
    expect([7.99, 8].map((n) => values('R07', at([[8.6, 4], [8.6, 4 + n]])).length)).toEqual([0, 1]);
  });

  it('finds it also in a small view, where a pixel is many units', () => {
    const small = { ...at([[2, 1], [2, 19]]), context: { theme: 'light' as const, scale: 0.1, timeMs: 0 } };
    const tall = scene({ ...small, scale: 0.1, canvas: [0, 0, 999, 999], nodes: [frame('k', [10, 0, 100, 200], { border: 0 })], routes: [route(0, 'a>b', [[2, 10], [2, 190]])] });
    expect(look('R07', tall).findings).toMatchObject([{ severity: 'medium' }]);
  });

  it('lets a line that joins the frame end on it', () => {
    expect(values('R07', { ...at([[10, 4], [10, 12]]), routes: [route(0, 'a>k', [[10, 4], [10, 12]])] })).toEqual([]);
  });
});

describe('R08 label-route-clearance', () => {
  const at = (y: number, width: number, owner = 'edge:9'): Snapshot => scene({ labels: [label(owner, 'uno', [0, 0, 40, 20])], routes: [route(0, 'a>b', [[-50, y], [90, y]], { width })] });

  it('measures from the ink of the line', () => {
    expect(look('R08', at(23, 4)).findings).toMatchObject([{ severity: 'high', subject: ['uno', 'a -> b'], measurement: { value: 1, axis: 3 } }]);
    expect(values('R08', at(23, 2))).toEqual([]);
    expect(values('R08', at(22.9, 2))[0]).toBeCloseTo(1.9);
  });

  it('asks by profile', () => {
    expect((['draft', 'standard', 'presentation', 'strict'] as const).map((profile) => values('R08', at(23, 2), { profile }).length)).toEqual([0, 0, 1, 1]);
    expect(values('R08', at(25, 2), { profile: 'presentation' })).toEqual([]);
  });

  it('lets a label be on its own line, and says what a plate hides of another one', () => {
    expect(values('R08', at(10, 2, 'edge:0'))).toEqual([]);
    const plate = scene({ labels: [label('edge:9', 'uno', [0, 0, 40, 20], { mask: regionOfBox(rect([-5, -5, 50, 30])), z: 99 })], routes: [route(0, 'a>b', [[-50, 10], [90, 10]])] });
    expect(look('R08', plate).findings[0]?.measurement).toMatchObject({ value: 0, hidden: 50 });
  });

  it('measures from a plate much bigger than its letters', () => {
    expect(values('R08', scene({ labels: [label('edge:9', 'uno', [0, 0, 40, 20], { mask: regionOfBox(rect([-60, -60, 160, 140])) })], routes: [route(0, 'a>b', [[-50, 81], [90, 81]])] }))).toEqual([0.5]);
  });

  it('does not look at the text inside a box', () => {
    expect(look('R08', scene({ labels: [label('node:a', 'uno', [0, 0, 40, 20])], routes: [route(0, 'a>b', [[-50, 10], [90, 10]])] })).counts.na).toBe(1);
  });
});

describe('R09 label-ownership', () => {
  const at = (own: number, other: number | undefined, extra = {}): Snapshot =>
    scene({ labels: [label('edge:0', 'uno', [0, 0, 40, 20], extra)], routes: [route(0, 'a>b', [[-50, 20 + own], [90, 20 + own]]), ...(other === undefined ? [] : [route(1, 'c>d', [[-50, -other], [90, -other]])])] });

  it('finds a text that seems to be of another line', () => {
    expect(look('R09', at(8, 3)).findings).toMatchObject([{ severity: 'medium', subject: ['uno', 'a -> b', 'c -> d'], measurement: { value: -5, own: 8, other: 3 } }]);
    expect(values('R09', at(8, 3, { hasGuide: true }))).toEqual([]);
  });

  it('asks when both are as near', () => {
    expect(values('R09', at(3, 4))).toEqual([1]);
    expect(values('R09', at(3, 4.01))).toEqual([]);
    expect(values('R09', at(8, 8))).toEqual([0]);
    expect(values('R09', at(8.01, 8.01))).toEqual([]);
    expect(values('R09', at(12, 11))).toEqual([]);
    expect(values('R09', at(12, 10.9))[0]).toBeCloseTo(-1.1);
  });

  it('is right without another line, and does not know without its own', () => {
    expect(look('R09', at(8, undefined)).counts).toMatchObject({ pass: 1 });
    expect(look('R09', scene({ labels: [label('edge:7', 'uno', [0, 0, 40, 20])] })).counts).toMatchObject({ unknown: 1 });
  });

  it('names the same line of two at the same distance, in any order', () => {
    const three = at(8, 3);
    const both = [...three.routes, route(2, 'e>f', [[-50, -3], [90, -3]])];
    expect(look('R09', { ...three, routes: [...both].reverse() }).findings).toEqual(look('R09', { ...three, routes: both }).findings);
  });
});

describe('R10 label-drift', () => {
  it('starts after 24 units, whatever the size of the view', () => {
    const at = (d: number, scale = 1, extra = {}): Snapshot => scene({ scale, labels: [label('edge:0', 'uno', [0, 0, 40, 20], extra)], routes: [route(0, 'a>b', [[-50, 20 + d], [90, 20 + d]])] });
    expect(look('R10', at(25)).findings).toMatchObject([{ severity: 'medium', measurement: { value: 25, unit: 'u', threshold: 24 } }]);
    expect(values('R10', at(24))).toEqual([]);
    expect(values('R10', at(25, 0.5))).toEqual([25]);
    expect(values('R10', at(25, 1, { hasGuide: true }))).toEqual([]);
  });
});

describe('R11 port-crowding', () => {
  /** Lines with heads of this half width that arrive at the left side of a box of this height. */
  const side = (height: number, places: number[], half = 5): Snapshot => scene({ nodes: [node('b', [100, 0, 60, height])], routes: places.map((y, i) => withHead(route(i, `s${i}>b`, [[0, y], [100, y]]), 10, half)) });

  it('adds what each head needs', () => {
    expect(look('R11', side(40, [10, 20, 30])).findings).toMatchObject([{ severity: 'high', measurement: { value: 0, needs: 42, has: 40, count: 3, side: 'left' } }]);
    // They have air between them, but the ones at the ends are on the corners.
    expect(look('R11', side(40, [8, 20, 32])).findings).toMatchObject([{ measurement: { value: -2, needs: 42, has: 40 } }]);
    expect(values('R11', side(42, [9, 21, 33]))).toEqual([]);
  });

  it('looks at each pair of neighbours', () => {
    expect(values('R11', side(200, [50, 62]))).toEqual([]);
    expect(values('R11', side(200, [50, 61.9]))[0]).toBeCloseTo(1.9);
    expect(values('R11', side(200, [50, 61.9]), { profile: 'draft' })).toEqual([]);
  });

  it('finds two ends in one place, unless they are one trunk', () => {
    const same = side(100, [50, 50]);
    expect(told('R11', same)).toEqual(['high b / s0 -> b / s1 -> b']);
    expect(values('R11', { ...same, routes: same.routes.map((r) => ({ ...r, bundle: 't' })) })).toEqual([]);
    // A trunk of three heads of ten fits in a side of thirty.
    const trunk = side(30, [15, 15, 15]);
    expect(values('R11', { ...trunk, routes: trunk.routes.map((r) => ({ ...r, bundle: 't' })) })).toEqual([]);
  });

  it('says nothing of one line, or of lines on different sides', () => {
    expect(look('R11', side(8, [4])).counts).toMatchObject({ pass: 1, fail: 0 });
    expect(values('R11', scene({ nodes: [node('b', [0, 0, 60, 60])], routes: [route(0, 'b>x', [[60, 2], [90, 2]]), route(1, 'b>y', [[58, 0], [58, -30]])] }))).toEqual([]);
  });
});

describe('R12 legend-clearance', () => {
  const box: Rect = [0, 0, 100, 40];
  const at = (extra: Scene): Snapshot => scene({ legend: { id: 'legend', box: rect(box), region: regionOfBox(rect(box)), z: 50, required: true }, ...extra });
  const over = (y: number, width = 1): Scene => ({ routes: [route(0, 'a>b', [[-20, y], [120, y]], { width })] });

  it('keeps two pixels from the lines', () => {
    expect(look('R12', at(over(42, 1))).findings).toMatchObject([{ severity: 'high', measurement: { value: 1.5, threshold: 2 } }]);
    expect(values('R12', at(over(42.5, 1)))).toEqual([]);
    expect(values('R12', at(over(42.5, 1)), { profile: 'strict' })).toEqual([2]);
    expect(values('R12', at(over(20)))).toEqual([0]);
  });

  it('looks at boxes, texts and the controls of the page', () => {
    expect(values('R12', at({ nodes: [node('a', [100, 0, 50, 50])], labels: [label('edge:3', 'uno', [0, 41, 30, 10])] })).sort()).toEqual([0, 1]);
    expect(look('R12', at({ reserves: [{ id: 'zoom', box: rect([90, 30, 30, 30]) }] })).findings).toMatchObject([{ measurement: { value: 100, unit: 'px²' } }]);
    expect(values('R12', at({ reserves: [{ id: 'zoom', box: rect([100, 30, 30, 30]) }] }))).toEqual([]);
  });

  it('fails when the file asked for one and it is not there', () => {
    expect(told('R12', scene({ isLegendMissing: true }))).toHaveLength(1);
  });
});
