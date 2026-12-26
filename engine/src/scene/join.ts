import { valueAt, type Curve } from './curve.js';
import type { Move } from './moves.js';
import type { SceneEase, SceneValue, TrackPoint } from './types.js';

/* Two moves that end in the same declaration, as the dashes and the width of a line. */

/** The points as stretches, to ask what is seen at any moment. */
export const curveFrom = (points: readonly TrackPoint[]): Curve =>
  points.slice(1).flatMap((next, i) => {
    const last = points[i];
    if (!last || next.atMs <= last.atMs) return [];
    return [next.ease === 'jump' ? { from: last.atMs, to: next.atMs, start: last.value, end: last.value, ease: 'linear' as const } : { from: last.atMs, to: next.atMs, start: last.value, end: next.value, ease: next.ease ?? 'smooth' }];
  });

type Seen = readonly [before: SceneValue, now: SceneValue, ease: SceneEase | undefined];

/** What a move shows at any moment, and just before it. */
function around({ points }: Move): (atMs: number) => Seen {
  const curve = curveFrom(points);
  const last = points.at(-1)?.value ?? 0;
  if (curve.length === 0) return () => [last, last, undefined];
  const ends = new Map<number, { first: number; last: number }>();
  points.forEach(({ atMs }, i) => ends.set(atMs, { first: ends.get(atMs)?.first ?? i, last: i }));
  return (atMs) => {
    const here = ends.get(atMs);
    const arrives = here && points[here.first];
    if (!here || !arrives) {
      const seen = valueAt(curve, atMs);
      return [seen, seen, undefined];
    }
    const now = points[here.last]?.value ?? arrives.value;
    return arrives.ease === 'jump' ? [points[here.first - 1]?.value ?? now, now, undefined] : [arrives.value, now, arrives.ease];
  };
}

/** A move that is shorter than the round of the others, as many times as it fits. */
function filling(move: Move, totalMs: number): Move {
  const times = Math.round(totalMs / move.totalMs);
  if (times <= 1) return move;
  const points = Array.from({ length: times }, (_, i) => move.points.map((point, k): TrackPoint => ({ ...point, atMs: point.atMs + i * move.totalMs, ...(k === 0 && i > 0 ? { ease: 'jump' } : {}) }))).flat();
  return { ...move, points, totalMs };
}

/**
 * One move out of several: it has a point at each moment that any of them has. A curve that another one cuts goes on
 * in a straight line, which nobody can tell.
 */
export function pointsBetween(moves: readonly (Move | undefined)[], still: readonly (SceneValue | undefined)[], value: (seen: readonly (SceneValue | undefined)[]) => string): Move | undefined {
  const given = moves.filter((move) => move !== undefined);
  if (given.length === 0) return undefined;
  const totalMs = Math.max(...given.map((move) => move.totalMs));
  const whole = moves.map((move) => move && filling(move, totalMs));
  const looks = whole.map((move, i) => (move ? around(move) : (): Seen => [still[i] ?? '', still[i] ?? '', undefined]));
  const playing = whole.filter((move) => move !== undefined);
  const times = [...new Set(playing.flatMap(({ points }) => points.map(({ atMs }) => atMs)))].sort((a, b) => a - b);
  const points = times.flatMap((atMs): TrackPoint[] => {
    const seen = looks.map((look) => look(atMs));
    const [before, now] = [value(seen.map(([v]) => v)), value(seen.map(([, v]) => v))];
    const ease = seen.map(([, , e]) => e).find((e) => e !== undefined && e !== 'linear') ?? 'linear';
    return before === now ? [{ atMs, value: now, ease }] : [{ atMs, value: before, ease }, { atMs, value: now, ease: 'jump' }];
  });
  const usual = value(still);
  return points.some((point) => point.value !== usual) ? { points, totalMs, always: playing.every(({ always }) => always) } : undefined;
}
