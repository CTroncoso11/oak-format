/* The points and boxes that the drawing, the router and the review measure with. No imports. */

/** A way to measure along a drawing. */
export type Axis = 'x' | 'y';

/** An end of a line. */
export type LineEnd = 'start' | 'end';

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

/** Smallest box that holds the points. A plain loop: a big drawing has more points than a call takes arguments. */
export function boxAround(points: Iterable<Point>): Box {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { x, y } of points) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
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

/** Whether the upright box around a run overlaps a box: a run that slants can pass beside it and count too. */
export const isRunNear = (a: Point, b: Point, box: Box): boolean =>
  Math.max(a.x, b.x) > box.x && Math.min(a.x, b.x) < box.x + box.width && Math.max(a.y, b.y) > box.y && Math.min(a.y, b.y) < box.y + box.height;

/** Whether the run itself goes into the box. */
export function isRunInside(a: Point, b: Point, box: Box): boolean {
  if (!isRunNear(a, b, box)) return false;
  // Straight up or along: it fills the box around it.
  if ((a.x === b.x) !== (a.y === b.y)) return true;
  const [right, bottom] = [box.x + box.width, box.y + box.height];
  const sideOf = (x: number, y: number): number => Math.sign((b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x));
  const first = sideOf(box.x, box.y);
  return first !== sideOf(right, box.y) || first !== sideOf(right, bottom) || first !== sideOf(box.x, bottom);
}

/** Whether the upright box around any run of a line overlaps a box. */
export const isLineNear = (points: readonly Point[], box: Box): boolean => points.slice(1).some((p, i) => overlaps(boxAround([points[i] ?? p, p]), box));
