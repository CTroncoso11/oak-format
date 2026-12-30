import type { Box } from '../../render/geometry.js';
import { caseAnimate } from '../../model/data/case-data.js';
import { boxOfRow } from '../../model/data/endpoint-names.js';
import { PACKET_SIZE } from '../../model/limits.js';
import type { PacketDefinition } from '../../model/scene/data.js';
import type { ActionPath } from '../../model/scene/walk.js';
import { isObject } from '../../model/model.js';
import { motionTimeline } from '../../motion/apply.js';
import { motionGraph } from '../../motion/graph.js';
import { motionOptionsOf } from '../../motion/options.js';
import type { Timeline } from '../../motion/types.js';
import { compileRound } from '../../scene/compile.js';
import { legsOf, pieceFinder, type PieceFinder } from '../../scene/find.js';
import { packetBox } from '../../scene/packet.js';
import { momentsOf } from '../../scene/packets.js';
import type { TimedAction } from '../../scene/schedule.js';
import { readScene, scenariosIn, sceneSourceOf, tapsIn, type Scene, type SceneCargo, type SceneInput, type ScenePiece } from '../../scene/index.js';
import type { DiagramSpec, RenderedDiagram } from '../../types.js';
import { grownBox } from '../geometry.js';
import type { NodeItem } from '../types.js';
import type { Key, Mover, Shape } from './contact.js';

/* What a diagram plays, as its engine compiles it: its animation, each one of its cases and each one of its taps. */

export interface Round {
  /** The case or the tap; missing for the animation of the diagram. */
  scenario?: string;
  /** What holds its steps in the file. */
  path: readonly (string | number)[];
  timeline: Timeline | undefined;
  scene?: Scene;
  actions: readonly TimedAction[];
  finder: PieceFinder;
  /** Something in it never stops. */
  isEndless: boolean;
  /** It starts because a person asks for it. */
  isAsked: boolean;
  expect?: string | number;
}

const NO_FINDER = pieceFinder([]);
const TAP = 'tap:';

/** The place in the file of an action. */
export function pathOfAction({ path, scenario }: Round, step: number, at: ActionPath): (string | number)[] {
  const own = at.flatMap((i, level) => (level === 0 ? [i] : ['then', i]));
  return [...path, ...(scenario?.startsWith(TAP) ? [] : ['steps', step]), 'actions', ...own];
}

const isMoving = ({ trips, cargo, tracks, loops, bursts, contents }: Scene): boolean => trips.length + cargo.length + tracks.length + loops.length + (bursts?.length ?? 0) + (contents?.length ?? 0) > 0;

/** `only`: the names of the cases to look at, `initial` for the animation of the diagram and `tap:<piece>` for a tap. */
export function roundsOf(spec: DiagramSpec, drawn: RenderedDiagram, only?: readonly string[]): Round[] {
  const wants = (name: string): boolean => only === undefined || only.includes(name);
  const diagram = isObject(spec) ? spec : {};
  const source = sceneSourceOf(spec);
  const rounds: Round[] = [];
  let read: SceneInput | undefined;
  const input = (): SceneInput | undefined => (source ? (read ??= readScene(drawn.svg, source)) : undefined);
  const compiled = (given: SceneInput): Pick<Round, 'scene' | 'actions' | 'finder' | 'timeline'> => {
    const { scene, actions } = compileRound(given);
    return { scene, actions, finder: pieceFinder(scene.pieces), timeline: given.preset ? scene : undefined };
  };
  if (wants('initial')) {
    const options = motionOptionsOf(spec, { hover: false });
    const found = input();
    const graph = motionGraph(drawn.svg);
    const own = found ? compiled({ ...found, ...(options.preset ? { preset: options.preset } : {}) }) : { actions: [], finder: NO_FINDER, timeline: motionTimeline(drawn.svg, options) };
    const isEndless = graph.moving !== undefined || options.preset === 'pulse' || ('scene' in own && own.scene !== undefined && (own.scene.loops.length > 0 || own.scene.cargo.length > 0 || own.scene.bursts?.some(({ always }) => always) === true));
    const isPlayed = (own.timeline?.steps.length ?? 0) > 0;
    if (isEndless || isPlayed || ('scene' in own && own.scene !== undefined && isMoving(own.scene))) rounds.push({ path: ['animate'], isEndless, isAsked: false, ...own });
  }
  const placeOf = (key: string, name: string, id: string): number => {
    const list = (diagram as Record<string, unknown>)[key];
    return Array.isArray(list) ? list.findIndex((item) => isObject(item) && item[name] === id) : 0;
  };
  for (const scenario of scenariosIn(diagram)) {
    const { id, steps, expect } = scenario;
    const found = wants(id) ? input() : undefined;
    if (!found) continue;
    rounds.push({ scenario: id, path: ['scenarios', placeOf('scenarios', 'id', id)], isEndless: false, isAsked: true, ...(expect === undefined ? {} : { expect }), ...compiled({ ...found, preset: 'scene', animate: caseAnimate({ ...scenario, steps: [...steps] }) }) });
  }
  for (const { on, actions } of tapsIn(diagram)) {
    const found = wants(`${TAP}${on}`) ? input() : undefined;
    if (!found) continue;
    rounds.push({ scenario: `${TAP}${on}`, path: ['taps', placeOf('taps', 'on', on)], isEndless: false, isAsked: true, ...compiled({ ...found, preset: 'scene', animate: { loop: false, steps: [{ actions }] } }) });
  }
  return rounds;
}

