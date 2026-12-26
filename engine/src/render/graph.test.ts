import { describe, expect, it } from 'vitest';
import { FAST_LAYOUT_ABOVE, LINEAR_LAYOUT_ABOVE, allPinned, bigGraphOptions, bounds, elkRunCount, layoutGraph, pinned, routeContext, unplaced, type Box, type Layout, type LayoutEdgeIn, type LayoutItem } from './graph.js';
import { useLayoutWorker } from '../platform/node-elk.js';
import { contains, edgeOf, first, isOrthogonal, last, onBorder, overlappingPairs, overlaps } from './test-helpers.js';

const leaf = (id: string, width = 100, height = 40): LayoutItem => ({ kind: 'leaf', id, width, height });
const chain = (ids: string[]): LayoutEdgeIn[] => ids.slice(1).map((to, i) => ({ id: `e${i}`, from: ids[i] ?? '', to }));
const boxOf = (layout: Layout, id: string): Box => {
  const b = layout.boxes.get(id);
  if (!b) throw new Error(`no box for ${id}`);
  return b;
};

const expectRoutedEdges = (layout: Layout, edges: LayoutEdgeIn[]): void => {
  for (const e of edges) {
    const { points } = edgeOf(layout.edges, e.id);
    expect(isOrthogonal(points)).toBe(true);
    expect(onBorder(first(points), boxOf(layout, e.from), 2)).toBe(true);
    expect(onBorder(last(points), boxOf(layout, e.to), 2)).toBe(true);
  }
};

const expectNoOverlap = (layout: Layout, ids: string[]): void => {
  expect(overlappingPairs(new Map(ids.map((id) => [id, boxOf(layout, id)])))).toEqual([]);
};

describe('bounds', () => {
  it('wraps boxes with a margin', () => {
    expect(bounds([{ x: 10, y: 20, width: 30, height: 40 }, { x: 100, y: 0, width: 10, height: 10 }])).toEqual({ x: 0, y: -10, width: 120, height: 80 });
    expect(bounds([{ x: 10, y: 20, width: 30, height: 40 }], 0)).toEqual({ x: 10, y: 20, width: 30, height: 40 });
  });

  it('returns a margin-only box when there is nothing to wrap', () => {
    expect(bounds([])).toEqual({ x: 0, y: 0, width: 20, height: 20 });
  });
});

describe('layout cache and worker', () => {
  const graph = (n: number, size = 100): LayoutItem[] => Array.from({ length: n }, (_v, i) => leaf(`k${i}`, size + n));

  it('does not order a graph with the same structure and sizes again, and hands out independent copies', async () => {
    const items = graph(7);
    const edges = chain(items.map((i) => i.id));
    const first = await layoutGraph(items, edges, 'right');
    const runs = elkRunCount();
    boxOf(first, 'k0').x = -999;
    const again = await layoutGraph(items, edges, 'right');
    expect(elkRunCount()).toBe(runs);
    expect(boxOf(again, 'k0').x).not.toBe(-999);
    await layoutGraph(graph(7, 140), edges, 'right');
    expect(elkRunCount()).toBe(runs + 1);
  });

  it('lays out in a worker thread while a server asks for it', async () => {
    const items = graph(11);
    const ids = items.map((i) => i.id);
    const edges = chain(ids);
    const runs = elkRunCount();
    const release = useLayoutWorker();
    try {
      const layout = await layoutGraph(items, edges, 'down');
      expect(elkRunCount()).toBe(runs + 1);
      expect(layout.boxes.size).toBe(11);
      expectNoOverlap(layout, ids);
      expectRoutedEdges(layout, edges);
    } finally {
      release();
    }
  });
});

