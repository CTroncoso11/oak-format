import { describe, expect, it } from 'vitest';
import { ClassSpecSchema } from '../specs/class.js';
import type { Box, Point } from './geometry.js';
import { renderClass } from './class.js';
import { edgeInputs, prepareEdges } from './edges.js';
import { layoutGraph, type LayoutItem } from './graph.js';
import { clean, pointAlong } from './route-manual.js';
import { hasManualPath, routeEdges, type LayoutEdgeIn } from './route.js';
import { edgeOf, first, isOrthogonal, last, onBorder, routeMeta } from './test-helpers.js';

const A: Box = { x: 0, y: 0, width: 100, height: 40 };
const B: Box = { x: 300, y: 200, width: 100, height: 40 };
const boxes = (): Map<string, Box> => new Map(Object.entries({ a: A, b: B }));

const route = (edge: Partial<LayoutEdgeIn>): Point[] => edgeOf(routeEdges([{ id: 'e0', from: 'a', to: 'b', ...edge }], boxes(), []), 'e0').points;
const finite = (points: Point[]): boolean => points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
const near = (p: Point, q: Point, tol: number): boolean => Math.hypot(p.x - q.x, p.y - q.y) <= tol;

describe('manual edge routing', () => {
  it('ortho via passes through every via point', () => {
    const via = [{ x: 200, y: 20 }, { x: 200, y: 220 }];
    const points = route({ via });
    for (const v of via) expect(points).toContainEqual(v);
    expect(isOrthogonal(points)).toBe(true);
    expect(onBorder(first(points), A)).toBe(true);
    expect(onBorder(last(points), B)).toBe(true);
  });

  it('ortho via keeps a point the next link would double back over', () => {
    const map = new Map(Object.entries({ a: { x: 0, y: 0, width: 100, height: 50 }, b: { x: 300, y: 20, width: 100, height: 50 } }));
    const via = { x: 200, y: 150 };
    const { points } = edgeOf(routeEdges([{ id: 'e0', from: 'a', to: 'b', via: [via] }], map, []), 'e0');
    expect(points).toContainEqual(via);
    expect(isOrthogonal(points)).toBe(true);
    const doubled = points.slice(2).some((c, i) => {
      const a = points[i] as Point;
      const b = points[i + 1] as Point;
      return (a.x === b.x && b.x === c.x) || (a.y === b.y && b.y === c.y);
    });
    expect(doubled).toBe(false);
  });

  it('exit/enter override the sides', () => {
    const points = route({ exit: 'bottom', enter: 'top' });
    expect(first(points)).toEqual({ x: 50, y: 40 });
    expect(last(points)).toEqual({ x: 350, y: 200 });
    expect(isOrthogonal(points)).toBe(true);
  });

  it('exit facing away still connects', () => {
    const points = route({ exit: 'left' });
    expect(first(points).x).toBe(0);
    expect((points[1] as Point).x).toBeLessThan(0);
    expect(onBorder(last(points), B)).toBe(true);
    expect(isOrthogonal(points)).toBe(true);
  });

  it('straight via is a polyline', () => {
    const points = route({ route: 'straight', via: [{ x: 200, y: 20 }] });
    expect(points).toEqual([{ x: 100, y: 20 }, { x: 200, y: 20 }, { x: 350, y: 200 }]);
  });

  it('curved via passes through via', () => {
    const points = route({ route: 'curved', via: [{ x: 200, y: 100 }] });
    expect(points.length).toBeGreaterThanOrEqual(20);
    expect(points.some((p) => near(p, { x: 200, y: 100 }, 1))).toBe(true);
    expect(onBorder(first(points), A)).toBe(true);
    expect(onBorder(last(points), B)).toBe(true);
  });

  it('labelAt places the label at that share', () => {
    const size = { width: 40, height: 14 };
    const laid = (labelAt: number): { points: Point[]; label: Box } => {
      const e = edgeOf(routeEdges([{ id: 'e0', from: 'a', to: 'b', label: size, labelAt }], boxes(), []), 'e0');
      expect(e.label).toBeDefined();
      return { points: e.points, label: e.label as Box };
    };
    const mid = laid(0.5);
    const centre = { x: mid.label.x + mid.label.width / 2, y: mid.label.y + mid.label.height / 2 };
    expect(near(centre, pointAlong(mid.points, 0.5), 30)).toBe(true);
    for (const share of [0, 1]) {
      const { label } = laid(share);
      expect([label.x, label.y, label.width, label.height].every(Number.isFinite)).toBe(true);
    }
  });

  it('via inside a node still routes', () => {
    for (const r of ['ortho', 'straight', 'curved'] as const) {
      const points = route({ route: r, via: [{ x: 50, y: 20 }] });
      expect(points.length).toBeGreaterThanOrEqual(2);
      expect(finite(points)).toBe(true);
    }
  });

  it('via on top of an end still routes', () => {
    const points = route({ via: [{ x: 100, y: 20 }] });
    expect(points.length).toBeGreaterThanOrEqual(2);
    expect(finite(points)).toBe(true);
  });

  it('self-loop ignores via', () => {
    const loop = (edge: Partial<LayoutEdgeIn>): Point[] =>
      edgeOf(routeEdges([{ id: 'e0', from: 'a', to: 'a', ...edge }], boxes(), []), 'e0').points;
    expect(loop({ via: [{ x: 300, y: 300 }] })).toEqual(loop({}));
  });

  it('edges without manual fields route exactly as before', () => {
    const plain: LayoutEdgeIn[] = [
      { id: 'e0', from: 'a', to: 'b', label: { width: 40, height: 14 } },
      { id: 'e1', from: 'b', to: 'a', route: 'curved' },
      { id: 'e2', from: 'a', to: 'b', route: 'straight' },
    ];
    const empty = plain.map((e) => ({ ...e, via: [], exit: undefined, enter: undefined, labelAt: undefined }));
    expect([...routeEdges(empty, boxes(), [])]).toEqual([...routeEdges(plain, boxes(), [])]);
  });
});

