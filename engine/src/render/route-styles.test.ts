import { describe, expect, it } from 'vitest';
import type { Box, Point } from './geometry.js';
import { routeEdges, type LayoutEdgeIn } from './route.js';
import { edgeOf, first, isOrthogonal, last, onBorder, overlaps, pathCrosses } from './test-helpers.js';

const boxes = (entries: Record<string, Box>): Map<string, Box> => new Map(Object.entries(entries));
const LABEL = { width: 44, height: 14 };

const A: Box = { x: 0, y: 0, width: 100, height: 40 };
const B: Box = { x: 300, y: 150, width: 100, height: 40 };

describe('route styles', () => {
  it('draws a straight edge as one segment between the two side ports', () => {
    const { points } = edgeOf(routeEdges([{ id: 'e0', from: 'a', to: 'b', route: 'straight' }], boxes({ a: A, b: B }), []), 'e0');
    expect(points).toHaveLength(2);
    expect(onBorder(first(points), A)).toBe(true);
    expect(onBorder(last(points), B)).toBe(true);
  });

  it('draws a curved edge as a smooth sampled polyline leaving and entering along the side normals', () => {
    const { points } = edgeOf(routeEdges([{ id: 'e0', from: 'a', to: 'b', route: 'curved' }], boxes({ a: A, b: B }), []), 'e0');
    expect(points.length).toBeGreaterThan(10);
    expect(isOrthogonal(points)).toBe(false);
    expect(first(points)).toEqual({ x: A.x + A.width, y: A.y + A.height / 2 });
    expect(last(points)).toEqual({ x: B.x, y: B.y + B.height / 2 });
    const second = points[1] as Point;
    expect(second.x).toBeGreaterThan(first(points).x);
    expect(Math.abs(second.y - first(points).y)).toBeLessThan(2);
  });

  it('keeps ortho as the default and for an explicit route: ortho', () => {
    const map = boxes({ a: A, b: B });
    const plain = edgeOf(routeEdges([{ id: 'e0', from: 'a', to: 'b' }], map, []), 'e0');
    const ortho = edgeOf(routeEdges([{ id: 'e0', from: 'a', to: 'b', route: 'ortho' }], map, []), 'e0');
    expect(ortho).toEqual(plain);
    expect(isOrthogonal(plain.points)).toBe(true);
  });

  it('labels a curved edge near the middle of the curve', () => {
    const laid = routeEdges([{ id: 'e0', from: 'a', to: 'b', route: 'curved', label: LABEL }], boxes({ a: A, b: B }), []);
    const label = edgeOf(laid, 'e0').label as Box;
    const mid = { x: (A.x + A.width + B.x) / 2, y: (A.y + A.height / 2 + B.y + B.height / 2) / 2 };
    expect(Math.hypot(label.x + label.width / 2 - mid.x, label.y + label.height / 2 - mid.y)).toBeLessThan(60);
  });
});

describe('branches of a decision', () => {
  const DEC: Box = { x: 200, y: 0, width: 90, height: 46 };
  const targets = {
    yes: { x: 40, y: 140, width: 110, height: 40 },
    maybe: { x: 190, y: 160, width: 110, height: 40 },
    no: { x: 340, y: 140, width: 110, height: 40 },
  } satisfies Record<string, Box>;
  const branches: LayoutEdgeIn[] = Object.keys(targets).map((to, i) => ({ id: `e${i}`, from: 'dec', to, label: LABEL }));
  const centered = new Set(['dec']);

  it('places the labels of three branches apart from each other and from every node', () => {
    const map = boxes({ dec: DEC, ...targets });
    const laid = routeEdges(branches, map, [], centered);
    const labels = branches.map((e) => edgeOf(laid, e.id).label as Box);
    expect(labels.every(Boolean)).toBe(true);
    labels.forEach((l, i) => {
      for (const other of labels.slice(i + 1)) expect(overlaps(l, other)).toBe(false);
      for (const node of map.values()) expect(overlaps(l, node)).toBe(false);
    });
  });

  it('leaves a centered node by different sides once its side toward the targets is taken', () => {
    const laid = routeEdges(branches, boxes({ dec: DEC, ...targets }), [], centered);
    const starts = branches.map((e) => JSON.stringify(first(edgeOf(laid, e.id).points)));
    expect(new Set(starts).size).toBe(3);
  });

  it('routes around a node dropped right under the decision instead of through it', () => {
    const intruder: Box = { x: 210, y: 60, width: 110, height: 40 };
    const map = boxes({ dec: DEC, ...targets, intruder });
    const laid = routeEdges(branches, map, [], centered);
    for (const e of branches) expect(pathCrosses(edgeOf(laid, e.id).points, intruder), e.to).toBe(false);
    const labels = branches.map((e) => edgeOf(laid, e.id).label as Box);
    for (const l of labels) expect(overlaps(l, intruder)).toBe(false);
  });

  it('keeps a label off the lines of the other edges when there is room', () => {
    const laid = routeEdges(branches, boxes({ dec: DEC, ...targets }), [], centered);
    for (const e of branches) {
      const label = edgeOf(laid, e.id).label as Box;
      for (const other of branches.filter((o) => o.id !== e.id)) expect(pathCrosses(edgeOf(laid, other.id).points, label)).toBe(false);
    }
  });
});
