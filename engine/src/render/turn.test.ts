import { describe, expect, it } from 'vitest';
import type { Box, Point } from './geometry.js';
import { outlineLines } from './geometry/outline.js';
import { ellipseD, rectD } from './geometry/paths.js';
import { routeContext, routeEdges, routeFromContext, type LayoutEdgeIn, type Side } from './route.js';
import { bodyGap, edgeOf, first, isOrthogonal, last, overlaps } from './test-helpers.js';
import { bodyHit, footprint, landing, touchesBody, type Turn, type Turns } from './turn.js';
import { turnOf } from './turned.js';

const A: Box = { x: 0, y: 0, width: 160, height: 40 };
const B: Box = { x: 420, y: 130, width: 120, height: 60 };
const ANGLES = [15, 45, 90, 200, 317.5];
const SIDES: Side[] = ['left', 'right', 'top', 'bottom'];
const boxes = new Map([['a', A], ['b', B]]);
/** Points of a hand-made straight route are in whole units. */
const TOUCH = 0.75;

const lay = (edge: Partial<LayoutEdgeIn>, turns: Turns, centered = new Set<string>()): Point[] =>
  edgeOf(routeEdges([{ id: 'e0', from: 'a', to: 'b', ...edge }], boxes, [], centered, turns), 'e0').points;

describe('outlineLines', () => {
  it('walks lines, returning to the start only when the path does', () => {
    expect(outlineLines('M0 0H10V5L0 5Z')).toEqual([[{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }, { x: 0, y: 5 }, { x: 0, y: 0 }]]);
    expect(outlineLines('M0 0H10 M3 4L5 -6')).toEqual([[{ x: 0, y: 0 }, { x: 10, y: 0 }], [{ x: 3, y: 4 }, { x: 5, y: -6 }]]);
  });

  it('keeps the points of an ellipse on the ellipse, all the way around', () => {
    const [ring = []] = outlineLines(ellipseD(50, 30, 50, 30));
    for (const p of ring) expect(((p.x - 50) / 50) ** 2 + ((p.y - 30) / 30) ** 2).toBeCloseTo(1, 6);
    expect(Math.min(...ring.map((p) => p.y))).toBeCloseTo(0, 6);
    expect(Math.max(...ring.map((p) => p.y))).toBeCloseTo(60, 6);
  });

  it('rounds the corners of a rectangle outwards', () => {
    const [ring = []] = outlineLines(rectD(0, 0, 100, 40, 10));
    expect(ring.some((p) => Math.abs(p.x - 97.1) < 0.3 && Math.abs(p.y - 2.9) < 0.3)).toBe(true);
  });

  it('ends each curve at its last point', () => {
    expect(last(outlineLines('M0 0Q10 0 10 10')[0] ?? [])).toEqual({ x: 10, y: 10 });
    expect(last(outlineLines('M0 0C5 0 10 5 10 10')[0] ?? [])).toEqual({ x: 10, y: 10 });
  });
});

