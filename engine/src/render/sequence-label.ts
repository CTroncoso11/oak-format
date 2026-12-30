import type { Point } from './geometry.js';

/* The place of the label of a message to itself. The editor uses it too, while the label is dragged. */

export const LABEL_LIFT = 6;
export const SELF_W = 30;
export const SELF_H = 20;

/** Where the label of a message to itself goes: over its line, beside it and under it, as its place goes along the line. `last`: how far its last row is under the first one. */
export function selfLabel(at: number, x: number, y: number, last: number): Point {
  const over = { x: x + 8, y: y - LABEL_LIFT - last };
  const beside = { x: x + SELF_W + 17, y: y + SELF_H / 2 + 3.5 - last / 2 };
  const under = { x: x + 8, y: y + SELF_H + 13 };
  const [from, to, share] = at <= 0.5 ? [over, beside, at * 2] : [beside, under, at * 2 - 1];
  // It goes around the corner by its outside.
  const turn = Math.sin(share * Math.PI) * 4;
  return { x: from.x + (to.x - from.x) * share + turn, y: from.y + (to.y - from.y) * share };
}
