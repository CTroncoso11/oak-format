import { describe, expect, it } from 'vitest';
import type { Box } from './geometry.js';
import { routeContext, routeEdges, routeFromContext, type LayoutEdgeIn, type Obstacle } from './route.js';
import { edgeOf, first, isOrthogonal, last, onBorder, overlaps, pathCrosses } from './test-helpers.js';

const boxes = (entries: Record<string, Box>): Map<string, Box> => new Map(Object.entries(entries));

const A: Box = { x: 0, y: 0, width: 100, height: 40 };
const B: Box = { x: 300, y: 0, width: 100, height: 40 };
const C: Box = { x: 0, y: 200, width: 100, height: 40 };

describe('routeEdges', () => {
  it('connects side-by-side boxes with a straight horizontal line between facing borders', () => {
    const laid = routeEdges([{ id: 'e0', from: 'a', to: 'b' }], boxes({ a: A, b: B }), []);
    const { points } = edgeOf(laid, 'e0');
    expect(points).toEqual([{ x: 100, y: 20 }, { x: 300, y: 20 }]);
  });

  it('produces orthogonal polylines that start and end on the box borders', () => {
    const map = boxes({ a: A, b: { x: 300, y: 150, width: 100, height: 40 }, c: C, d: { x: 500, y: -120, width: 80, height: 60 } });
    const edges: LayoutEdgeIn[] = [
      { id: 'e0', from: 'a', to: 'b' },
      { id: 'e1', from: 'a', to: 'c' },
      { id: 'e2', from: 'c', to: 'd' },
      { id: 'e3', from: 'd', to: 'a' },
    ];
    const laid = routeEdges(edges, map, []);
    for (const e of edges) {
      const { points } = edgeOf(laid, e.id);
      expect(points.length).toBeGreaterThanOrEqual(2);
      expect(isOrthogonal(points)).toBe(true);
      expect(onBorder(first(points), map.get(e.from) as Box)).toBe(true);
      expect(onBorder(last(points), map.get(e.to) as Box)).toBe(true);
    }
  });

  it('detours around a node that sits between the endpoints', () => {
    const blocker: Box = { x: 160, y: -20, width: 80, height: 80 };
    const laid = routeEdges([{ id: 'e0', from: 'a', to: 'b' }], boxes({ a: A, b: B, x: blocker }), []);
    const { points } = edgeOf(laid, 'e0');
    expect(isOrthogonal(points)).toBe(true);
    expect(points.length).toBeGreaterThan(2);
    expect(pathCrosses(points, blocker)).toBe(false);
  });

  it('avoids extra obstacles that do not contain either endpoint', () => {
    const band: Obstacle = { box: { x: 150, y: -30, width: 100, height: 100 }, members: new Set(['other']) };
    const laid = routeEdges([{ id: 'e0', from: 'a', to: 'b' }], boxes({ a: A, b: B }), [band]);
    const { points } = edgeOf(laid, 'e0');
    expect(pathCrosses(points, band.box)).toBe(false);
  });

  it('ignores extra obstacles that contain one of the endpoints', () => {
    const zone: Obstacle = { box: { x: -20, y: -40, width: 440, height: 120 }, members: new Set(['a']) };
    const laid = routeEdges([{ id: 'e0', from: 'a', to: 'b' }], boxes({ a: A, b: B }), [zone]);
    expect(edgeOf(laid, 'e0').points).toEqual([{ x: 100, y: 20 }, { x: 300, y: 20 }]);
  });

  const parallel = (n: number): { edges: LayoutEdgeIn[]; laid: ReturnType<typeof routeEdges> } => {
    const edges: LayoutEdgeIn[] = Array.from({ length: n }, (_, i) => ({ id: `e${i}`, from: 'a', to: 'b', label: { width: 60, height: 14 } }));
    return { edges, laid: routeEdges(edges, boxes({ a: A, b: B }), []) };
  };

  const labelsClash = (edges: LayoutEdgeIn[], laid: ReturnType<typeof routeEdges>): boolean => {
    const labels = edges.flatMap((e) => edgeOf(laid, e.id).label ?? []);
    expect(labels).toHaveLength(edges.length);
    return labels.some((l, i) => [A, B, ...labels.slice(i + 1)].some((o) => overlaps(l, o)));
  };

  it('spreads parallel edges over the side and places their labels apart', () => {
    const { edges, laid } = parallel(2);
    const starts = edges.map((e) => first(edgeOf(laid, e.id).points).y);
    expect(new Set(starts).size).toBe(2);
    for (const e of edges) expect(edgeOf(laid, e.id).label).toMatchObject({ width: 60, height: 14 });
    expect(labelsClash(edges, laid)).toBe(false);
  });

  it('places three labels of parallel edges without overlap', () => {
    const { edges, laid } = parallel(3);
    expect(labelsClash(edges, laid)).toBe(false);
  });

  it('leaves edges without a label size unlabelled', () => {
    const laid = routeEdges([{ id: 'e0', from: 'a', to: 'b' }], boxes({ a: A, b: B }), []);
    expect(edgeOf(laid, 'e0').label).toBeUndefined();
  });

  it('ends edges at the centre of a side of a centered node', () => {
    const dec: Box = { x: 300, y: 100, width: 60, height: 40 };
    const map = boxes({ a: { x: 0, y: 90, width: 100, height: 40 }, d: dec, t1: { x: 500, y: 0, width: 100, height: 40 }, t2: { x: 500, y: 200, width: 100, height: 40 } });
    const edges: LayoutEdgeIn[] = [
      { id: 'in', from: 'a', to: 'd' },
      { id: 'o1', from: 'd', to: 't1' },
      { id: 'o2', from: 'd', to: 't2' },
    ];
    const laid = routeEdges(edges, map, [], new Set(['d']));
    const mids = [
      { x: dec.x, y: dec.y + dec.height / 2 },
      { x: dec.x + dec.width, y: dec.y + dec.height / 2 },
      { x: dec.x + dec.width / 2, y: dec.y },
      { x: dec.x + dec.width / 2, y: dec.y + dec.height },
    ];
    expect(last(edgeOf(laid, 'in').points)).toEqual(mids[0]);
    const outs = ['o1', 'o2'].map((id) => first(edgeOf(laid, id).points));
    for (const p of outs) expect(mids).toContainEqual(p);
    expect(outs[0]).not.toEqual(outs[1]);
  });

  it('draws a self-loop from the right side back to the top', () => {
    const laid = routeEdges([{ id: 'e0', from: 'a', to: 'a' }], boxes({ a: A }), []);
    const { points } = edgeOf(laid, 'e0');
    expect(isOrthogonal(points)).toBe(true);
    expect(first(points)).toEqual({ x: A.x + A.width, y: A.y + A.height / 2 });
    expect(last(points).y).toBe(A.y);
    expect(Math.max(...points.map((p) => p.x))).toBeGreaterThan(A.x + A.width);
    expect(Math.min(...points.map((p) => p.y))).toBeLessThan(A.y);
  });

  it('gives a self-loop the legs that its heads need, and the usual ones when they need less', () => {
    const legs = (loop?: number): [number, number] => {
      const { points } = edgeOf(routeEdges([{ id: 'e0', from: 'a', to: 'a', ...(loop === undefined ? {} : { loop }) }], boxes({ a: A }), []), 'e0');
      return [Math.max(...points.map((p) => p.x)) - A.x - A.width, A.y - Math.min(...points.map((p) => p.y))];
    };
    expect(legs()).toEqual([28, 22]);
    expect(legs(12)).toEqual([28, 22]);
    expect(legs(75)).toEqual([75, 75]);
  });

  it('skips edges whose endpoints have no box', () => {
    const laid = routeEdges([{ id: 'e0', from: 'a', to: 'zz' }], boxes({ a: A }), []);
    expect(laid.has('e0')).toBe(false);
  });

  it('is deterministic', () => {
    const map = boxes({ a: A, b: B, c: C });
    const edges: LayoutEdgeIn[] = [
      { id: 'e0', from: 'a', to: 'b', label: { width: 30, height: 12 } },
      { id: 'e1', from: 'c', to: 'b' },
    ];
    expect([...routeEdges(edges, map, [])]).toEqual([...routeEdges(edges, map, [])]);
  });
});

