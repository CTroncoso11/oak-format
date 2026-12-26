import { fitPeriod } from '../motion/own.js';
import type { SetKey } from '../model/look/animated.js';
import { frameKeys } from '../model/look/animated.js';
import type { SceneDefinitions } from '../specs/look.js';
import { framesFor, startState } from './looks.js';
import { pointsFor, type PassagePoint } from './layers.js';
import type { Notes } from './notes.js';
import type { SceneLoop, ScenePiece } from './types.js';

/* What a piece does by itself all the time. */

/** The animation of a piece, with only what the piece takes. */
export interface OwnLoop {
  motion: string;
  durationMs: number;
  frames: SceneLoop['frames'];
  points: ReadonlyMap<SetKey, readonly PassagePoint[]>;
}

export function ownLoops(pieces: readonly ScenePiece[], { motions = {} }: SceneDefinitions, notes: Notes): Map<ScenePiece, OwnLoop> {
  const loops = new Map<ScenePiece, OwnLoop>();
  for (const piece of pieces) {
    const { motion } = piece;
    if (motion === undefined) continue;
    const found = Object.hasOwn(motions, motion) ? motions[motion] : undefined;
    if (!found) {
      notes.missingMotion(piece, motion);
      continue;
    }
    const frames = framesFor(piece, found.frames, startState(piece));
    const points = new Map(frameKeys(piece.role).flatMap((key): [SetKey, PassagePoint[]][] => {
      const own = pointsFor(frames, key);
      return own.length > 0 ? [[key, own]] : [];
    }));
    if (points.size > 0) loops.set(piece, { motion, durationMs: found.durationMs, frames, points });
  }
  return loops;
}

/** The pieces that move the same go together, so they share their `@keyframes`. `taken`: what the tracks of a piece already have. */
export function sharedLoops(loops: ReadonlyMap<ScenePiece, OwnLoop>, taken: (piece: ScenePiece) => ReadonlySet<string>, totalMs: number): SceneLoop[] {
  type Group = Omit<SceneLoop, 'pieces'> & { pieces: number[] };
  const groups = new Map<string, Group>();
  for (const [piece, { motion, durationMs, frames, points }] of loops) {
    const tracks = taken(piece);
    const inTracks = [...points.keys()].filter((key) => tracks.has(key));
    if (inTracks.length === points.size) continue;
    const own = frames.flatMap(({ at, ease, ...look }) => {
      const free = Object.entries(look).filter(([key, value]) => value !== undefined && !tracks.has(key));
      return free.length === 0 ? [] : [{ at, ...(ease === undefined ? {} : { ease }), ...Object.fromEntries(free) }];
    });
    const key = JSON.stringify([motion, inTracks, own]);
    const group: Group = groups.get(key) ?? { motion, periodMs: fitPeriod(durationMs, totalMs), frames: own, inTracks, pieces: [] };
    group.pieces.push(piece.index);
    groups.set(key, group);
  }
  return [...groups.values()];
}
