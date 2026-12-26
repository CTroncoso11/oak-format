import { CARRY_EVERY_MS, PACKETS_ON_SCREEN_MAX, TRIP_POINTS } from '../model/limits.js';
import { sceneTexts } from '../i18n/scene.js';
import type { PacketDefinition, SendAction } from '../model/scene/data.js';
import { fitPeriod, periodMs } from '../motion/own.js';
import type { SceneDefinitions } from '../specs/look.js';
import type { PieceFinder } from './find.js';
import { wayOf, type Way } from './line.js';
import type { Notes } from './notes.js';
import type { TimedAction } from './schedule.js';
import type { SceneCargo, ScenePiece, ScenePoint, SceneTrip } from './types.js';

/* The packets: those that an action sends once, and those that always pass. */

/** One without a definition is a dot. */
const DOT: PacketDefinition = {};

type Packets = NonNullable<SceneDefinitions['packets']>;
const packetIn = (packets: Packets, name: string): PacketDefinition | undefined => (Object.hasOwn(packets, name) ? packets[name] : undefined);

/** Through every connection of the path, and in a straight line from one to the next one; undefined when one of them is not there. */
function wayThrough(path: readonly string[], finder: PieceFinder): Way | undefined {
  const points: ScenePoint[] = [];
  for (const [i, to] of path.slice(1).entries()) {
    const found = finder.edge(path[i] ?? to, to);
    if (!found?.piece.line) return undefined;
    points.push(...(found.reversed ? [...found.piece.line].reverse() : found.piece.line));
  }
  return points.length > 1 ? wayOf(points) : undefined;
}

function noteLostWay(timed: TimedAction, { path }: SendAction, finder: PieceFinder, notes: Notes): void {
  path.forEach((to, i) => {
    const from = path[i - 1];
    if (!finder.of(to)) notes.lost(timed, ['path', i], to);
    else if (from !== undefined && finder.of(from) && !finder.edge(from, to)) notes.lost(timed, ['path', i], { from, to });
  });
}

/** Leaves out what does not fit at the same time on screen, always the last ones to leave. */
function onScreen(trips: readonly SceneTrip[], notes: Notes): SceneTrip[] {
  let active: number[] = [];
  let isFull = false;
  return trips.filter(({ startMs, durationMs, step, action }) => {
    active = active.filter((endMs) => endMs > startMs);
    if (active.length < PACKETS_ON_SCREEN_MAX) return active.push(startMs + durationMs) > 0;
    if (!isFull) notes.action(step, action, [], sceneTexts().tooManyOnScreen(PACKETS_ON_SCREEN_MAX));
    isFull = true;
    return false;
  });
}

export function tripsOf(actions: readonly TimedAction[], finder: PieceFinder, { packets = {} }: SceneDefinitions, notes: Notes): SceneTrip[] {
  const ways = new Map<string, Way | undefined>();
  const trips = actions.flatMap((timed): SceneTrip[] => {
    const { action, step, path: place, beginMs, overMs, everyMs } = timed;
    if (action.do !== 'send') return [];
    const packet = packetIn(packets, action.packet);
    if (!packet) notes.missingPacket(timed, action.packet);
    noteLostWay(timed, action, finder, notes);
    const key = JSON.stringify(action.path);
    const way = ways.has(key) ? ways.get(key) : wayThrough(action.path, finder);
    ways.set(key, way);
    if (!way || overMs <= 0) return [];
    return Array.from({ length: notes.timesFor(timed, action.count ?? 1, TRIP_POINTS) }, (_, i) => ({ packet: packet ?? DOT, startMs: beginMs + i * everyMs, durationMs: overMs, ease: action.ease ?? 'smooth', way, step, action: place }));
  });
  return onScreen(trips.sort((a, b) => a.startMs - b.startMs), notes);
}

export const carryEveryMs = ({ carry, everyMs = CARRY_EVERY_MS }: ScenePiece): number => (carry === undefined ? 0 : everyMs);

export function cargoOf(pieces: readonly ScenePiece[], { packets = {} }: SceneDefinitions, totalMs: number, notes: Notes): SceneCargo[] {
  return pieces.flatMap((piece): SceneCargo[] => {
    if (piece.carry === undefined) return [];
    const packet = packetIn(packets, piece.carry);
    if (!packet) notes.missingPacket(piece, piece.carry);
    if (!piece.line) return [];
    return [{ piece: piece.index, packet: packet ?? DOT, way: wayOf(piece.line), travelMs: periodMs({ motion: 'dot', speed: piece.speed ?? 'normal' }), everyMs: fitPeriod(carryEveryMs(piece), totalMs), travel: piece.travel ?? 'forward' }];
  });
}
