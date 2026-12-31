import { tenths } from '../round.js';
/** A way to measure along a drawing. */
export type Axis = 'x' | 'y';

/** An end of a line. */
export type LineEnd = 'start' | 'end';

export { center } from '../geometry-rotation.js';

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Box extends Size {
  x: number;
  y: number;
}

/** Smallest box that holds the points. */
export function boxAround(points: readonly Point[]): Box {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

const EPSILON = 1e-6;

/** The smallest box of whole units that holds this one. */
export function wholeBox(b: Box): Box {
  const x = Math.floor(b.x + EPSILON);
  const y = Math.floor(b.y + EPSILON);
  return { x, y, width: Math.ceil(b.x + b.width - EPSILON) - x, height: Math.ceil(b.y + b.height - EPSILON) - y };
}

/** The box with `by` more on each side. */
export const grown = (b: Box, by: number): Box => (by === 0 ? b : { x: b.x - by, y: b.y - by, width: b.width + 2 * by, height: b.height + 2 * by });

export const overlaps = (a: Box, b: Box): boolean => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

export const r = tenths;

/** Radius of the rounded corners of a line. */
export const CORNER = 6;

const spot = (x: number, y: number): string => `${r(x)} ${r(y)}`;

/** The point at this share of the way from `a` to `b`. */
const between = (a: Point, b: Point, share: number): string => spot(a.x + (b.x - a.x) * share, a.y + (b.y - a.y) * share);

/** A run between equal points counts as 1, so a share of it is always a number. */
const runLength = (a: Point, b: Point): number => Math.hypot(b.x - a.x, b.y - a.y) || 1;

/** The `d` of a path through the points, with rounded corners: each one takes at most half of the runs that meet in it. */
export function roundedPathData(points: Point[], radius = CORNER): string {
  let before = points[0] as Point;
  let path = `M${spot(before.x, before.y)}`;
  let runIn = 0;
  for (let i = 1; i < points.length; i++) {
    const corner = points[i] as Point;
    const after = points[i + 1];
    if (!after || radius <= 0) path += `L${spot(corner.x, corner.y)}`;
    else {
      runIn ||= runLength(before, corner);
      const runOut = runLength(corner, after);
      const cut = Math.min(radius, runIn / 2, runOut / 2);
      path += `L${between(corner, before, cut / runIn)}Q${spot(corner.x, corner.y)} ${between(corner, after, cut / runOut)}`;
      runIn = runOut;
    }
    before = corner;
  }
  return path;
}
