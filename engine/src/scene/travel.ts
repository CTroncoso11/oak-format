import { CARRY_EVERY_MS, PACKETS_ON_SCREEN_MAX, TRIP_POINTS } from '../model/limits.js';
import { sceneTexts } from '../i18n/scene.js';
import type { PacketDefinition, SendAction } from '../model/scene/data.js';
import { fitPeriod, periodMs } from '../motion/own.js';
import { cardOf, type CardPlace } from './cards.js';
import type { PacketStates } from './packet-states.js';
import { legsOf, type FoundPiece, type PieceFinder } from './find.js';
import { wayOf, type Way } from './line.js';
import type { Notes } from './notes.js';
import type { TimedAction } from './schedule.js';
import type { SceneCargo, ScenePiece, ScenePoint, SceneTrip } from './types.js';

/* The packets: those that an action sends once, and those that always pass. */

/** One without a definition is a dot. */
const DOT: PacketDefinition = {};

const changesOf = (states: PacketStates, name: string, fromMs: number, toMs: number): Pick<SceneTrip, 'changes'> => {
  const changes = states.between(name, fromMs, toMs).map(({ atMs, packet }) => ({ atMs, packet }));
  return changes.length > 0 ? { changes } : {};
};

/** Through every connection of the path, and in a straight line from one to the next one; undefined when one of them is not there. */
function wayThrough(legs: readonly (FoundPiece | undefined)[]): Way | undefined {
  const points: ScenePoint[] = [];
  for (const found of legs) {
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
function onScreen<T extends SceneTrip>(trips: readonly T[], notes: Notes): T[] {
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

/** A packet that gets to its piece. */
export interface Arrival {
  /** What is written on it when it arrives. */
  label: string;
  from: string;
  piece: string;
  startMs: number;
  atMs: number;
}

export type NamedTrip = SceneTrip & { name: string };

/** The trips with the card of each one that has data to show. */
export function withCards(trips: readonly NamedTrip[], states: PacketStates, place: CardPlace): SceneTrip[] {
  const next = new Map<string, number>();
  return [...trips]
    .reverse()
    .map(({ name, ...trip }) => {
      const { startMs, durationMs, way } = trip;
      const card = cardOf({ name, startMs, arriveMs: startMs + durationMs, nextMs: next.get(name), way }, states, place);
      next.set(name, startMs);
      return { ...trip, ...(card ? { card } : {}) };
    })
    .reverse();
}

/** In the order in which they arrive. */
export function arrivalsOf(trips: readonly SceneTrip[], actions: readonly TimedAction[]): Arrival[] {
  const sent = new Map(actions.flatMap(({ action, step, path }) => (action.do === 'send' ? [[`${step} ${path.join('.')}`, action] as const] : [])));
  return trips
    .flatMap(({ step, action: path, packet, changes, startMs, durationMs }): Arrival[] => {
      const action = sent.get(`${step} ${path.join('.')}`);
      const [from, piece] = [action?.path[0], action?.path.at(-1)];
      if (!action || from === undefined || piece === undefined) return [];
      return [{ label: (changes?.at(-1)?.packet ?? packet).label ?? action.packet, from, piece, startMs, atMs: startMs + durationMs }];
    })
    .sort((a, b) => a.atMs - b.atMs);
}

export function tripsOf(actions: readonly TimedAction[], finder: PieceFinder, states: PacketStates, notes: Notes): NamedTrip[] {
  const ways = new Map<string, Way | undefined>();
  const sent = legsOf(actions, finder);
  const trips = actions.flatMap((timed): NamedTrip[] => {
    const { action, step, path: at, beginMs, overMs, everyMs } = timed;
    if (action.do !== 'send') return [];
    const packetAt = (atMs: number): PacketDefinition | undefined => states.at(action.packet, atMs)?.packet;
    if (!packetAt(beginMs)) notes.missingPacket(timed, action.packet);
    noteLostWay(timed, action, finder, notes);
    const legs = sent.get(timed) ?? [];
    const key = JSON.stringify([action.path, legs.map((leg) => leg?.piece.index)]);
    const way = ways.has(key) ? ways.get(key) : wayThrough(legs);
    ways.set(key, way);
    if (!way || overMs <= 0) return [];
    return Array.from({ length: notes.timesFor(timed, action.count ?? 1, TRIP_POINTS) }, (_, i) => {
      const startMs = beginMs + i * everyMs;
      return { name: action.packet, packet: packetAt(startMs) ?? DOT, ...changesOf(states, action.packet, startMs, startMs + overMs), startMs, durationMs: overMs, ease: action.ease ?? 'smooth', way, step, action: at };
    });
  });
  return onScreen(trips.sort((a, b) => a.startMs - b.startMs), notes);
}

export const carryEveryMs = ({ carry, everyMs = CARRY_EVERY_MS }: ScenePiece): number => (carry === undefined ? 0 : everyMs);

export function cargoOf(pieces: readonly ScenePiece[], states: PacketStates, totalMs: number, notes: Notes): SceneCargo[] {
  return pieces.flatMap((piece): SceneCargo[] => {
    if (piece.carry === undefined) return [];
    const packet = states.at(piece.carry, 0)?.packet;
    if (!packet) notes.missingPacket(piece, piece.carry);
    if (!piece.line) return [];
    return [{ piece: piece.index, packet: packet ?? DOT, ...changesOf(states, piece.carry, 0, totalMs), way: wayOf(piece.line), travelMs: periodMs({ motion: 'dot', speed: piece.speed ?? 'normal' }), everyMs: fitPeriod(carryEveryMs(piece), totalMs), travel: piece.travel ?? 'forward' }];
  });
}
