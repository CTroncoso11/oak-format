import { layered, type Change } from '../layers.js';
import { pointsOf, valueAt, type Curve } from '../curve.js';
import type { SceneValue, TrackPoint } from '../types.js';
import type { Content, ContentFrame, SceneContent } from './types.js';

/* How each thing that a slot shows comes in and goes out. */

/** `still`: what the drawing has before the first frame. `squash` is its height, from 0 to 1. */
export interface Shown {
  opacity: Curve;
  squash: Curve;
}

const change = (startMs: number, endMs: number, value: number, how: Change['how'] = 'gradual', ease: Change['ease'] = 'linear'): Change => ({ startMs, endMs, value, how, ease });

/** Before a change at the start of the round nothing is seen of what it changes. */
function comingIn({ atMs, enter, overMs = 0 }: ContentFrame): { opacity: Change[]; squash: Change[] } {
  const [half, end] = [atMs + overMs / 2, atMs + overMs];
  if (enter === 'fade') return { opacity: [change(half, end, 1)], squash: [] };
  if (enter === 'over') return { opacity: [change(atMs, end, 1)], squash: [] };
  if (enter === 'flip') return { opacity: [change(half, half, 1, 'sudden')], squash: [change(half, half, 0, 'sudden'), change(half, end, 1, 'gradual', 'back')] };
  return { opacity: [change(atMs, atMs, 1, 'sudden')], squash: [] };
}

function goingOut({ atMs, enter, overMs = 0 }: ContentFrame): { opacity: Change[]; squash: Change[] } {
  const [half, end] = [atMs + overMs / 2, atMs + overMs];
  if (enter === 'fade') return { opacity: [change(atMs, half, 0)], squash: [] };
  if (enter === 'over') return { opacity: [change(end, end, 0, 'sudden')], squash: [] };
  if (enter === 'flip') return { opacity: [change(half, half, 0, 'sudden')], squash: [change(atMs, half, 0, 'gradual', 'in')] };
  return { opacity: [change(atMs, atMs, 0, 'sudden')], squash: [] };
}

/** How the frame `at` of a slot is seen during the round; -1 is what the drawing has. */
export function shownAt(frames: readonly ContentFrame[], at: number, totalMs: number): Shown {
  const [own, next] = [frames[at], frames[at + 1]];
  const [into, out] = [own && comingIn(own), next && goingOut(next)];
  const curve = (rest: SceneValue, key: 'opacity' | 'squash'): Curve => {
    // What another one cuts before it starts never comes in.
    const before = (into?.[key] ?? []).filter(({ startMs }) => next === undefined || startMs < next.atMs);
    return layered({ rest }, [...before, ...(out?.[key] ?? [])], [], totalMs);
  };
  return { opacity: curve(own ? 0 : 1, 'opacity'), squash: curve(1, 'squash') };
}

export const trackOf = (curve: Curve): TrackPoint[] => pointsOf(curve);

export interface SeenContent {
  /** Missing while the slot shows what the drawing has. */
  content?: Content;
  opacity: number;
  squash: number;
}

/** What a slot shows at an instant, the last ones over the others: a pure function of the time. */
export function contentAt({ frames }: Pick<SceneContent, 'frames'>, atMs: number, totalMs: number): SeenContent[] {
  return [undefined, ...frames].flatMap((frame, i) => {
    const { opacity, squash } = shownAt(frames, i - 1, totalMs);
    const seen = Number(valueAt(opacity, atMs));
    return seen <= 0 ? [] : [{ ...(frame ? { content: frame.content } : {}), opacity: seen, squash: Number(valueAt(squash, atMs)) }];
  });
}

/** A movement whose end is slower than its start; `t` from 0 to 1. */
export const slowing = (t: number): number => 1 - (1 - t) ** 3;
