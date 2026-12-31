import { describe, expect, it } from 'vitest';
import { matrixOf, moveRegion, regionOfBox } from '../../geometry.js';
import { frame, label, look, node, paint, ring, route, run, scene, type Rect, type Scene, type Spot } from '../testing.js';
import type { Snapshot } from '../types.js';

const failed = (id: Parameters<typeof look>[0], snapshot: Snapshot, options?: Parameters<typeof look>[2]): { severity: string; value: number | null; subject: string[] }[] => look(id, snapshot, options).findings.map((f) => ({ severity: f.severity, value: f.measurement.value, subject: f.subject }));
const values = (id: Parameters<typeof look>[0], snapshot: Snapshot, options?: Parameters<typeof look>[2]): (number | null)[] => failed(id, snapshot, options).map((f) => f.value);

describe('G01 geometry-integrity', () => {
  it('tells what is broken, with its attribute and its value', () => {
    const { findings, counts } = look('G01', scene({ nodes: [node('a', [0, 0, 10, 10])], broken: [{ id: 'node:a', what: 'negative', attribute: 'width', value: '-1' }] }));
    expect(findings).toMatchObject([{ severity: 'critical', blocking: true, subject: ['a'], measurement: { value: null, attribute: 'width', written: '-1' } }]);
    expect(counts).toMatchObject({ pass: 1, fail: 1 });
  });

  it('stops in every profile', () => {
    for (const profile of ['draft', 'standard', 'presentation', 'strict'] as const) expect(look('G01', scene({ broken: [{ id: 'drawing', what: 'root', attribute: 'svg', value: '2' }] }), { profile }).findings[0]?.blocking).toBe(true);
  });

  it('has a sentence for each kind', () => {
    for (const what of ['number', 'negative', 'viewBox', 'root', 'tangent'] as const) expect(look('G01', scene({ broken: [{ id: 'x', what, attribute: 'r', value: '2' }] })).findings[0]?.message).toBeTruthy();
  });

  it('takes a line without width as a good one', () => {
    expect(look('G01', scene({ routes: [route(0, 'a>b', [[5, 0], [5, 20]])] })).findings).toEqual([]);
  });
});

describe('G02 node-overlap', () => {
  const two = (dx: number, dy = 0): Snapshot => scene({ nodes: [node('a', [0, 0, 100, 60]), node('b', [dx, dy, 100, 60])] });

  it('measures the area, the share and the way out', () => {
    const { findings } = look('G02', two(95));
    expect(findings).toMatchObject([{ severity: 'critical', subject: ['a', 'b'], measurement: { value: 300, share: 0.05, moveX: -5, moveY: 0 }, evidence: { box: [95, 0, 5, 60], point: [97.5, 30] }, suggestions: [{ kind: 'move', candidate: [-5, 0], requiresRecheck: true }] }]);
    expect(values('G02', two(100))).toEqual([]);
  });

  it('needs more than half a pixel, and more than four or a big share to be critical', () => {
    const corner = (side: number): Snapshot => two(100 - side, 60 - side);
    expect(values('G02', corner(Math.sqrt(0.5) - 1e-6))).toEqual([]);
    expect(failed('G02', corner(0.75))[0]?.severity).toBe('medium');
    expect(failed('G02', corner(1.99))[0]?.severity).toBe('medium');
    expect(failed('G02', corner(2))[0]?.severity).toBe('critical');
    // 1 of 100 is a big share of a small piece.
    expect(failed('G02', scene({ nodes: [node('a', [0, 0, 10, 10]), node('b', [9, 9, 10, 10])] }))[0]).toMatchObject({ severity: 'critical', value: 1 });
  });

  it('counts pixels of the screen', () => {
    expect(values('G02', { ...two(95), context: { theme: 'light', scale: 0.5, timeMs: 0 } })).toEqual([75]);
  });

  it('lets a frame hold its pieces, at any depth, and not the ones of another', () => {
    const inside = [frame('out', [0, 0, 300, 300]), frame('in', [10, 10, 200, 200], { parent: 'frame:out' }), node('a', [20, 20, 50, 50], { parent: 'frame:in' })];
    expect(values('G02', scene({ nodes: inside }))).toEqual([]);
    expect(failed('G02', scene({ nodes: [...inside, node('b', [240, 240, 50, 50])] }))[0]?.subject).toEqual(['out', 'b']);
  });

  it('looks at the real body: two diamonds with their boxes one over the other', () => {
    const diamond = (x: number, y: number): Spot[] => [[x + 50, y], [x + 100, y + 50], [x + 50, y + 100], [x, y + 50]];
    const at = (x: number, y: number): Snapshot => scene({ nodes: [node('a', [0, 0, 100, 100], { body: ring(...diamond(0, 0)) }), node('b', [x, y, 100, 100], { body: ring(...diamond(x, y)) })] });
    expect(values('G02', at(55, 55))).toEqual([]);
    expect(values('G02', at(40, 40))[0]).toBeCloseTo(1000);
  });

  it('does not look at what is not seen, at free shapes or at the parts of a chart', () => {
    const over: Rect = [10, 10, 50, 50];
    for (const extra of [{ opacity: 0 }, { kind: 'shape' as const }, { kind: 'part' as const }]) expect(look('G02', scene({ nodes: [node('a', [0, 0, 100, 60]), node('b', over, extra)] })).counts).toMatchObject({ na: 1, fail: 0 });
  });

  it('counts every pair, near or not', () => {
    expect(look('G02', scene({ nodes: [0, 1, 2, 3].map((i) => node(`n${i}`, [i * 500, 0, 10, 10])) })).counts).toMatchObject({ pass: 6, fail: 0 });
  });
});