describe('routeContext / routeFromContext', () => {
  const edges: LayoutEdgeIn[] = [
    { id: 'e0', from: 'a', to: 'b', label: { width: 40, height: 12 } },
    { id: 'e1', from: 'a', to: 'c' },
    { id: 'e2', from: 'c', to: 'b' },
  ];
  const map = boxes({ a: A, b: B, c: C });
  const extra: Obstacle[] = [{ box: { x: 150, y: 100, width: 60, height: 200 }, members: new Set(['z']) }];
  const centered = new Set(['c']);

  it('stores sets and maps as plain arrays and records', () => {
    const ctx = routeContext(edges, map, extra, centered);
    expect(ctx.leaves).toEqual({ a: A, b: B, c: C });
    expect(ctx.obstacles).toEqual([{ box: extra[0]?.box, members: ['z'] }]);
    expect(ctx.centered).toEqual(['c']);
    expect(ctx.edges).toBe(edges);
  });

  it('routes identically after a JSON round trip', () => {
    const direct = routeEdges(edges, map, extra, centered);
    const ctx = JSON.parse(JSON.stringify(routeContext(edges, map, extra, centered))) as ReturnType<typeof routeContext>;
    expect([...routeFromContext(ctx)]).toEqual([...direct]);
  });

  it('reroutes live when a leaf moves in the context', () => {
    const ctx = routeContext(edges, map, [], new Set());
    const moved = { ...ctx, leaves: { ...ctx.leaves, b: { ...B, y: 300 } } };
    const { points } = edgeOf(routeFromContext(moved), 'e0');
    expect(isOrthogonal(points)).toBe(true);
    expect(onBorder(last(points), { ...B, y: 300 })).toBe(true);
  });
});
