import type { MotionDefinition } from '../model/scene/data.js';
import type { MotionBox } from '../motion/types.js';
import { paintHex } from '../render/paint.js';
import type { SceneDefinitions } from '../specs/look.js';
import type { PieceFinder } from './find.js';
import { wayOf } from './line.js';
import type { Notes } from './notes.js';
import { placeAt } from './place.js';
import { RING_ROOM } from './ripples.js';
import type { TimedAction } from './schedule.js';
import type { SceneBurst, ScenePiece } from './types.js';

/* The sparks, rings and shine of the animations that have them. */

/** What one spark takes of the points of a round. */
const SPARK_POINTS = 16;
const RING_POINTS = 8;
const SHINE_POINTS = 8;

/** Those of a line come from its middle. */
function placeOf({ box, line }: ScenePiece): MotionBox | undefined {
  if (line) return { ...placeAt(wayOf(line), 0.5), width: 0, height: 0 };
  return box.width > 0 || box.height > 0 ? box : undefined;
}

type Seen = Omit<SceneBurst, 'box' | 'startMs' | 'overMs' | 'always'>;

/** Rings and light go in the drawing of their piece; the sparks, over everything. */
function effectsOf(piece: ScenePiece, { burst: sparks = 0, burstColor, burstFigure: figure, ripple = 0, shine = false }: MotionDefinition): Seen | undefined {
  if (sparks === 0 && ripple === 0 && !shine) return undefined;
  const color = paintHex(burstColor);
  return {
    sparks,
    ...(color === undefined ? {} : { color }),
    ...(figure === undefined ? {} : { figure }),
    ...(ripple > 0 ? { ripple } : {}),
    ...(shine ? { shine: true } : {}),
    ...(ripple > 0 || shine ? { piece: piece.index } : {}),
  };
}

const costOf = ({ sparks, ripple = 0, shine }: Seen): number => sparks * SPARK_POINTS + ripple * RING_POINTS + (shine ? SHINE_POINTS : 0);

/** How long the rings and the light of an animation that never stops take: the round lasts at least one turn of them. */
export function ringsMs({ motion }: ScenePiece, { motions = {} }: SceneDefinitions): number[] {
  const own = motion !== undefined && Object.hasOwn(motions, motion) ? motions[motion] : undefined;
  return own && (own.ripple !== undefined || own.shine === true) ? [own.durationMs] : [];
}

export function burstsOf(actions: readonly TimedAction[], pieces: readonly ScenePiece[], finder: PieceFinder, { motions = {} }: SceneDefinitions, periodOf: (durationMs: number) => number, notes: Notes): SceneBurst[] {
  const motionOf = (name: string): MotionDefinition | undefined => (Object.hasOwn(motions, name) ? motions[name] : undefined);
  const played = actions.flatMap((timed): SceneBurst[] => {
    const { action, beginMs, overMs } = timed;
    if (action.do !== 'play' || overMs <= 0) return [];
    const [definition, piece] = [motionOf(action.motion), finder.of(action.on)];
    const box = piece && placeOf(piece);
    const seen = definition && piece ? effectsOf(piece, definition) : undefined;
    if (!box || !seen) return [];
    return Array.from({ length: notes.timesFor(timed, action.times ?? 1, costOf(seen)) }, (_, i) => ({ box, startMs: beginMs + i * overMs, overMs, ...seen }));
  });
  const endless = pieces.flatMap((piece): SceneBurst[] => {
    const definition = piece.motion === undefined ? undefined : motionOf(piece.motion);
    const box = placeOf(piece);
    const seen = definition && effectsOf(piece, definition);
    return definition && seen && box ? [{ box, startMs: 0, overMs: periodOf(definition.durationMs), ...seen, always: true }] : [];
  });
  return [...played, ...endless];
}

/** How far a spark goes out of its piece. */
export const SPARK_REACH = 100;
export const burstRoom = ({ box, sparks, ripple = 0 }: SceneBurst): MotionBox => {
  const reach = Math.max(sparks > 0 ? SPARK_REACH : 0, ripple > 0 ? RING_ROOM : 0);
  return { x: box.x - reach, y: box.y - reach, width: box.width + reach * 2, height: box.height + reach * 2 };
};
