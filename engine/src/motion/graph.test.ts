import { describe, expect, it } from 'vitest';
import { CHAIN, fixtureSvg } from './fixtures/svg.js';
import { stepRuns } from './css.js';
import { motionGraph } from './graph.js';
import { autoSequence, topoOrder } from './sequence.js';

describe('motionGraph', () => {
  it('reads nodes, edges and the viewBox', () => {
    const g = motionGraph(CHAIN);
    expect(g.nodes.map((n) => n.key)).toEqual(['c', 'a', 'b']);
    expect(g.nodes[1]?.box).toEqual({ x: 0, y: 0, width: 100, height: 40 });
    expect(g.edges).toEqual([
      { index: 0, from: 'a', to: 'b', both: false },
      { index: 1, from: 'b', to: 'c', both: true },
    ]);
    expect([g.x, g.y, g.width, g.height]).toEqual([0, 0, 800, 400]);
  });

  it('keys by data-path without data-id, skips nested nodes and legends', () => {
    const svg =
      '<svg viewBox="-10 -5 300 200"><g class="ch-series oak-node" data-series="0" data-path="series.0" data-x="1" data-y="2" data-w="3" data-h="4">' +
      '<g class="oak-node" data-path="series.0.data.0" data-x="1" data-y="2" data-w="1" data-h="1"><rect/></g></g>' +
      '<g class="legend"><g class="oak-node" data-id="ghost" data-x="0" data-y="0" data-w="1" data-h="1"></g></g>' +
      '<g class="oak-node" data-id="a&amp;b" data-path="participants.0" data-x="5" data-y="6" data-w="7" data-h="8"></g></svg>';
    const g = motionGraph(svg);
    expect(g.nodes.map((n) => n.key)).toEqual(['series.0', 'a&b']);
    expect([g.x, g.y, g.width, g.height]).toEqual([-10, -5, 300, 200]);
  });

  it('ignores markup inside style blocks and edges without ends', () => {
    const svg = '<svg viewBox="0 0 10 10"><style>.oak-edge > path { x: 1 }</style><g class="oak-edge" data-index="4"><path class="e-flow" d="M0 0L1 1"/></g></svg>';
    expect(motionGraph(svg).edges).toEqual([{ index: 4, both: false }]);
  });
});

const drawing = (nodes: Parameters<typeof fixtureSvg>[0], edges: Parameters<typeof fixtureSvg>[1] = []) => motionGraph(fixtureSvg(nodes, edges));
const link = (pair: string) => ({ from: pair[0] ?? '', to: pair[1] ?? '' });

describe('topoOrder', () => {
  it('puts a node after all that point to it, even when it is higher', () => {
    const g = drawing([{ id: 'sink', x: 0, y: 0 }, { id: 'left', x: 0, y: 200 }, { id: 'right', x: 300, y: 100 }], [{ from: 'left', to: 'sink' }, { from: 'right', to: 'sink' }]);
    expect(topoOrder(g)).toEqual(['right', 'left', 'sink']);
  });

  it('breaks ties by height, then from the left, then by the order of the drawing', () => {
    const g = drawing([{ id: 'low', x: 0, y: 90 }, { id: 'twin1', x: 50, y: 10 }, { id: 'twin2', x: 50, y: 10 }, { id: 'first', x: 5, y: 10 }]);
    expect(topoOrder(g)).toEqual(['first', 'twin1', 'twin2', 'low']);
  });

  it('takes a freed node before the lower ones that were waiting', () => {
    const g = drawing([{ id: 'r', x: 0, y: 0 }, { id: 's', x: 100, y: 50 }, { id: 't', x: 0, y: 20 }], [{ from: 'r', to: 't' }]);
    expect(topoOrder(g)).toEqual(['r', 't', 's']);
  });

  it('leaves a cycle by its highest node and then goes on', () => {
    const g = drawing(
      [{ id: 'z', x: 0, y: 300 }, { id: 'y', x: 0, y: 200 }, { id: 'x', x: 0, y: 100 }, { id: 'w', x: 0, y: 400 }],
      [{ from: 'x', to: 'y' }, { from: 'y', to: 'z' }, { from: 'z', to: 'x' }, { from: 'z', to: 'w' }],
    );
    expect(topoOrder(g)).toEqual(['x', 'y', 'z', 'w']);
  });

  it('does not count self loops and unknown ends, and permits repeated edges', () => {
    const g = drawing(
      [{ id: 'p', x: 100, y: 0 }, { id: 'q', x: 0, y: 0 }],
      [{ from: 'q', to: 'q' }, { from: 'ghost', to: 'q' }, { from: 'p', to: 'ghost' }, { from: 'p', to: 'q' }, { from: 'p', to: 'q' }],
    );
    expect(topoOrder(g)).toEqual(['p', 'q']);
  });
});

describe('autoSequence', () => {
  it('puts each edge in the step of its later end, in the order of the graph', () => {
    const nodes = [{ id: 'm', x: 0, y: 0 }, { id: 'n', x: 0, y: 100 }, { id: 'o', x: 0, y: 200 }];
    expect(autoSequence(drawing(nodes, ['no', 'mo', 'mn', 'oo'].map(link)))).toEqual([
      { nodes: ['m'], edges: [] },
      { nodes: ['n'], edges: [2] },
      { nodes: ['o'], edges: [0, 1, 3] },
    ]);
  });

  it('uses the one known end, and the last step when there is none', () => {
    const g = drawing([{ id: 'm', x: 0, y: 0 }, { id: 'n', x: 0, y: 100 }], [{ from: 'ghost', to: 'm' }, { from: 'ghost', to: 'other' }]);
    expect(autoSequence(g).map((s) => s.edges)).toEqual([[0], [1]]);
  });

  it('gives one step to edges without nodes and none to an empty drawing', () => {
    expect(autoSequence(drawing([], ['ab', 'cd'].map(link)))).toEqual([{ nodes: [], edges: [0, 1] }]);
    expect(autoSequence(drawing([]))).toEqual([]);
  });

  it('orders a large drawing in a short time, each node once', () => {
    const count = 4000;
    const nodes = Array.from({ length: count }, (_, i) => ({ key: `n${i}`, box: { x: i % 40, y: Math.floor(i / 40), width: 1, height: 1 } }));
    const edges = Array.from({ length: 2 * count }, (_, index) => ({ index, from: `n${(index * 7) % count}`, to: `n${(index * 13 + 1) % count}`, both: false }));
    const start = performance.now();
    const steps = autoSequence({ nodes, edges, width: 40, height: 100 });
    expect(performance.now() - start).toBeLessThan(500);
    expect(new Set(steps.flatMap((s) => s.nodes)).size).toBe(count);
    expect(steps.flatMap((s) => s.edges)).toHaveLength(edges.length);
  });
});

describe('stepRuns', () => {
  it.each<[number[], [number, number][]]>([
    [[], []],
    [[7], [[7, 7]]],
    [[3, 3, 3], [[3, 3]]],
    [[9, 2, 5], [[2, 2], [5, 5], [9, 9]]],
    [[6, 4, 5, 4, 3], [[3, 6]]],
    [[8, 1, 5, 2, 8, 6], [[1, 2], [5, 6], [8, 8]]],
  ])('groups %j', (places, runs) => {
    const given = [...places];
    expect(stepRuns(places)).toEqual(runs);
    expect(places).toEqual(given);
  });
});