describe('layoutGraph', () => {
  it('lays out a box with any valid id like the others', async () => {
    const drawn = async (id: string) => {
      const ids = [id, 'b'];
      const { boxes, edges } = await layoutGraph(ids.map((each) => leaf(each)), chain(ids), 'right');
      return { boxes: [...boxes.values()], edges: [...edges.values()] };
    };
    expect(await drawn('__root')).toEqual(await drawn('a'));
  });

  const ids = ['a', 'b', 'c'];
  const edges = chain(ids);

  it('lays a chain left to right when direction is right', async () => {
    const layout = await layoutGraph(ids.map((id) => leaf(id)), edges, 'right');
    const [a, b, c] = ids.map((id) => boxOf(layout, id));
    expect(a && b && c && a.x + a.width <= b.x && b.x + b.width <= c.x).toBe(true);
    expect(new Set([a?.y, b?.y, c?.y]).size).toBe(1);
    expectNoOverlap(layout, ids);
    expectRoutedEdges(layout, edges);
  });

  it('lays a chain top to bottom when direction is down', async () => {
    const layout = await layoutGraph(ids.map((id) => leaf(id)), edges, 'down');
    const [a, b, c] = ids.map((id) => boxOf(layout, id));
    expect(a && b && c && a.y + a.height <= b.y && b.y + b.height <= c.y).toBe(true);
    expectRoutedEdges(layout, edges);
  });

  it('keeps every box inside the layout frame', async () => {
    const layout = await layoutGraph(ids.map((id) => leaf(id)), edges, 'right');
    for (const id of ids) expect(contains(layout, boxOf(layout, id))).toBe(true);
    expect(layout.width).toBeGreaterThan(0);
    expect(layout.height).toBeGreaterThan(0);
  });

  it('wraps a long chain into rows when an aspect ratio is given', async () => {
    const long = Array.from({ length: 12 }, (_, i) => `n${i}`);
    const free = await layoutGraph(long.map((id) => leaf(id)), chain(long), 'right');
    const wrapped = await layoutGraph(long.map((id) => leaf(id)), chain(long), 'right', 1.5);
    const rows = (l: Layout): number => new Set(long.map((id) => boxOf(l, id).y)).size;
    expect(rows(free)).toBe(1);
    expect(rows(wrapped)).toBeGreaterThan(1);
    expect(wrapped.width).toBeLessThan(free.width);
    expectNoOverlap(wrapped, long);
  });

  it('draws every arrow of a closed loop in rows, also the one that ELK leaves without a line', async () => {
    const loop = Array.from({ length: 20 }, (_, i) => `n${i}`);
    const arrows: LayoutEdgeIn[] = loop.map((from, i) => ({ id: `e${i}`, from, to: loop[(i + 1) % loop.length] ?? '', ...(i % 3 === 0 ? { label: { width: 50, height: 16 } } : {}) }));
    const layout = await layoutGraph(loop.map((id) => leaf(id)), arrows, 'right', 1.6);
    expect(new Set(loop.map((id) => boxOf(layout, id).y)).size).toBeGreaterThan(1);
    expectRoutedEdges(layout, arrows);
    for (const { id, label } of arrows) expect(edgeOf(layout.edges, id).label !== undefined, id).toBe(label !== undefined);
  });

  it('nests groups and keeps children below the title band', async () => {
    const items: LayoutItem[] = [
      leaf('out'),
      { kind: 'group', id: 'g', padTop: 40, children: [leaf('a'), { kind: 'group', id: 'inner', padTop: 30, children: [leaf('b'), leaf('c')] }] },
    ];
    const edges: LayoutEdgeIn[] = [
      { id: 'e0', from: 'out', to: 'a' },
      { id: 'e1', from: 'a', to: 'b' },
      { id: 'e2', from: 'b', to: 'c' },
    ];
    const layout = await layoutGraph(items, edges, 'right');
    const g = boxOf(layout, 'g');
    const inner = boxOf(layout, 'inner');
    expect(contains(g, inner)).toBe(true);
    for (const id of ['a', 'b', 'c']) expect(contains(g, boxOf(layout, id))).toBe(true);
    for (const id of ['b', 'c']) expect(contains(inner, boxOf(layout, id))).toBe(true);
    expect(boxOf(layout, 'a').y).toBeGreaterThanOrEqual(g.y + 40);
    expect(Math.min(boxOf(layout, 'b').y, boxOf(layout, 'c').y)).toBeGreaterThanOrEqual(inner.y + 30);
    expect(overlaps(boxOf(layout, 'out'), g)).toBe(false);
    expectNoOverlap(layout, ['out', 'a', 'b', 'c']);
  });

  it('reserves bottom padding for a group label band, also when positions are pinned', async () => {
    const items: LayoutItem[] = [
      leaf('x'),
      { kind: 'group', id: 'g', padTop: 40, padBottom: 32, children: [leaf('a')] },
    ];
    const edges: LayoutEdgeIn[] = [{ id: 'e0', from: 'x', to: 'a' }];
    for (const layout of [
      await layoutGraph(items, edges, 'right'),
      await layoutGraph(items, edges, 'right', undefined, { x: { x: -80, y: 0 }, a: { x: 120, y: 0 } }),
    ]) {
      const g = boxOf(layout, 'g');
      const a = boxOf(layout, 'a');
      expect(g.y + g.height - (a.y + a.height)).toBeGreaterThanOrEqual(48);
    }
  });

  it('records the routing context of leaves, edges and group title bands', async () => {
    const items: LayoutItem[] = [leaf('x'), { kind: 'group', id: 'g', padTop: 40, children: [leaf('a'), leaf('b')] }];
    const edges: LayoutEdgeIn[] = [
      { id: 'e0', from: 'x', to: 'a' },
      { id: 'e1', from: 'a', to: 'b' },
    ];
    const layout = await layoutGraph(items, edges, 'right');
    const route = layout.route;
    expect(route).toBeDefined();
    expect(Object.keys(route?.leaves ?? {}).sort()).toEqual(['a', 'b', 'x']);
    expect(route?.edges).toEqual(edges);
    const g = boxOf(layout, 'g');
    expect(route?.obstacles).toEqual([{ box: { x: g.x, y: g.y, width: g.width, height: 32 }, members: ['a', 'b'] }]);
    expect(route?.centered).toEqual([]);
    expect(JSON.parse(JSON.stringify(route))).toEqual(route);
  });

  it('keeps pinned positions and reroutes every edge orthogonally', async () => {
    const items: LayoutItem[] = [leaf('x'), { kind: 'group', id: 'g', padTop: 40, children: [leaf('a'), leaf('b')] }];
    const edges: LayoutEdgeIn[] = [
      { id: 'e0', from: 'x', to: 'a' },
      { id: 'e1', from: 'a', to: 'b' },
      { id: 'e2', from: 'b', to: 'x' },
    ];
    const layout = await layoutGraph(items, edges, 'right', undefined, { a: { x: 400.4, y: 300 }, x: { x: -50, y: -60 } });
    expect(boxOf(layout, 'a')).toMatchObject({ x: 400, y: 300, width: 100, height: 40 });
    expect(boxOf(layout, 'x')).toMatchObject({ x: -50, y: -60 });
    const g = boxOf(layout, 'g');
    for (const id of ['a', 'b']) expect(contains(g, boxOf(layout, id))).toBe(true);
    expect(Math.min(boxOf(layout, 'a').y, boxOf(layout, 'b').y) - g.y).toBe(40);
    for (const id of ['x', 'g']) expect(contains(layout, boxOf(layout, id))).toBe(true);
    expectRoutedEdges(layout, edges);
    expect(layout.route?.leaves.a).toEqual(boxOf(layout, 'a'));
  });

  it('ignores an empty positions object', async () => {
    const plain = await layoutGraph(ids.map((id) => leaf(id)), edges, 'right');
    const pinnedNone = await layoutGraph(ids.map((id) => leaf(id)), edges, 'right', undefined, {});
    expect([...pinnedNone.boxes]).toEqual([...plain.boxes]);
  });
});

