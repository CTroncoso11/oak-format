import { describe, expect, it } from 'vitest';
import { cutInParts, frame, label, look, moved, node, rect, route, scene, type Rect } from '../testing.js';
import type { NodeItem, Snapshot } from '../types.js';
import { balanceOf, framing, Mask, oddGaps } from './layout-rules.js';
import { regionOfBox } from '../../geometry.js';

const pinned = (name: string, box: Rect, extra: Partial<NodeItem> = {}): NodeItem => node(name, box, { isPinned: true, ...extra });
const rows = (ys: readonly number[], extra: Partial<NodeItem> = {}): Snapshot => scene({ nodes: ys.map((y, i) => pinned(`n${i}`, [i * 150, y, 100, 40], extra)) });
const gaps = (list: readonly number[]): Snapshot => {
  let x = 0;
  return scene({ nodes: [0, ...list].map((gap, i) => pinned(`n${i}`, [(x += gap + (i > 0 ? 100 : 0)), 0, 100, 40])) });
};
const values = (id: 'P01' | 'P02' | 'P03' | 'P04' | 'P05', s: Snapshot): (number | null)[] => look(id, s).findings.map((f) => f.measurement.value);

describe('composition', () => {
  it('says nothing of what has its own order', () => {
    for (const type of ['chart', 'gantt', 'sequence', 'topic', 'wireframe'] as const) for (const id of ['P01', 'P02', 'P03', 'P04', 'P05'] as const) expect(look(id, { ...rows([20, 20, 20, 25]), type }).counts, `${type} ${id}`).toMatchObject({ na: 1, fail: 0 });
  });

  it('does not depend on the place, on the order of the pieces or on the points of a line', () => {
    const all = scene({ canvas: [0, 0, 1000, 500], nodes: [pinned('a', [0, 20, 100, 40]), pinned('b', [124, 20, 100, 40]), pinned('c', [248, 20, 100, 40]), pinned('d', [389, 25, 100, 40])], routes: [route(0, 'a>b', [[100, 40], [124, 40]])] });
    for (const id of ['P01', 'P02', 'P03', 'P04', 'P05'] as const) {
      const told = values(id, all);
      const same = (s: Snapshot): void => values(id, s).forEach((v, i) => expect(v, id).toBeCloseTo(told[i] ?? NaN, 6));
      expect(values(id, { ...all, nodes: [...all.nodes].reverse() })).toHaveLength(told.length);
      same({ ...all, nodes: [...all.nodes].reverse() });
      same(moved(all, { x: 40, y: -30 }));
      same(cutInParts(all, 3));
    }
  });
});

describe('P01 alignment', () => {
  it('finds the one out of its row', () => {
    expect(look('P01', rows([20, 20, 20, 25])).findings).toMatchObject([{ severity: 'medium', subject: ['n3'], measurement: { value: 5 }, suggestions: [{ kind: 'move', candidate: [0, -5] }] }]);
    expect(values('P01', rows([20, 20, 20, 22]))).toEqual([]);
  });
  it('takes what is far for another place, and what has a side in line for aligned', () => {
    expect(values('P01', rows([20, 20, 20, 33]))).toEqual([]);
    expect(values('P01', scene({ nodes: [0, 1, 2].map((i) => pinned(`n${i}`, [i * 150, 20, 100, 40])).concat(pinned('tall', [450, 20, 100, 50])) }))).toEqual([]);
  });
  it('leaves the automatic layout alone, and what hangs from another frame', () => {
    expect(values('P01', rows([20, 20, 20, 25], { isPinned: false }))).toEqual([]);
    const s = rows([20, 20, 20, 25]);
    expect(look('P01', { ...s, nodes: [frame('f', [440, 0, 120, 90]), ...s.nodes.map((n) => (n.name === 'n3' ? { ...n, parent: 'frame:f' } : n))] }).counts.fail).toBe(0);
  });
});