describe('G03 edge-through-node', () => {
  const through = (y: number, width = 1, ends = 'x>z'): Snapshot => scene({ nodes: [node('b', [5, 0, 10, 10])], routes: [route(0, ends, [[0, y], [20, y]], { width })] });

  it('measures what goes inside', () => {
    expect(look('G03', through(5)).findings).toMatchObject([{ severity: 'critical', subject: ['x -> z', 'b'], measurement: { value: 10 }, evidence: { point: [10, 5], line: [[5, 5], [15, 5]] } }]);
    expect(values('G03', through(20))).toEqual([]);
  });

  it('asks for room by profile, from the ink of the line', () => {
    // The ink of a line of width 2 at y = 14 starts at 13, which is 3 from the box.
    expect(values('G03', through(14, 2))).toEqual([]);
    expect(failed('G03', through(13.9, 2))[0]).toMatchObject({ severity: 'medium' });
    expect(values('G03', through(13.9, 2))[0]).toBeCloseTo(2.9);
    expect(values('G03', through(14, 2), { profile: 'presentation' })).toEqual([3]);
    expect(values('G03', through(12, 2), { profile: 'draft' })).toEqual([]);
  });

  it('says that the ink touches though its middle is outside', () => {
    expect(failed('G03', through(11, 4))[0]).toMatchObject({ severity: 'critical', value: 0 });
  });

  it('lets a line touch its own two ends', () => {
    const ends = (points: Spot[]): Snapshot => scene({ nodes: [node('a', [0, 0, 100, 60]), node('b', [200, 0, 100, 60])], routes: [route(0, 'a>b', points)] });
    expect(values('G03', ends([[100, 30], [200, 30]]))).toEqual([]);
    // Up to the middle is how an anchor in the centre is drawn; through all of it is a mistake.
    expect(values('G03', ends([[80, 30], [200, 30]]))).toEqual([]);
    expect(values('G03', ends([[100, 30], [300, 30]]))).toEqual([100]);
  });

  it('finds a line that goes out of its box and in again', () => {
    const { findings } = look('G03', scene({ nodes: [node('a', [0, 0, 100, 60]), node('b', [200, 0, 100, 60])], routes: [route(0, 'a>b', [[100, 10], [120, 10], [120, 30], [40, 30], [40, 100], [250, 100], [250, 60]])] }));
    expect(findings[0]?.measurement.value).toBeCloseTo(90);
  });

  it('lets a loop leave and come back to its own box', () => {
    expect(values('G03', scene({ nodes: [node('a', [0, 0, 100, 60])], routes: [route(0, 'a>a', [[100, 20], [130, 20], [130, 40], [100, 40]])] }))).toEqual([]);
  });

  it('goes through the frames, and has nothing to say of a sequence', () => {
    expect(look('G03', scene({ nodes: [frame('f', [5, 0, 10, 10])], routes: [route(0, 'x>z', [[0, 5], [20, 5]])] })).counts.na).toBe(1);
    expect(look('G03', { ...through(5), type: 'sequence' }).counts.na).toBe(1);
  });
});

