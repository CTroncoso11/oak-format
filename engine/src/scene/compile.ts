import { sceneTexts } from '../i18n/scene.js';
import { SCENE_MAX_MS } from '../model/limits.js';
import { pointsTaken, setKeys, type FrameKey } from '../model/look/animated.js';
import { fitPeriod } from '../motion/own.js';
import { boundsOf, type RangeOf } from './bounds.js';
import { claimsOf } from './claims.js';
import { isAlways, pointsOf, rangeOf, type Curve } from './curve.js';
import { pieceFinder } from './find.js';
import { layered, restOf, turnOf, turnsSeen, type Change, type Ground, type PassagePoint } from './layers.js';
import { ownLoops, sharedLoops } from './loops.js';
import { Notes } from './notes.js';
import { isTooLong, scheduleOf } from './schedule.js';
import { cargoOf, carryEveryMs, tripsOf } from './travel.js';
import type { Scene, SceneInput, ScenePiece, SceneProperty, SceneTrack } from './types.js';

const NOTHING: ReadonlySet<string> = new Set();

/** What is drawn in one declaration with something that only an action changes: it needs a track too when that one has it. */
const DRAWN_WITH: Readonly<Partial<Record<SceneProperty, readonly SceneProperty[]>>> = { fill: ['fillTo'], weight: ['dash', 'line'] };

/** What every property of every piece does during the round. Pure: without a clock and without chance, the same input gives the same scene. */
export function compileScene(input: SceneInput): Scene {
  const { pieces, definitions, frame } = input;
  const notes = new Notes(pieces, definitions);
  const finder = pieceFinder(pieces);
  const loops = ownLoops(pieces, definitions, notes);
  const endless = new Set([...[...loops.values()].map(({ durationMs }) => durationMs), ...pieces.map(carryEveryMs).filter((ms) => ms > 0)]);
  const schedule = scheduleOf(input, finder, [...endless]);
  const { preset, steps, actions, totalMs, loop } = schedule;
  if (isTooLong(schedule)) notes.at(['animate'], sceneTexts().roundTooLong(SCENE_MAX_MS / 1000));

  const claims = claimsOf(actions, finder, definitions, notes);
  const groundLoop = (piece: ScenePiece, property: SceneProperty, points: readonly PassagePoint[], periodMs: number, changes: readonly Change[]): NonNullable<Ground['loop']> => ({
    points,
    periodMs,
    turns: notes.timesFor(piece, turnsSeen(periodMs, changes, totalMs), points.length * pointsTaken(property)),
  });
  const curves = new Map<ScenePiece, Map<SceneProperty, Curve>>();
  const tracks: SceneTrack[] = [];
  for (const piece of pieces) {
    const asked = claims.get(piece);
    if (!asked) continue;
    const own = loops.get(piece);
    const seen = new Map<SceneProperty, Curve>();
    for (const property of [...setKeys(piece.role), 'drawn'] satisfies SceneProperty[]) {
      const points = property === 'drawn' ? undefined : own?.points.get(property);
      const isDrawnWith = points !== undefined && DRAWN_WITH[property]?.some((other) => asked.has(other));
      const claim = asked.get(property) ?? (isDrawnWith ? { changes: [], passages: [] } : undefined);
      const rest = restOf(piece, property);
      if (!claim || rest === undefined) continue;
      const curve = layered({ rest, ...(own && points ? { loop: groundLoop(piece, property, points, fitPeriod(own.durationMs, totalMs), claim.changes) } : {}) }, claim.changes, claim.passages, totalMs);
      if (!points && isAlways(curve, rest)) continue;
      seen.set(property, curve);
      tracks.push({ piece: piece.index, property, points: pointsOf(curve) });
    }
    curves.set(piece, seen);
  }

  const trips = tripsOf(actions, finder, definitions, notes);
  const cargo = cargoOf(pieces, definitions, totalMs, notes);
  const moving = pieces.flatMap((piece): [ScenePiece, RangeOf][] => {
    const own = loops.get(piece);
    const seen = curves.get(piece);
    if (!own && !seen) return [];
    const range = (property: FrameKey): ReturnType<RangeOf> => {
      const track = seen?.get(property);
      if (track) return rangeOf(track);
      const points = own?.points.get(property);
      const rest = restOf(piece, property);
      return points && rest !== undefined ? rangeOf(turnOf(points, 1, rest)) : undefined;
    };
    return [[piece, range]];
  });
  return {
    preset,
    steps,
    totalMs,
    loop,
    tracks,
    loops: sharedLoops(loops, (piece) => new Set(curves.get(piece)?.keys() ?? NOTHING), totalMs),
    trips,
    cargo,
    pieces,
    bounds: boundsOf(frame, moving, [...trips, ...cargo]),
    warnings: notes.all,
  };
}
