import type { Ease } from '../model/kinds.js';
import { cutEase, easeAt, easeRange } from './easing.js';
import type { SceneValue, TrackPoint } from './types.js';
import { mix, sameValue } from './values.js';

/* What a property does in time: stretches one after another, each from a value to another one. A change at once is two stretches that do not meet. */

export interface Stretch {
  from: number;
  to: number;
  start: SceneValue;
  end: SceneValue;
  ease: Ease;
}
export type Curve = readonly Stretch[];

/** Times come from sums and scales of whole milliseconds: closer than this they are the same instant. */
const SAME_INSTANT = 1e-6;

export const still = (value: SceneValue, from: number, to: number): Curve => [{ from, to, start: value, end: value, ease: 'linear' }];

const isStill = ({ start, end }: Stretch): boolean => sameValue(start, end);

/** The first stretch that ends after this instant; the last one for the end of the curve. */
function indexAt(curve: Curve, at: number): number {
  let low = 0;
  let high = curve.length - 1;
  while (low < high) {
    const mid = (low + high) >> 1;
    if ((curve[mid]?.to ?? 0) - at > SAME_INSTANT) high = mid;
    else low = mid + 1;
  }
  return low;
}

/** What is seen at an instant; where a stretch meets the next one, the next one. */
export function valueAt(curve: Curve, at: number): SceneValue {
  const found = curve[indexAt(curve, at)];
  if (found === undefined) throw new Error('an empty curve');
  if (at >= found.to) return found.end;
  return at <= found.from ? found.start : mix(found.start, found.end, easeAt(found.ease, (at - found.from) / (found.to - found.from)));
}

/** The part of a stretch between two instants. */
function cutStretch(stretch: Stretch, from: number, to: number): Stretch[] {
  const [a, b] = [Math.max(from, stretch.from), Math.min(to, stretch.to)];
  if (b - a <= SAME_INSTANT) return [];
  if (a === stretch.from && b === stretch.to) return [stretch];
  if (isStill(stretch)) return [{ ...stretch, from: a, to: b }];
  const length = stretch.to - stretch.from;
  return cutEase(stretch.ease, (a - stretch.from) / length, (b - stretch.from) / length).map((part) => ({
    from: stretch.from + part.from * length,
    to: stretch.from + part.to * length,
    start: mix(stretch.start, stretch.end, part.start),
    end: mix(stretch.start, stretch.end, part.end),
    ease: part.ease,
  }));
}

/** `under` with `over` on top of it while `over` lasts. */
export function cover(under: Curve, over: Curve): Curve {
  const from = over[0]?.from;
  const to = over.at(-1)?.to;
  if (from === undefined || to === undefined || to - from <= SAME_INSTANT) return under;
  const [first, last] = [indexAt(under, from), indexAt(under, to)];
  const before = under[first];
  const after = under[last];
  return [...under.slice(0, first), ...(before ? cutStretch(before, 0, from) : []), ...over, ...(after ? cutStretch(after, to, Infinity) : []), ...under.slice(last + 1)];
}

/** The same with another value in its last instant, which is the one that stays when the round does not start again. */
export function endingIn(curve: Curve, value: SceneValue): Curve {
  const last = curve.at(-1);
  return !last || sameValue(last.end, value) ? curve : [...curve, ...still(value, last.to, last.to)];
}

export const isOver = (at: number, end: number): boolean => end - at <= SAME_INSTANT;

const time = (ms: number): number => Math.round(ms * 1000) / 1000;

/** The points of a curve, without those that say nothing. */
export function pointsOf(curve: Curve): TrackPoint[] {
  const points: TrackPoint[] = [];
  let seen: SceneValue | undefined;
  let heldTo: number | undefined;
  const hold = (): void => {
    if (heldTo !== undefined && seen !== undefined) points.push({ atMs: time(heldTo), value: seen, ease: 'linear' });
    heldTo = undefined;
  };
  for (const stretch of curve) {
    if (seen === undefined) points.push({ atMs: time(stretch.from), value: stretch.start });
    else if (!sameValue(seen, stretch.start)) {
      heldTo = undefined;
      points.push({ atMs: time(stretch.from), value: stretch.start, ease: 'jump' });
    }
    seen = stretch.start;
    if (isStill(stretch)) {
      if (stretch.to > stretch.from) heldTo = stretch.to;
      continue;
    }
    hold();
    points.push({ atMs: time(stretch.to), value: stretch.end, ease: stretch.ease });
    seen = stretch.end;
  }
  hold();
  return points;
}

export const isAlways = (curve: Curve, value: SceneValue): boolean => curve.every((stretch) => isStill(stretch) && sameValue(stretch.start, value));

/** The least and the most that a number gets to, also in the curves that go past their ends. */
export function rangeOf(curve: Curve): readonly [number, number] | undefined {
  const seen = curve.flatMap(({ start, end, ease }) => (typeof start === 'number' && typeof end === 'number' ? easeRange(ease).map((part) => start + (end - start) * part) : []));
  return seen.length === 0 ? undefined : seen.reduce<[number, number]>(([least, most], v) => [Math.min(least, v), Math.max(most, v)], [Infinity, -Infinity]);
}