describe('G04 label-overlap', () => {
  const two = (a: Rect, b: Rect): Snapshot => scene({ labels: [label('edge:0', 'uno', a), label('edge:1', 'dos', b)] });

  it('measures the ink that two texts share', () => {
    expect(look('G04', two([0, 0, 20, 10], [18, 7, 20, 10])).findings).toMatchObject([{ severity: 'critical', measurement: { value: 6 }, evidence: { box: [18, 7, 2, 3] } }]);
    expect(values('G04', two([0, 0, 20, 10], [22, 0, 20, 10]))).toEqual([]);
    expect(values('G04', two([0, 0, 20, 10], [19.5, 9, 20, 10]))).toEqual([]);
    expect(values('G04', two([0, 0, 20, 10], [19.4, 9, 20, 10]))[0]).toBeCloseTo(0.6);
  });

  it('is not sure of an estimated text that only touches a little', () => {
    const guess = { confidence: 'estimated' as const };
    const near = (x: number): Snapshot => scene({ labels: [label('edge:0', 'uno', [0, 0, 40, 10], { runs: [run('uno', [0, 0, 40, 10], guess)] }), label('edge:1', 'dos', [x, 0, 40, 10], { runs: [run('dos', [x, 0, 40, 10], guess)] })] });
    expect(look('G04', near(39)).counts).toMatchObject({ unknown: 1, fail: 0 });
    expect(look('G04', near(39)).check.pending).toMatchObject([{ id: 'G04', count: 1 }]);
    expect(look('G04', near(20)).counts).toMatchObject({ unknown: 0, fail: 1 });
  });

  it('checks two lines of one text and not two runs of one line', () => {
    const own = (first: ReturnType<typeof run>, second: ReturnType<typeof run>): Snapshot => scene({ labels: [label('node:a', 'x', [0, 0, 1, 1], { runs: [first, second] })] });
    expect(values('G04', own(run('a', [0, 0, 20, 10]), run('b', [0, 7, 20, 10])))).toEqual([60]);
    expect(values('G04', own(run('a', [0, 0, 20, 10]), run('b', [19.8, 0, 20, 10])))).toEqual([]);
  });

  it('finds the text of a line over a box, and not the text of the box', () => {
    const nodes = [node('a', [0, 0, 100, 60])];
    expect(look('G04', scene({ nodes, labels: [label('edge:0', 'uno', [90, 10, 30, 10])] })).findings).toMatchObject([{ subject: ['uno', 'a'], measurement: { value: 100 } }]);
    expect(values('G04', scene({ nodes, labels: [label('node:a', 'uno', [10, 10, 30, 10])] }))).toEqual([]);
  });

  it('finds a text over an icon, without its air', () => {
    const at = (x: number): Snapshot => scene({ labels: [label('node:a', 'uno', [x, 0, 40, 20])], paints: [paint('i', [0, 0, 20, 20], undefined, { isIcon: true })] });
    expect(values('G04', at(10))[0]).toBeCloseTo(7.6 * 15.2);
    expect(values('G04', at(18))).toEqual([]);
  });

  it('does not look at a text that is not seen', () => {
    expect(look('G04', scene({ labels: [label('edge:0', 'uno', [0, 0, 20, 10], { runs: [run('uno', [0, 0, 20, 10], { opacity: 0 })] })] })).counts.na).toBe(1);
  });
});

