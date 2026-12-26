import type { Ease } from '../model/kinds.js';
import type { SetKey } from '../model/look/animated.js';
import type { FrameLook } from '../model/scene/data.js';
import { cover, endingIn, isOver, still, valueAt, type Curve, type Stretch } from './curve.js';
import type { ScenePiece, SceneProperty, SceneValue } from './types.js';

/* The four layers of one property (4.8): its look, its continuous animation, what the actions set and what they play. */

/** The third layer: it goes from what is seen to its value and keeps it until the round ends. */
export interface Change {
  startMs: number;
  endMs: number;
  value: SceneValue;
  /** `sudden` changes when it starts, and `late` when it ends. */
  how: 'gradual' | 'sudden' | 'late';
  ease: Ease;
}

/** A point of something that is played, from 0 to 1; `shift` is counted from what is seen under it. */
export type PassagePoint = { at: number; ease?: Ease } & ({ value: SceneValue } | { shift: number });

/** The fourth layer: it is seen only while it lasts. */
export interface Passage {
  startMs: number;
  overMs: number;
  times: number;
  points: readonly PassagePoint[];
  /** How it comes back to what is under it, when its last point is before the end. */
  ease: Ease;
}

/** The first layer, and the second one when an action also touches what it moves. */
export interface Ground {
  rest: SceneValue;
  /** Only its first `turns` can be seen: what an action sets later covers the others. */
  loop?: { points: readonly PassagePoint[]; periodMs: number; turns: number };
}

const USUAL: Ease = 'smooth';

export const restOf = ({ rest }: ScenePiece, property: SceneProperty): SceneValue | undefined => (property === 'drawn' ? 1 : rest[property]);

/** What an animation does to one property. */
export function pointsFor(frames: readonly (FrameLook & { at: number; ease?: Ease })[], property: SetKey): PassagePoint[] {
  return frames.flatMap((frame) => {
    const value = property in frame ? frame[property as keyof FrameLook] : undefined;
    return value === undefined ? [] : [{ at: frame.at / 100, value, ...(frame.ease === undefined ? {} : { ease: frame.ease }) }];
  });
}

/** One time of something that is played; it starts and ends in what is under it, unless it says it. */
function once(points: readonly PassagePoint[], from: number, to: number, under: (at: number) => SceneValue, ease: Ease): Stretch[] {
  const placed = points.map((point) => {
    const at = from + (to - from) * point.at;
    const base = 'shift' in point ? under(at) : undefined;
    return { at, value: 'value' in point ? point.value : typeof base === 'number' ? base + point.shift : (base ?? 0), ease: point.ease ?? USUAL };
  });
  if ((points[0]?.at ?? 1) > 0) placed.unshift({ at: from, value: under(from), ease: USUAL });
  if ((points.at(-1)?.at ?? 0) < 1) placed.push({ at: to, value: under(to), ease });
  return placed.slice(1).flatMap((next, i) => {
    const last = placed[i];
    return last && next.at > last.at ? [{ from: last.at, to: next.at, start: last.value, end: next.value, ease: next.ease }] : [];
  });
}

/** How many turns of a continuous animation can be seen in its track. */
export const turnsSeen = (periodMs: number, [first]: readonly Change[], totalMs: number): number => Math.min(Math.round(totalMs / periodMs), Math.floor((first?.startMs ?? totalMs) / periodMs) + 1);

/** One turn of a continuous animation. */
export const turnOf = (points: readonly PassagePoint[], periodMs: number, rest: SceneValue, from = 0): Curve => once(points, from, from + periodMs, () => rest, USUAL);

function groundOf({ rest, loop }: Ground, totalMs: number): Curve {
  if (!loop) return still(rest, 0, totalMs);
  const { points, periodMs, turns } = loop;
  const played = Array.from({ length: turns }, (_, i) => turnOf(points, periodMs, rest, i * periodMs)).flat();
  const endMs = turns * periodMs;
  return isOver(endMs, totalMs) ? played : [...played, ...still(rest, endMs, totalMs)];
}

const endOf = ({ startMs, overMs, times }: Passage): number => startMs + overMs * times;

function play(under: Curve, passage: Passage, totalMs: number): Curve {
  const { startMs, overMs, times, points, ease } = passage;
  if (overMs <= 0 || times === 0 || points.length === 0) return under;
  const seen = (at: number): SceneValue => valueAt(under, at);
  const played = cover(under, Array.from({ length: times }, (_, i) => once(points, startMs + i * overMs, startMs + (i + 1) * overMs, seen, ease)).flat());
  return isOver(endOf(passage), totalMs) ? endingIn(played, seen(totalMs)) : played;
}

function change(under: Curve, seen: SceneValue, { startMs, endMs, value, how, ease }: Change, totalMs: number): Curve {
  const keptMs = how === 'sudden' ? startMs : Math.max(startMs, endMs);
  const arrival: Stretch = { from: startMs, to: keptMs, start: seen, end: how === 'late' ? seen : value, ease };
  return endingIn(cover(under, [arrival, ...still(value, keptMs, totalMs)].filter(({ from, to }) => to > from)), value);
}

/** What is seen during the whole round. Both lists come in the order in which they start, and those that start together, in the one of the file. */
export function layered(ground: Ground, changes: readonly Change[], passages: readonly Passage[], totalMs: number): Curve {
  const withAll = (from: Curve, list: readonly Passage[]): Curve => list.reduce((curve, passage) => play(curve, passage, totalMs), from);
  let under = groundOf(ground, totalMs);
  for (const next of changes) {
    const before = passages.filter(({ startMs }) => startMs < next.startMs);
    const isCovered = before.some((passage) => endOf(passage) > next.startMs);
    under = change(under, valueAt(isCovered ? withAll(under, before) : under, next.startMs), next, totalMs);
  }
  return withAll(under, passages);
}
