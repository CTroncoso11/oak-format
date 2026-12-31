import { sceneTexts } from '../i18n/scene.js';
import { BLURS_MAX } from '../model/four/limits.js';
import { SCENE_MAX_MS } from '../model/limits.js';
import { pointsTaken } from '../model/look/animated.js';
import { fitPeriod } from '../motion/own.js';
import type { MotionBox } from '../motion/types.js';
import { boundsOf, type RangeOf } from './bounds.js';
import { burstRoom, burstsOf, ringsMs } from './bursts.js';
import { cameraOf, viewAt } from './camera.js';
import { claimsOf } from './claims.js';
import { datumTracks } from './content/case-data.js';
import { metricTracks, rowTracks } from './content/data.js';
import { drawnContents } from './content/drawn.js';
import type { SceneContent, SceneData } from './content/types.js';
import { writtenContents } from './content/written.js';
import { isAlways, pointsOf, rangeOf, type Curve } from './curve.js';
import { leaveOverFiltered } from './filter-limit.js';
import { pieceFinder } from './find.js';
import { changedKeys } from './keys.js';
import { layered, restOf, turnOf, turnsSeen, type Change, type Ground, type PassagePoint } from './layers.js';
import { ownLoops, sharedLoops } from './loops.js';
import { Notes } from './notes.js';
import { packetStates, type PacketStates } from './packet-states.js';
import { RING_ROOM } from './ripples.js';
import { isTooLong, scheduleOf, type TimedAction } from './schedule.js';
import { boxTags, tagRooms, tripTags } from './tags.js';
import { cargoOf, carryEveryMs, tripsOf, withCards } from './travel.js';
import type { Scene, SceneInput, ScenePiece, SceneProperty, SceneTrack, SceneTrip } from './types.js';

/** What is drawn in one declaration with something that only an action changes: it needs a track too when that one has it. */
const DRAWN_WITH: Readonly<Partial<Record<SceneProperty, readonly SceneProperty[]>>> = { fill: ['fillTo'], weight: ['dash', 'line'] };

/** A round with what it was made of. */
export interface Compiled {
  scene: Scene;
  actions: readonly TimedAction[];
  packets: PacketStates;
}

const cardRoom = ({ way, card }: SceneTrip): MotionBox[] => {
  const end = way.at(-1);
  return card && end ? [{ x: end.x + card.x, y: end.y + card.y, width: card.width, height: card.height }] : [];
};

/** What every property of every piece does during the round. Pure: without a clock and without chance, the same input gives the same scene. */
export const compileScene = (input: SceneInput): Scene => compileRound(input).scene;

