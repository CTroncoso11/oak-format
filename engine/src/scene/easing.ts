import type { Ease, EaseName } from '../model/kinds.js';

/* The curves of the changes, as numbers: what is seen in the middle of one, and the same one cut in two. */

/** The four numbers of a `cubic-bezier`. */
export type Curve4 = readonly [number, number, number, number];

const CURVES: Readonly<Record<EaseName, Curve4>> = {
  linear: [0, 0, 1, 1],
  in: [0.55, 0.055, 0.675, 0.19],
  out: [0.215, 0.61, 0.355, 1],
  smooth: [0.645, 0.045, 0.355, 1],
  back: [0.34, 1.56, 0.64, 1],
};

const round = (v: number): number => Math.round(v * 1e6) / 1e6 || 0;

export const curveOf = (ease: Ease): Curve4 => (typeof ease === 'string' ? CURVES[ease] : ease);

/** The same curve seen from its end: what is shown with one goes away backwards with the other. */
export function turned(ease: Ease): Ease {
  const [x1, y1, x2, y2] = curveOf(ease);
  return ease === 'linear' ? ease : [round(1 - x2), round(1 - y2), round(1 - x1), round(1 - y1)];
}

const EPSILON = 1e-9;
const HALVINGS = 48;

/** Polar form of one coordinate of the curve, whose ends are 0 and 1: with the same number three times it is the point there. */
function polar(p1: number, p2: number, a: number, b: number, c: number): number {
  return p1 * (a * (1 - b) * (1 - c) + b * (1 - a) * (1 - c) + c * (1 - a) * (1 - b)) + p2 * (a * b * (1 - c) + a * c * (1 - b) + b * c * (1 - a)) + a * b * c;
}
const pointAt = (p1: number, p2: number, s: number): number => polar(p1, p2, s, s, s);

/** Where along the curve this part of the time is. The time never goes back, so halving always finds it. */
function placeOf(x1: number, x2: number, time: number): number {
  if (time <= 0) return 0;
  if (time >= 1) return 1;
  let low = 0;
  let high = 1;
  for (let i = 0; i < HALVINGS; i++) {
    const mid = (low + high) / 2;
    if (pointAt(x1, x2, mid) < time) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

/** How much of the change is seen when `time` of it (0 to 1) has passed; `back` and own curves can go out of 0 and 1. */
export function easeAt(ease: Ease, time: number): number {
  const [x1, y1, x2, y2] = curveOf(ease);
  if (time <= 0 || time >= 1) return time <= 0 ? 0 : 1;
  return x1 === y1 && x2 === y2 ? time : pointAt(y1, y2, placeOf(x1, x2, time));
}

export interface EasePart {
  /** Part of the time of the whole change, from 0 to 1. */
  from: number;
  to: number;
  /** How much of the change is seen at both ends. */
  start: number;
  end: number;
  ease: Ease;
}

const LINEAR_PARTS = 8;

/** The part of a change between two instants of it. A piece of a curve is another curve; only one that ends as high as it starts goes in straight lines. */
export function cutEase(ease: Ease, from: number, to: number): EasePart[] {
  const [x1, y1, x2, y2] = curveOf(ease);
  if (from <= 0 && to >= 1) return [{ from: 0, to: 1, start: 0, end: 1, ease }];
  if (x1 === y1 && x2 === y2) return [{ from, to, start: from, end: to, ease: 'linear' }];
  const [a, b] = [placeOf(x1, x2, from), placeOf(x1, x2, to)];
  const [start, end] = [pointAt(y1, y2, a), pointAt(y1, y2, b)];
  if (Math.abs(end - start) < EPSILON) {
    const at = (i: number): number => from + ((to - from) * i) / LINEAR_PARTS;
    return Array.from({ length: LINEAR_PARTS }, (_, i) => ({ from: at(i), to: at(i + 1), start: easeAt(ease, at(i)), end: easeAt(ease, at(i + 1)), ease: 'linear' }));
  }
  const time = (s: number): number => round(Math.min(1, Math.max(0, (s - from) / (to - from))));
  const value = (s: number): number => round((s - start) / (end - start));
  return [{ from, to, start, end, ease: [time(polar(x1, x2, a, a, b)), value(polar(y1, y2, a, a, b)), time(polar(x1, x2, a, b, b)), value(polar(y1, y2, a, b, b))] }];
}

/** The least and the most of the change that is seen: 0 and 1 for a curve that does not go past its ends. */
export function easeRange(ease: Ease): readonly [number, number] {
  const [, y1, , y2] = curveOf(ease);
  if (y1 >= 0 && y1 <= 1 && y2 >= 0 && y2 <= 1) return [0, 1];
  const [a, b, c] = [3 * y1 - 3 * y2 + 1, 2 * y2 - 4 * y1, y1];
  const root = Math.sqrt(Math.max(0, b * b - 4 * a * c));
  const turns = Math.abs(a) < EPSILON ? [-c / b] : [(-b + root) / (2 * a), (-b - root) / (2 * a)];
  const seen = turns.flatMap((s) => (s > 0 && s < 1 ? [pointAt(y1, y2, s)] : []));
  return [Math.min(0, ...seen), Math.max(1, ...seen)];
}
