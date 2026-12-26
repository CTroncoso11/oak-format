import type { EdgeWeight } from '../specs/style.js';
import type { Channel } from './keyframes.js';
import { stillOf } from './keys.js';
import type { Scene, SceneLoop, ScenePiece, SceneProperty, SceneValue, TrackPoint } from './types.js';
import { widthOf } from './usual-look.js';

/* What each piece does in the round, whatever it comes from: a track, or an animation that never stops. */

/** One property in time. */
export interface Move {
  points: readonly TrackPoint[];
  totalMs: number;
  /** It goes on when the round ends. */
  always: boolean;
}
export type Moves = ReadonlyMap<SceneProperty, Move>;

const NOT_VALUES: readonly string[] = ['at', 'ease'];

/** Numbers and colours as the tracks have them: an animation may still have a width by its name. */
const plain = (piece: Pick<ScenePiece, 'role'>, property: string, value: string | number): SceneValue => (property === 'weight' ? widthOf(piece.role, value as EdgeWeight) : value);

/** What an animation that never stops moves in a piece. */
export function loopMoves({ frames, inTracks, periodMs }: Pick<SceneLoop, 'frames' | 'inTracks' | 'periodMs'>, piece: Pick<ScenePiece, 'role' | 'rest'>): [SceneProperty, Move][] {
  const properties = [...new Set(frames.flatMap((frame) => Object.keys(frame)))].filter((key): key is SceneProperty => !NOT_VALUES.includes(key) && !inTracks.some((used) => used === key));
  return properties.map((property) => {
    const points = frames.flatMap((frame): TrackPoint[] => {
      const value = Object.entries(frame).find(([key]) => key === property)?.[1];
      return typeof value === 'string' || typeof value === 'number' ? [{ atMs: (frame.at / 100) * periodMs, value: plain(piece, property, value), ease: frame.ease ?? 'smooth' }] : [];
    });
    const rest = stillOf(piece.rest, property);
    // What an animation does not say at its ends is what is seen under it.
    if (rest !== undefined && (points[0]?.atMs ?? 0) > 0) points.unshift({ atMs: 0, value: rest });
    if (rest !== undefined && (points.at(-1)?.atMs ?? 0) < periodMs) points.push({ atMs: periodMs, value: rest, ease: 'smooth' });
    return [property, { points, totalMs: periodMs, always: true }];
  });
}

/** What moves in each piece, by its number. */
export function movesOf({ tracks, loops, pieces, totalMs }: Scene): ReadonlyMap<number, Moves> {
  const out = new Map<number, Map<SceneProperty, Move>>();
  const add = (index: number, property: SceneProperty, move: Move): void => {
    const known = out.get(index) ?? new Map<SceneProperty, Move>();
    known.set(property, move);
    out.set(index, known);
  };
  const byIndex = new Map(pieces.map((piece) => [piece.index, piece]));
  for (const loop of loops) {
    for (const index of loop.pieces) {
      const piece = byIndex.get(index);
      if (piece) for (const [property, move] of loopMoves(loop, piece)) add(index, property, move);
    }
  }
  for (const { piece, property, points } of tracks) add(piece, property, { points, totalMs, always: false });
  return out;
}

/** A move as the declaration that shows it. */
export const channelOf = ({ points, totalMs }: Move, declaration: (value: SceneValue) => string): Channel => ({
  points: points.map(({ atMs, value, ease }) => ({ atMs, value: declaration(value), ease })),
  totalMs,
});