describe('a turned body', () => {
  it('takes the upright box around it, in whole units', () => {
    expect(footprint(A, undefined)).toBe(A);
    expect(footprint(A, { angle: 90 })).toEqual({ x: 60, y: -60, width: 40, height: 160 });
    const f = footprint(A, { angle: 45 });
    expect(Object.values(f).every(Number.isInteger)).toBe(true);
    expect(f.width).toBeGreaterThanOrEqual(200 * Math.SQRT1_2);
  });

  it('keeps the outline of a diamond and none for a box', () => {
    const diamond = turnOf({ rotate: 45 }, { width: 100, height: 60 }, { geom: 'diamond' });
    expect(diamond?.outline?.[0]).toEqual([{ x: 0.5, y: 0 }, { x: 1, y: 0.5 }, { x: 0.5, y: 1 }, { x: 0, y: 0.5 }, { x: 0.5, y: 0 }]);
    expect(turnOf({ rotate: 45 }, { width: 100, height: 60 }, { geom: 'rounded' })).toEqual({ angle: 45 });
    expect(turnOf({ rotate: 360 }, { width: 100, height: 60 }, { geom: 'diamond' })).toBeUndefined();
  });

  it('keeps the outline of very round corners, turned or not', () => {
    const size = { width: 160, height: 40 };
    const round = turnOf({}, size, { corner: 20 });
    expect(round?.angle).toBe(0);
    expect(round?.outline?.[0]?.some((p) => p.x > 0 && p.x < 0.05 && p.y > 0 && p.y < 0.5)).toBe(true);
    expect(turnOf({}, size, { corner: 4 })).toBeUndefined();
    expect(turnOf({ rotate: 45 }, size, { corner: 4 })).toEqual({ angle: 45 });
    expect(turnOf({ rotate: 45 }, size, { geom: 'rect', params: { radius: 20 }, corner: 20 })?.outline).toEqual(round?.outline);
  });

  it('is hit on its near side', () => {
    const turn = turnOf({ rotate: 90 }, A, { geom: 'diamond' }) as Turn;
    expect(bodyHit({ x: 0, y: 20 }, { x: 1, y: 0 }, A, turn)?.x).toBeCloseTo(60, 1);
    expect(bodyHit({ x: 0, y: 300 }, { x: 1, y: 0 }, A, turn)).toBeUndefined();
  });

  it('is reached through its centre by a line that passes beside a narrow outline', () => {
    const turn = turnOf({ rotate: 45 }, { width: 100, height: 100 }, { geom: 'diamond' }) as Turn;
    const box = { x: 0, y: 0, width: 100, height: 100 };
    const hit = landing({ x: -20, y: -15 }, { x: 1, y: 0 }, box, turn);
    expect(bodyGap(hit, box, turn)).toBeLessThan(TOUCH);
  });

  it('is told apart from an area beside its slanted side', () => {
    const turn = { angle: 45 };
    expect(touchesBody({ x: 70, y: 10, width: 20, height: 20 }, A, turn)).toBe(true);
    expect(touchesBody({ x: 110, y: -30, width: 20, height: 20 }, A, turn)).toBe(false);
    expect(overlaps({ x: 110, y: -30, width: 20, height: 20 }, footprint(A, turn))).toBe(true);
  });
});