describe('routeContext', () => {
  it('adds one title band per group, nested groups included', () => {
    const items: LayoutItem[] = [{ kind: 'group', id: 'g', padTop: 40, children: [leaf('a'), { kind: 'group', id: 'h', padTop: 30, children: [leaf('b')] }] }];
    const boxes = new Map<string, Box>([
      ['g', { x: 0, y: 0, width: 300, height: 200 }],
      ['h', { x: 150, y: 50, width: 130, height: 120 }],
      ['a', { x: 16, y: 40, width: 100, height: 40 }],
      ['b', { x: 166, y: 80, width: 100, height: 40 }],
    ]);
    const ctx = routeContext(items, boxes, [], [], new Set(['a']));
    expect(ctx.obstacles).toEqual([
      { box: { x: 150, y: 50, width: 130, height: 22 }, members: ['b'] },
      { box: { x: 0, y: 0, width: 300, height: 32 }, members: ['a', 'b'] },
    ]);
    expect(Object.keys(ctx.leaves)).toEqual(['a', 'b']);
    expect(ctx.centered).toEqual(['a']);
  });

  it('adds a bottom band when a group reserves bottom padding', () => {
    const items: LayoutItem[] = [{ kind: 'group', id: 'g', padTop: 40, padBottom: 24, children: [leaf('a')] }];
    const boxes = new Map<string, Box>([
      ['g', { x: 0, y: 0, width: 200, height: 140 }],
      ['a', { x: 16, y: 40, width: 100, height: 60 }],
    ]);
    const ctx = routeContext(items, boxes, []);
    expect(ctx.obstacles).toEqual([
      { box: { x: 0, y: 0, width: 200, height: 32 }, members: ['a'] },
      { box: { x: 0, y: 100, width: 200, height: 32 }, members: ['a'] },
    ]);
  });
});