describe('manual fields reach the router', () => {
  it('hasManualPath sees any of the four fields', () => {
    const base: LayoutEdgeIn = { id: 'e0', from: 'a', to: 'b' };
    expect(hasManualPath(base)).toBe(false);
    expect(hasManualPath({ ...base, via: [] })).toBe(false);
    expect(hasManualPath({ ...base, via: [{ x: 1, y: 2 }] })).toBe(true);
    expect(hasManualPath({ ...base, exit: 'top' })).toBe(true);
    expect(hasManualPath({ ...base, enter: 'left' })).toBe(true);
    expect(hasManualPath({ ...base, labelAt: 0 })).toBe(true);
  });

  it('edgeInputs copies via, exit, enter and labelAt', () => {
    const [input] = edgeInputs(prepareEdges([{ from: 'a', to: 'b', kind: 'flow', via: [{ x: 1, y: 2 }], exit: 'top', enter: 'left', labelAt: 0.3 }]));
    expect(input).toMatchObject({ via: [{ x: 1, y: 2 }], exit: 'top', enter: 'left', labelAt: 0.3 });
    const [plain] = edgeInputs(prepareEdges([{ from: 'a', to: 'b', kind: 'flow' }]));
    expect(Object.keys(plain ?? {}).sort()).toEqual(['from', 'id', 'label', 'to']);
  });

  it('layoutGraph routes a manual edge through its via points', async () => {
    const items: LayoutItem[] = [
      { kind: 'leaf', id: 'a', width: 100, height: 40 },
      { kind: 'leaf', id: 'b', width: 100, height: 40 },
    ];
    const via = [{ x: 400, y: -100 }];
    const layout = await layoutGraph(items, [{ id: 'e0', from: 'a', to: 'b', via, route: 'straight' }], 'right');
    expect(edgeOf(layout.edges, 'e0').points).toContainEqual(via[0]);
    expect(layout.route?.edges[0]?.via).toEqual(via);
  });

  it('clean merges straight runs and keeps turn-backs only when asked', () => {
    const forward = [{ x: 0, y: 0 }, { x: 5.4, y: 0 }, { x: 5, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 8 }];
    const back = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 8 }];
    expect(clean(forward)).toEqual([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 8 }]);
    expect(clean(forward, { keepTurnBacks: true })).toEqual(clean(forward));
    expect(clean(back)).toEqual([{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 8 }]);
    expect(clean(back, { keepTurnBacks: true })).toEqual(back);
  });

  it('class relations drawn reversed reverse their manual path', async () => {
    const out = await renderClass(
      ClassSpecSchema.parse({
        type: 'class',
        classes: [{ id: 'Base' }, { id: 'Hija' }],
        relations: [{ from: 'Hija', to: 'Base', kind: 'inheritance', via: [{ x: 10, y: 20 }, { x: 30, y: 40 }], exit: 'top', enter: 'bottom', labelAt: 0.25 }],
      }),
    );
    expect(routeMeta(out.svg)?.edges[0]).toMatchObject({
      from: 'Base',
      to: 'Hija',
      via: [{ x: 30, y: 40 }, { x: 10, y: 20 }],
      exit: 'bottom',
      enter: 'top',
      labelAt: 0.75,
    });
  });
});