export function compileRound(input: SceneInput): Compiled {
  const { pieces, definitions, bodyTypes, frame, data: given = {}, start } = input;
  const notes = new Notes(pieces, definitions);
  const finder = pieceFinder(pieces);
  const loops = ownLoops(pieces, definitions, notes);
  const endless = new Set([...[...loops.values()].map(({ durationMs }) => durationMs), ...pieces.flatMap((piece) => ringsMs(piece, definitions)), ...pieces.map(carryEveryMs).filter((ms) => ms > 0)]);
  const schedule = scheduleOf(input, finder, [...endless]);
  const { preset, steps, actions, totalMs, loop } = schedule;
  if (isTooLong(schedule)) notes.at(['animate'], sceneTexts().roundTooLong(SCENE_MAX_MS / 1000));

  const claims = claimsOf(actions, finder, definitions, notes, start, pieces.filter(({ ref }) => ref.in === 'edge'));
  const groundLoop = (piece: ScenePiece, property: SceneProperty, points: readonly PassagePoint[], periodMs: number, changes: readonly Change[]): NonNullable<Ground['loop']> => ({
    points,
    periodMs,
    turns: notes.timesFor(piece, turnsSeen(periodMs, changes, totalMs), points.length * pointsTaken(property)),
  });
  const curves = new Map<ScenePiece, Map<SceneProperty, Curve>>();
  for (const piece of pieces) {
    const asked = claims.get(piece);
    if (!asked) continue;
    const own = loops.get(piece);
    const seen = new Map<SceneProperty, Curve>();
    for (const property of [...changedKeys(piece.role), 'drawn'] satisfies SceneProperty[]) {
      const points = property === 'drawn' ? undefined : own?.points.get(property);
      const isDrawnWith = points !== undefined && DRAWN_WITH[property]?.some((other) => asked.has(other));
      const claim = asked.get(property) ?? (isDrawnWith ? { changes: [], passages: [] } : undefined);
      const rest = restOf(piece, property);
      if (!claim || rest === undefined) continue;
      const curve = layered({ rest, ...(own && points ? { loop: groundLoop(piece, property, points, fitPeriod(own.durationMs, totalMs), claim.changes) } : {}) }, claim.changes, claim.passages, totalMs);
      if (!points && isAlways(curve, rest)) continue;
      seen.set(property, curve);
    }
    curves.set(piece, seen);
  }
  const [firstOver] = leaveOverFiltered(curves, loops, pieces, totalMs);
  if (firstOver) notes.at([...(firstOver.path ?? []), 'blur'], sceneTexts().tooManyBlurs(BLURS_MAX));
  const tracks = [...curves].flatMap(([piece, seen]) => [...seen].map(([property, curve]): SceneTrack => ({ piece: piece.index, property, points: pointsOf(curve) })));

  const packets = packetStates(actions, definitions.packets ?? {}, start?.packets, (timed, name) => notes.missingPacket(timed, name));
  const boxes = pieces.flatMap(({ role, box }) => (role === 'node' || role === 'shape' ? [box] : []));
  const sent = tripsOf(actions, finder, packets, notes);
  const camera = cameraOf(actions, sent, finder, notes, { frame, totalMs, from: start?.camera });
  const caseData = datumTracks(actions, input.animate, start?.data, notes);
  const trips = withCards(sent, packets, { seenAt: (atMs) => viewAt({ camera, bounds: frame }, atMs), boxes, totalMs, ...(bodyTypes ? { bodyTypes } : {}) }).map((trip) => ({ ...trip, ...tripTags(caseData, trip) }));
  const { tags, contents: tagContents } = boxTags(caseData, finder);
  const cargo = cargoOf(pieces, packets, totalMs, notes);
  const bursts = burstsOf(actions, pieces, finder, definitions, (ms) => fitPeriod(ms, totalMs), notes);
  const ringed = new Set(bursts.flatMap(({ piece, ripple }) => (ripple === undefined || piece === undefined ? [] : [piece])));
  const moving = pieces.flatMap((piece): [ScenePiece, RangeOf, number][] => {
    const own = loops.get(piece);
    const seen = curves.get(piece);
    const around = ringed.has(piece.index) ? RING_ROOM : 0;
    if (!own && !seen && around === 0) return [];
    const range = (property: Parameters<RangeOf>[0]): ReturnType<RangeOf> => {
      const track = seen?.get(property);
      if (track) return rangeOf(track);
      const points = property === 'drawn' ? undefined : own?.points.get(property);
      const rest = restOf(piece, property);
      return points && rest !== undefined ? rangeOf(turnOf(points, 1, rest)) : undefined;
    };
    return [[piece, range, around]];
  });
  const data: SceneData = { rows: rowTracks(actions, start?.sets ?? given.sets ?? new Map(), steps, totalMs, notes), metrics: metricTracks(actions, start?.metrics ?? given.metrics ?? [], totalMs) };
  const contents: SceneContent[] = [...writtenContents(actions, finder, given.lang, notes, start), ...drawnContents(given, data, (id) => finder.of(id), start), ...tagContents];
  const scene: Scene = {
    preset,
    steps,
    totalMs,
    loop,
    tracks,
    loops: sharedLoops(loops, (piece) => new Set(curves.get(piece)?.keys()), totalMs),
    trips,
    cargo,
    pieces,
    bounds: boundsOf(frame, moving, [...trips, ...cargo], [...trips.flatMap(cardRoom), ...bursts.map(burstRoom)], tagRooms(tags)),
    warnings: notes.all,
    ...(camera ? { camera } : {}),
    ...(bursts.length > 0 ? { bursts } : {}),
    ...(contents.length > 0 ? { contents } : {}),
    ...(caseData.length > 0 ? { caseData } : {}),
    ...(tags.length > 0 ? { tags } : {}),
    ...(data.rows.length > 0 || data.metrics.length > 0 ? { data } : {}),
  };
  return { scene, actions, packets };
}
