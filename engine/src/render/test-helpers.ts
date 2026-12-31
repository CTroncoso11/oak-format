import { readFileSync } from 'node:fs';
import { rotatedCorners, rotatePoint } from '../geometry-rotation.js';
import { center, overlaps, type Box, type Point } from './geometry.js';
import { closestOnSegment } from './route-manual.js';
import type { LaidEdge, RouteContext } from './route.js';
import type { Turn } from './turn.js';

export type BoxClass = 'oak-node' | 'oak-zone' | 'oak-lane';

const NUM = '(-?[\\d.]+)';

export function boxesOf(svg: string, cls: BoxClass): Map<string, Box> {
  const re = new RegExp(`<g class="${cls}" data-id="([^"]+)" data-x="${NUM}" data-y="${NUM}" data-w="${NUM}" data-h="${NUM}"`, 'g');
  const out = new Map<string, Box>();
  for (const m of svg.matchAll(re)) {
    out.set(m[1] ?? '', { x: Number(m[2]), y: Number(m[3]), width: Number(m[4]), height: Number(m[5]) });
  }
  return out;
}

const unescape = (s: string): string => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

export function routeMeta(svg: string): RouteContext | undefined {
  const raw = /<metadata class="oak-route">([^<]*)<\/metadata>/.exec(svg)?.[1];
  return raw === undefined ? undefined : (JSON.parse(unescape(raw)) as RouteContext);
}

export interface SvgFrame {
  width: number;
  height: number;
  viewBox: [number, number, number, number];
}

export function svgFrame(svg: string): SvgFrame {
  const open = /<svg\b[^>]*>/.exec(svg)?.[0] ?? '';
  const attr = (name: string): string => new RegExp(`\\s${name}="([^"]*)"`).exec(open)?.[1] ?? '';
  const [x = NaN, y = NaN, w = NaN, h = NaN] = attr('viewBox').split(' ').map(Number);
  return { width: Number(attr('width')), height: Number(attr('height')), viewBox: [x, y, w, h] };
}

export const isOrthogonal = (points: Point[]): boolean =>
  points.slice(1).every((b, i) => {
    const a = points[i] as Point;
    return a.x === b.x || a.y === b.y;
  });

export function onBorder(p: Point, b: Box, tol = 1): boolean {
  const inX = p.x >= b.x - tol && p.x <= b.x + b.width + tol;
  const inY = p.y >= b.y - tol && p.y <= b.y + b.height + tol;
  const onV = Math.abs(p.x - b.x) <= tol || Math.abs(p.x - (b.x + b.width)) <= tol;
  const onH = Math.abs(p.y - b.y) <= tol || Math.abs(p.y - (b.y + b.height)) <= tol;
  return inX && inY && (onV || onH);
}

/** Distance from a point to the outline of a box, as it is turned. */
export function bodyGap(p: Point, b: Box, turn: Turn | undefined): number {
  const at = turn ? rotatePoint(p, center(b), -turn.angle) : p;
  const corners = rotatedCorners(b, 0);
  const lines = turn?.outline?.map((line) => line.map((q) => ({ x: b.x + q.x * b.width, y: b.y + q.y * b.height }))) ?? [[...corners, corners[0]]];
  return Math.min(...lines.flatMap((line) => line.slice(1).map((q, i) => closestOnSegment(line[i] as Point, q, at).dist)));
}

export { overlaps };

export const contains = (outer: Box, inner: Box, tol = 0): boolean =>
  inner.x >= outer.x - tol &&
  inner.y >= outer.y - tol &&
  inner.x + inner.width <= outer.x + outer.width + tol &&
  inner.y + inner.height <= outer.y + outer.height + tol;

export function segmentCrosses(a: Point, b: Point, box: Box): boolean {
  return Math.max(a.x, b.x) > box.x && Math.min(a.x, b.x) < box.x + box.width && Math.max(a.y, b.y) > box.y && Math.min(a.y, b.y) < box.y + box.height;
}

export const pathCrosses = (points: Point[], box: Box): boolean =>
  points.slice(1).some((b, i) => segmentCrosses(points[i] as Point, b, box));

export function edgeOf(laid: ReadonlyMap<string, LaidEdge>, id: string): LaidEdge {
  const e = laid.get(id);
  if (!e) throw new Error(`edge ${id} not routed`);
  return e;
}

export const first = (points: Point[]): Point => points[0] as Point;
export const last = (points: Point[]): Point => points[points.length - 1] as Point;

export function example(name: string): unknown {
  return JSON.parse(readFileSync(new URL(`../../examples/${name}.json`, import.meta.url), 'utf8')) as unknown;
}

export const count = (svg: string, needle: RegExp): number => svg.match(needle)?.length ?? 0;

export function overlappingPairs(boxes: Map<string, Box>): string[] {
  const list = [...boxes];
  return list.flatMap(([a, ba], i) => list.slice(i + 1).flatMap(([b, bb]) => (overlaps(ba, bb) ? [`${a} × ${b}`] : [])));
}

export interface DrawnEdge {
  index: number;
  start: Point;
  end: Point;
}

export const drawnEdges = (svg: string): DrawnEdge[] =>
  [...svg.matchAll(/<g class="oak-edge" data-index="(\d+)"[^>]*><path class="e-[a-z]+" d="M(-?[\d.]+) (-?[\d.]+)[^"]*L(-?[\d.]+) (-?[\d.]+)"/g)].map((m) => ({
    index: Number(m[1]),
    start: { x: Number(m[2]), y: Number(m[3]) },
    end: { x: Number(m[4]), y: Number(m[5]) },
  }));
