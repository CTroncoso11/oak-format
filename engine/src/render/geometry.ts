import { tenths } from '../round.js';
import type { Point } from '../box.js';

export { center } from '../geometry-rotation.js';
export { boxAround, grown, overlaps, wholeBox, type Axis, type Box, type LineEnd, type Point, type Size } from '../box.js';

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
