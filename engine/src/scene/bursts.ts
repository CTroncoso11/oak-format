import type { MotionBox } from '../motion/types.js';
import type { SceneDefinitions } from '../specs/look.js';
import type { PieceFinder } from './find.js';
import { wayOf } from './line.js';
import type { Notes } from './notes.js';
import { placeAt } from './place.js';
import type { TimedAction } from './schedule.js';
import type { SceneBurst, ScenePiece } from './types.js';

/* The sparks of the animations that have them. */

/** What one spark takes of the points of a round. */
const SPARK_POINTS = 16;

/** Those of a line come from its middle. */
function placeOf({ box, line }: ScenePiece): MotionBox | undefined {
  if (line) return { ...placeAt(wayOf(line), 0.5), width: 0, height: 0 };
  return box.width > 0 || box.height > 0 ? box : undefined;
}

export function burstsOf(actions: readonly TimedAction[], pieces: readonly ScenePiece[], finder: PieceFinder, { motions = {} }: SceneDefinitions, periodOf: (durationMs: number) => number, notes: Notes): SceneBurst[] {
  const sparksOf = (motion: string): number => (Object.hasOwn(motions, motion) ? (motions[motion]?.burst ?? 0) : 0);
  const played = actions.flatMap((timed): SceneBurst[] => {
    const { action, beginMs, overMs } = timed;
    if (action.do !== 'play' || overMs <= 0) return [];
    const [sparks, piece] = [sparksOf(action.motion), finder.of(action.on)];
    const box = piece && placeOf(piece);
    if (!box || sparks === 0) return [];
    return Array.from({ length: notes.timesFor(timed, action.times ?? 1, sparks * SPARK_POINTS) }, (_, i) => ({ box, startMs: beginMs + i * overMs, overMs, sparks }));
  });
  const endless = pieces.flatMap((piece): SceneBurst[] => {
    const sparks = piece.motion === undefined ? 0 : sparksOf(piece.motion);
    const box = placeOf(piece);
    const durationMs = motions[piece.motion ?? '']?.durationMs ?? 0;
    return sparks > 0 && box ? [{ box, startMs: 0, overMs: periodOf(durationMs), sparks, always: true }] : [];
  });
  return [...played, ...endless];
}

/** How far a spark goes out of its piece. */
export const SPARK_REACH = 100;
export const burstRoom = ({ box }: SceneBurst): MotionBox => ({ x: box.x - SPARK_REACH, y: box.y - SPARK_REACH, width: box.width + SPARK_REACH * 2, height: box.height + SPARK_REACH * 2 });