describe('P02 inconsistent-spacing', () => {
  it('finds the gap that is not as the others', () => {
    expect(look('P02', gaps([24, 24, 24, 41])).findings).toMatchObject([{ severity: 'medium', subject: ['n3', 'n4'], measurement: { value: 17, usual: 24, gap: 41 } }]);
    expect(values('P02', gaps([24, 24, 24, 28]))).toEqual([]);
    expect(look('P02', gaps([24, 41])).counts.na).toBe(1);
  });
  it('does not count a gap that holds a text', () => {
    const s = gaps([24, 24, 24, 41]);
    expect(look('P02', { ...s, labels: [label('edge:0', 'yes', [500, 10, 20, 10])] }).findings).toEqual([]);
  });
  it('lets the ones that are different in general be', () => expect(oddGaps([10, 40, 70, 100]).odd).toEqual([]));
});

describe('P03 visual-density', () => {
  // 14000 of 16384 pixels.
  const four = (names = 4): Snapshot => scene({ canvas: [-8, -8, 144, 144], nodes: Array.from({ length: names }, (_, i) => node(`n${i}`, [i * (112 / names), 0, 112 / names, 125])) });
  it('measures the crowd of a window', () => {
    const [found] = look('P03', four()).findings;
    expect(found).toMatchObject({ severity: 'medium', measurement: { things: 4 } });
    expect(found?.measurement.value).toBeCloseTo(0.8545, 3);
  });
  it('a big box alone is not a crowd', () => expect(look('P03', four(1)).findings).toEqual([]));
  it('counts ink once, however many are there', () => {
    const mask = new Mask(rect([0, 0, 100, 100]));
    for (const box of [[0, 0, 50, 100], [25, 0, 50, 100]] as const) mask.add(regionOfBox(rect(box)));
    expect(mask.share(rect([0, 0, 100, 100]))).toBeCloseTo(0.75, 9);
    expect(mask.biggestVoid()).toEqual({ x: 75, y: 0, width: 25, height: 100 });
  });
});

describe('P04 excessive-whitespace', () => {
  const box: Rect = [300, 100, 400, 300];
  // Four pieces of 100 of width in the corners of the content.
  const nodes = [node('a', [300, 100, 100, 60]), node('b', [600, 100, 100, 60]), node('c', [300, 340, 100, 60]), node('d', [600, 340, 100, 60])];
  it('measures what can be cut off', () => {
    const { spare, sides } = framing(rect([0, 0, 1000, 500]), rect(box), 8);
    expect(spare).toBeCloseTo(0.7371, 3);
    expect(sides.left).toBe(300);
    expect(look('P04', scene({ canvas: [0, 0, 1000, 500], nodes })).findings).toMatchObject([{ severity: 'medium', measurement: { side: 'left', gap: 300 } }]);
  });
  it('knows a place that is kept for something', () => {
    expect(look('P04', scene({ canvas: [0, 0, 1000, 500], nodes, reserves: [{ id: 'title', box: rect([8, 8, 984, 484]) }] as unknown as Snapshot['reserves'] })).findings).toEqual([]);
  });
});

describe('P05 visual-balance', () => {
  const page = rect([0, 0, 800, 600]);
  it('measures how far the weight is', () => {
    expect(balanceOf([{ weight: 1, at: { x: 550, y: 300 } }], page)?.off).toBeCloseTo(0.3, 9);
    expect(balanceOf([{ weight: 1, at: { x: 525, y: 300 } }], page)?.off).toBeCloseTo(0.25, 9);
  });
  it('is only a note', () => {
    const at = (x: number): Snapshot => scene({ canvas: [0, 0, 800, 600], nodes: [node('a', [x - 50, 280, 100, 40])] });
    expect(look('P05', at(560)).findings).toMatchObject([{ severity: 'info', subject: expect.any(Array) }]);
    expect(look('P05', at(500)).findings).toEqual([]);
  });
});