describe('lines to turned boxes', () => {
  const styles: Partial<LayoutEdgeIn>[] = [
    {},
    { route: 'curved' },
    { route: 'straight' },
    { via: [{ x: 280, y: 220 }] },
    { via: [{ x: 280, y: 220 }], route: 'curved' },
    { via: [{ x: 280, y: 220 }], route: 'straight' },
    ...SIDES.flatMap((exit) => SIDES.map((enter): Partial<LayoutEdgeIn> => ({ exit, enter }))),
    { exit: 'top', enter: 'bottom', route: 'straight' },
    { exit: 'bottom', enter: 'top', route: 'curved' },
  ];

  it.each(ANGLES)('touch both bodies turned %d°, whatever the route', (angle) => {
    const turns: Turns = { a: { angle }, b: { angle: 360 - angle } };
    for (const style of styles) {
      const points = lay(style, turns);
      expect(bodyGap(first(points), A, turns.a), JSON.stringify(style)).toBeLessThan(TOUCH);
      expect(bodyGap(last(points), B, turns.b), JSON.stringify(style)).toBeLessThan(TOUCH);
      if (style.route === undefined) expect(isOrthogonal(points)).toBe(true);
    }
  });

  it.each(ANGLES)('touch a diamond and an ellipse turned %d°', (angle) => {
    const turns: Turns = {
      a: turnOf({ rotate: angle }, A, { geom: 'diamond' }) as Turn,
      b: turnOf({ rotate: angle }, B, { geom: 'ellipse' }) as Turn,
    };
    for (const style of styles) {
      const points = lay(style, turns, new Set(['a', 'b']));
      expect(bodyGap(first(points), A, turns.a), JSON.stringify(style)).toBeLessThan(TOUCH);
      expect(bodyGap(last(points), B, turns.b), JSON.stringify(style)).toBeLessThan(TOUCH);
    }
  });

  it.each([0, ...ANGLES])('touch very round corners turned %d°', (angle) => {
    const turns: Turns = { a: turnOf({ rotate: angle }, A, { corner: 20 }) as Turn, b: turnOf({ rotate: angle }, B, { corner: 30 }) as Turn };
    for (const style of styles) {
      const points = lay(style, turns);
      expect(bodyGap(first(points), A, turns.a), JSON.stringify(style)).toBeLessThan(TOUCH);
      expect(bodyGap(last(points), B, turns.b), JSON.stringify(style)).toBeLessThan(TOUCH);
    }
  });

  it('keep a straight route straight', () => {
    expect(lay({ route: 'straight' }, { a: { angle: 45 }, b: { angle: 15 } })).toHaveLength(2);
  });

  it('keep parallel straight lines apart', () => {
    const edges: LayoutEdgeIn[] = [0, 1].map((i) => ({ id: `e${i}`, from: 'a', to: 'b', route: 'straight' }));
    const laid = routeEdges(edges, boxes, [], new Set(), { a: { angle: 45 }, b: { angle: 15 } });
    expect(first(edgeOf(laid, 'e0').points)).not.toEqual(first(edgeOf(laid, 'e1').points));
  });

  it.each(ANGLES)('close a self loop on a body turned %d° without crossing themselves', (angle) => {
    const turn = { angle };
    const points = lay({ to: 'a' }, { a: turn });
    expect(bodyGap(first(points), A, turn)).toBeLessThan(TOUCH);
    expect(bodyGap(last(points), A, turn)).toBeLessThan(TOUCH);
    expect(first(points).x).toBeGreaterThanOrEqual(last(points).x);
    expect(last(points).y).toBeLessThanOrEqual(first(points).y);
  });

  it('put the label off the room of the turned boxes', () => {
    const turns: Turns = { a: { angle: 45 }, b: { angle: 45 } };
    const { label } = edgeOf(routeEdges([{ id: 'e0', from: 'a', to: 'b', label: { width: 40, height: 14 } }], boxes, [], new Set(), turns), 'e0');
    expect(label).toBeDefined();
    for (const [id, b] of boxes) if (label) expect(overlaps(label, footprint(b, turns[id]))).toBe(false);
  });

  it('go around the room of a turned box between their ends', () => {
    const blocker = { x: 230, y: 65, width: 160, height: 20 };
    const all = new Map([...boxes, ['x', blocker] as const]);
    const { points } = edgeOf(routeEdges([{ id: 'e0', from: 'a', to: 'b' }], all, [], new Set(), { x: { angle: 90 } }), 'e0');
    const room = footprint(blocker, { angle: 90 });
    for (const [i, p] of points.slice(1).entries()) {
      const q = points[i] as Point;
      expect(overlaps({ x: Math.min(p.x, q.x), y: Math.min(p.y, q.y), width: Math.abs(p.x - q.x) || 0.1, height: Math.abs(p.y - q.y) || 0.1 }, room)).toBe(false);
    }
  });

  it('come out the same from the serialised context, which has turns only when there are', () => {
    const edges: LayoutEdgeIn[] = [{ id: 'e0', from: 'a', to: 'b', route: 'curved' }, { id: 'e1', from: 'b', to: 'b' }];
    const turns: Turns = { b: turnOf({ rotate: 30 }, B, { geom: 'ellipse' }) as Turn, gone: { angle: 3 } };
    const ctx = routeContext(edges, boxes, [], new Set(['b']), turns);
    expect(Object.keys(ctx.turns ?? {})).toEqual(['b']);
    expect(ctx.leaves).toEqual({ a: A, b: B });
    expect([...routeFromContext(JSON.parse(JSON.stringify(ctx)) as typeof ctx)]).toEqual([...routeEdges(edges, boxes, [], new Set(['b']), turns)]);
    expect('turns' in routeContext(edges, boxes, [], new Set(), {})).toBe(false);
  });
});