describe('positions for every node', () => {
  const items: LayoutItem[] = [
    leaf('a', 120.4, 40),
    { kind: 'group', id: 'g', padTop: 30, children: [leaf('b'), leaf('c', 80, 50.6)] },
    { kind: 'group', id: 'empty', padTop: 30, children: [leaf('empty__empty')] },
  ];
  const edges = chain(['a', 'b', 'c']);
  const positions = { a: { x: 0, y: 0 }, b: { x: 300, y: 10 }, c: { x: 300, y: 200 }, empty: { x: 600, y: 0 } };

  it('lays out exactly as pinning an ELK layout does, without running ELK', async () => {
    const fromElk = pinned(items, await layoutGraph(items, edges, 'right'), edges, positions);
    const fast = await layoutGraph(items, edges, 'right', undefined, positions);
    expect(fast.boxes).toEqual(fromElk.boxes);
    expect(fast.edges).toEqual(fromElk.edges);
    expect(unplaced(items).boxes.get('c')).toEqual({ x: 0, y: 0, width: 80, height: 51 });
  });

  it('counts a position as complete only when every leaf has one (an empty zone by its own id)', () => {
    expect(allPinned(items, positions)).toBe(true);
    expect(allPinned(items, { a: { x: 0, y: 0 } })).toBe(false);
    expect(allPinned(items, undefined)).toBe(false);
  });
});

describe('very large graphs', () => {
  it('use the fast ELK placement above FAST_LAYOUT_ABOVE nodes and say so in Spanish', async () => {
    const ids = Array.from({ length: FAST_LAYOUT_ABOVE + 1 }, (_, i) => `n${i}`);
    const big = await layoutGraph(ids.map((id) => leaf(id)), chain(ids.slice(0, 50)), 'right');
    expect(big.warnings).toEqual([expect.stringContaining(`Diagrama grande (${ids.length} nodos)`)]);
    expect((await layoutGraph([leaf('a'), leaf('b')], chain(['a', 'b']), 'right')).warnings).toBeUndefined();
  }, 30_000);

  it('keep the default placement up to LINEAR_LAYOUT_ABOVE nodes, so normal diagrams do not move', () => {
    expect(bigGraphOptions(LINEAR_LAYOUT_ABOVE)).toBeUndefined();
    expect(bigGraphOptions(LINEAR_LAYOUT_ABOVE + 1)).toEqual({ 'elk.layered.nodePlacement.strategy': 'LINEAR_SEGMENTS', 'elk.layered.considerModelOrder.strategy': 'NONE' });
    expect(bigGraphOptions(FAST_LAYOUT_ABOVE)).toMatchObject({ 'elk.layered.nodePlacement.strategy': 'LINEAR_SEGMENTS' });
    expect(bigGraphOptions(FAST_LAYOUT_ABOVE + 1)).toMatchObject({ 'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF', 'elk.layered.considerModelOrder.strategy': 'NONE' });
  });

  it('lay out a 1000-node tree on first open in seconds, without the fast-layout warning', async () => {
    const ids = Array.from({ length: 1000 }, (_, i) => `tree${i}`);
    const edges: LayoutEdgeIn[] = ids.slice(1).map((to, i) => ({ id: `t${i}`, from: ids[Math.floor(i / 2)] ?? '', to }));
    const runs = elkRunCount();
    const start = performance.now();
    const layout = await layoutGraph(ids.map((id) => leaf(id, 140, 46)), edges, 'down');
    expect(performance.now() - start).toBeLessThan(10_000);
    expect(elkRunCount()).toBe(runs + 1);
    expect(layout.warnings).toBeUndefined();
    expectNoOverlap(layout, ids);
  }, 60_000);

  it('lay out 400 nodes in four connected groups in seconds, without the fast-layout warning', async () => {
    const ids = Array.from({ length: 400 }, (_, i) => `g${i}`);
    const groups: LayoutItem[] = [0, 1, 2, 3].map((g) => ({ kind: 'group', id: `lane${g}`, padTop: 24, children: ids.filter((_, i) => i % 4 === g).map((id) => leaf(id)) }));
    const edges: LayoutEdgeIn[] = ids.flatMap((from, i) => [1, 3].filter((d) => i + d < ids.length).map((d) => ({ id: `x${i}-${d}`, from, to: ids[i + d] ?? '' })));
    const start = performance.now();
    const layout = await layoutGraph(groups, edges, 'down');
    expect(performance.now() - start).toBeLessThan(12_000);
    expect(layout.warnings).toBeUndefined();
    expectNoOverlap(layout, ids);
  }, 60_000);
});