/* ---------- Packets ---------- */

export interface Packet extends Mover {
  packet: PacketDefinition;
  /** What a person calls it: its text, or its name in the file. */
  name: string;
  /** The connections that it goes through, and the pieces that it goes to on purpose. */
  routes: readonly string[];
  own: ReadonlySet<string>;
  /** Its place in the file. */
  path?: readonly (string | number)[];
  /** The order in which they are painted: a bigger one is over a smaller one. */
  order: number;
  /** It always passes, and says nothing new. */
  isCargo: boolean;
  /** One that always passes is seen as much as its line. */
  opacity: number;
  /** Something happens when it arrives. */
  hasEffect: boolean;
}

/** The figure of a packet first, and then its text when it goes over it. */
export function shapesOf(packet: PacketDefinition): Shape[] {
  const box = packetBox(packet);
  const { size = PACKET_SIZE, shape = 'circle' } = packet;
  const hasTag = -box.y > size / 2 + 2;
  const width = shape === 'pill' ? box.width : size;
  const figure: Shape = shape === 'circle' ? { disc: size / 2 } : { box: { x: -width / 2, y: -size / 2, width, height: size } };
  return hasTag ? [figure, { box: { x: box.x, y: box.y, width: box.width, height: -box.y - size / 2 } }] : [figure];
}

/** The boxes that a packet comes out of, passes under or gets into. A frame is always below it. */
function ownOf(nodes: readonly NodeItem[], names: readonly string[], ends: readonly Key[]): Set<string> {
  const named = new Set(names.flatMap((name) => [name, boxOfRow(name)]));
  return new Set(nodes.filter((n) => n.kind !== 'frame' && (named.has(n.name) || [ends[0], ends.at(-1)].some((p) => p && isInside(p, grownBox(n.box, 3))))).map((n) => n.id));
}
const isInside = (p: Key, b: Box): boolean => p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height;

const routeOf = (piece: ScenePiece | undefined): string[] => (piece?.ref.in === 'edge' ? [`edge:${piece.ref.index}`] : []);

/** One journey of what always passes through a connection, from 0. */
function journeyOf({ way, travel, travelMs }: SceneCargo): Key[] {
  const forth = momentsOf(way, 'linear').map(({ time, x, y }) => ({ t: time * travelMs, x, y }));
  const back = forth.map(({ t, x, y }) => ({ t: travelMs - t, x, y })).reverse();
  if (travel === 'both') return [...forth, ...back.slice(1).map((k) => ({ ...k, t: k.t + travelMs }))];
  return travel === 'back' ? back : forth;
}

/** All the packets of a round, in the order in which they are painted. */
export function packetsOf(round: Round, nodes: readonly NodeItem[]): Packet[] {
  const { scene, actions, finder } = round;
  if (!scene) return [];
  const out: Packet[] = [];
  for (const cargo of scene.cargo) {
    const piece = finder.at(cargo.piece);
    const keys = journeyOf(cargo);
    out.push({
      shapes: shapesOf(cargo.packet),
      keys,
      packet: cargo.packet,
      name: cargo.packet.label ?? piece?.carry ?? '',
      routes: routeOf(piece),
      own: ownOf(nodes, [piece?.from, piece?.to].filter((n) => n !== undefined), keys),
      ...(piece?.path ? { path: piece.path } : {}),
      order: out.length,
      isCargo: true,
      opacity: typeof piece?.rest.opacity === 'number' ? piece.rest.opacity : 1,
      hasEffect: true,
    });
  }
  const legs = legsOf(actions, finder);
  const sent = new Map(actions.flatMap((timed) => (timed.action.do === 'send' ? [[`${timed.step} ${timed.path.join('.')}`, { timed, action: timed.action }] as const] : [])));
  // The same way with the same curve gives the same points, whatever the number of packets that take it.
  const ways = new Map<unknown, ReturnType<typeof momentsOf>>();
  const shapes = new Map<PacketDefinition, Shape[]>();
  const owns = new Map<unknown, Set<string>>();
  for (const trip of scene.trips) {
    const from = sent.get(`${trip.step} ${trip.action.join('.')}`);
    if (!from) continue;
    const { timed, action } = from;
    const moments = ways.get(timed) ?? momentsOf(trip.way, trip.ease);
    ways.set(timed, moments);
    const own = shapes.get(trip.packet) ?? shapesOf(trip.packet);
    shapes.set(trip.packet, own);
    const keys = moments.map(({ time, x, y }) => ({ t: trip.startMs + time * trip.durationMs, x, y }));
    const pieces = owns.get(timed) ?? ownOf(nodes, action.path, keys);
    owns.set(timed, pieces);
    out.push({
      shapes: own,
      keys,
      packet: trip.packet,
      name: trip.packet.label ?? action.packet,
      routes: (legs.get(timed) ?? []).flatMap((leg) => routeOf(leg?.piece)),
      own: pieces,
      path: pathOfAction(round, timed.step, timed.path),
      order: out.length,
      isCargo: false,
      opacity: 1,
      hasEffect: (action.then ?? []).length > 0,
    });
  }
  return out;
}