describe('G05 container-overflow', () => {
  const child = (right: number, extra = {}): Snapshot => scene({ nodes: [frame('k', [0, 0, 90, 100]), node('a', [50, 20, right - 50, 10], { parent: 'frame:k', ...extra })] });

  it('measures how far a piece goes out of its frame', () => {
    expect(look('G05', child(94)).findings).toMatchObject([{ severity: 'high', subject: ['a', 'k'], measurement: { value: 4, area: 40 }, evidence: { box: [90, 20, 4, 10] } }]);
    expect(values('G05', child(90))).toEqual([]);
    expect(values('G05', child(90.04))).toEqual([]);
    // Long and thin: little area, but a person sees it.
    expect(values('G05', scene({ nodes: [frame('k', [0, 0, 90, 100]), node('a', [50, 20, 40.6, 0.5], { parent: 'frame:k' })] }))[0]).toBeCloseTo(0.6);
  });

  it('looks at each frame up, and only at the pieces that have one', () => {
    const nodes = [frame('out', [0, 0, 100, 100]), frame('in', [10, 10, 95, 50], { parent: 'frame:out' }), node('a', [20, 20, 83, 10], { parent: 'frame:in' })];
    expect(failed('G05', scene({ nodes })).map((f) => [f.subject.join('/'), f.value])).toEqual([['in/out', 5], ['a/out', 3]]);
    expect(look('G05', scene({ nodes: [frame('k', [0, 0, 10, 10]), node('a', [0, 0, 50, 50])] })).counts.na).toBe(1);
  });

  it('sees the side that goes over a notch though all the corners are inside', () => {
    const u = ring([0, 0], [100, 0], [100, 100], [60, 100], [60, 40], [40, 40], [40, 100], [0, 100]);
    const { findings } = look('G05', scene({ nodes: [frame('k', [0, 0, 100, 100], { body: u }), node('a', [10, 50, 80, 10], { parent: 'frame:k' })] }));
    expect(findings[0]?.measurement).toMatchObject({ value: 0, area: 200 });
  });

  it('keeps the title free', () => {
    const at = (y: number): Snapshot => scene({ nodes: [frame('k', [0, 0, 100, 100]), node('a', [10, y, 50, 30], { parent: 'frame:k' })], labels: [label('frame:k', 'Zona', [10, 5, 30, 10])] });
    expect(look('G05', at(12)).findings).toMatchObject([{ measurement: { value: 90, unit: 'px²' } }]);
    expect(values('G05', at(15))).toEqual([]);
  });

  it('measures a turned piece by its real corners', () => {
    const turned = moveRegion(matrixOf('rotate(45 50 50)'), regionOfBox({ x: 25, y: 25, width: 50, height: 50 }));
    expect(values('G05', scene({ nodes: [frame('k', [20, 20, 60, 60]), node('a', [25, 25, 50, 50], { body: turned, parent: 'frame:k' })] }))[0]).toBeCloseTo(25 * Math.SQRT2 - 30);
  });
});

describe('G06 canvas-clearance', () => {
  const at = (x: number, extra: Scene = {}): Snapshot => scene({ canvas: [-90, 0, 400, 200], nodes: [node('a', [x, 50, 100, 60])], ...extra });

  it('measures the free room of each side from where the drawing starts', () => {
    expect(look('G06', at(-85)).findings).toMatchObject([{ severity: 'medium', measurement: { value: 5, threshold: 8, side: 'left' } }]);
    expect(values('G06', at(-82))).toEqual([]);
    expect(values('G06', at(-82.01))[0]).toBeCloseTo(7.99);
    expect(look('G06', at(-82)).counts).toMatchObject({ pass: 4, fail: 0 });
  });

  it('asks for more in a presentation and for less in a draft', () => {
    expect((['draft', 'standard', 'strict', 'presentation'] as const).map((profile) => values('G06', at(-80), { profile }).length)).toEqual([0, 0, 1, 1]);
  });

  it('says that something is cut only when it is', () => {
    expect(failed('G06', at(-90.5))[0]).toMatchObject({ severity: 'medium' });
    expect(failed('G06', at(-91))[0]).toMatchObject({ severity: 'critical', value: -1 });
  });

  it('counts lines with their ink, heads and texts', () => {
    expect(values('G06', at(0, { routes: [route(0, 'a>b', [[0, 9], [200, 9]], { width: 4 })] }))).toEqual([7]);
    expect(values('G06', at(0, { labels: [label('edge:0', 'uno', [0, 195, 30, 10])] }))).toEqual([-5]);
  });

  it('lets a frame touch the border, and does not take a ground as a piece', () => {
    expect(values('G06', at(0, { nodes: [frame('k', [-90, 40, 300, 100]), node('a', [0, 50, 100, 60])] }))).toEqual([]);
    expect(values('G06', at(0, { nodes: [node('ground', [-90, 0, 400, 200]), node('a', [0, 50, 100, 60])] }))).toEqual([]);
    expect(look('G06', scene()).counts.na).toBe(1);
  });
});
