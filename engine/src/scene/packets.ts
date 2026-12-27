import type { Ease } from '../model/kinds.js';
import type { PacketDefinition } from '../model/scene/data.js';
import { groupOf, isElement, readMarkup, setAttribute, type MarkupElement } from '../motion/markup.js';
import type { SceneDefinitions } from '../specs/look.js';
import { easeAt } from './easing.js';
import { PLACE, type Channel } from './keyframes.js';
import type { Way } from './line.js';
import type { Moves } from './moves.js';
import { drawPacket, type PacketDrawing } from './packet.js';
import { cardGroup, windowChannel } from './card.js';
import type { Parts } from './parts.js';
import { placeAt } from './place.js';
import type { Sheet } from './sheet.js';
import { addTripTags } from './tags.js';
import type { Scene, SceneCargo, ScenePiece, ScenePoint, SceneTrip } from './types.js';

/*
 * The packets go in a layer between the lines and the boxes. Each one moves with `translate` through points of the drawn line, and not
 * with `offset-path`, which each browser turns into an image in its own way.
 */

const LAYER = 'oak-packets';
const CARDS = 'oak-cards';
/** Moments of a trip that are looked at, and how far from its true place a packet may be seen, in pixels. */
const MOMENTS = 160;
const NEAR = 0.3;
/** What follows a packet with a trail: how big and how visible each copy is. */
export const TRAIL: readonly { scale: number; opacity: number }[] = [
  { scale: 0.86, opacity: 0.4 },
  { scale: 0.72, opacity: 0.27 },
  { scale: 0.58, opacity: 0.17 },
  { scale: 0.44, opacity: 0.1 },
];
/** How long after the one before each copy goes. */
export const TRAIL_MS = 42;
/** The most of a trip that its trail takes. */
const TRAIL_SHARE = 0.25;

/** The part of a round that its first frame takes: the least that two frames are apart. */
const FIRST_FRAME = PLACE / 100;

const hundredths = (value: number): number => Math.round(value * 100) / 100 || 0;

interface Moment extends ScenePoint {
  /** Part of the time of the trip, from 0 to 1. */
  time: number;
}

/** The fewest moments that keep every other one near its place when the packet goes in a straight line between them. */
function thinned(moments: readonly Moment[]): Moment[] {
  const [first, last] = [moments[0], moments.at(-1)];
  if (!first || !last || moments.length < 3) return [...moments];
  let worst = 0;
  let far = 0;
  moments.forEach(({ time, x, y }, i) => {
    const share = (time - first.time) / (last.time - first.time);
    const off = Math.hypot(first.x + (last.x - first.x) * share - x, first.y + (last.y - first.y) * share - y);
    if (off > far) [worst, far] = [i, off];
  });
  if (far <= NEAR) return [first, last];
  return [...thinned(moments.slice(0, worst + 1)), ...thinned(moments.slice(worst)).slice(1)];
}

export function momentsOf(way: Way, ease: Ease): Moment[] {
  return thinned(
    Array.from({ length: MOMENTS + 1 }, (_, i) => {
      const time = i / MOMENTS;
      return { time, ...placeAt(way, easeAt(ease, time)) };
    }),
  );
}

const placed = ({ x, y }: ScenePoint): string => `translate:${hundredths(x)}px ${hundredths(y)}px`;

/** The first part of a trip, for one that ends before it arrives. */
function cutAt(moments: readonly Moment[], part: number): readonly Moment[] {
  const next = moments.findIndex(({ time }) => time >= part);
  const [a, b] = [moments[next - 1], moments[next]];
  if (part >= 1 || !a || !b) return moments;
  const share = (part - a.time) / (b.time - a.time);
  return [...moments.slice(0, next), { time: part, x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share }].map(({ time, x, y }) => ({ time: time / part, x, y }));
}

/** One trip that starts at the first moment of its round and is not seen in the rest of it. `isLast`: nothing comes after its round, so it goes at its end too. */
function tripChannels(moments: readonly Moment[], tripMs: number, totalMs: number, delayMs: number, isLast: boolean): Channel[] {
  const points: Channel['points'] = moments.map(({ time, ...at }) => ({ atMs: time * tripMs, value: placed(at), ease: 'linear' }));
  // Before its delay ends an animation shows its first frame, so that one is hidden, alone.
  const seen: Channel['points'] = [
    { atMs: 0, value: 'opacity:0' },
    { atMs: totalMs * FIRST_FRAME, value: 'opacity:1', ease: 'jump' },
    { atMs: tripMs, value: 'opacity:1', ease: 'linear' },
    ...(tripMs < totalMs || isLast ? ([{ atMs: tripMs, value: 'opacity:0', ease: 'jump' }] as const) : []),
  ];
  return [points, seen].map((own) => ({ points: own, totalMs, delayMs }));
}

const elementsOf = (markup: string): MarkupElement[] => readMarkup(markup).children.filter(isElement);

/** Hidden until its rules show it, so nothing of it is in the still image. */
function hidden(children: MarkupElement[]): MarkupElement {
  const el = groupOf('oak-packet', children);
  setAttribute(el, 'opacity', '0');
  return el;
}

function ghost(figure: string, { scale, opacity }: (typeof TRAIL)[number]): MarkupElement {
  const [el] = elementsOf(`<g opacity="${opacity}" transform="scale(${scale})">${figure}</g>`);
  return el ?? groupOf('', []);
}

interface Travel {
  drawing: PacketDrawing;
  /** What it looks like later, each one from its instant of the round. */
  later?: readonly { atMs: number; drawing: PacketDrawing }[];
  roundMs: number;
  trail: boolean;
  moments: readonly Moment[];
  tripMs: number;
  totalMs: number;
  delayMs: number;
  /** It is on its way when the round starts, and it goes on when it ends. */
  always: boolean;
  /** The round starts again. */
  loop: boolean;
}

/** When something that follows a packet passes. What would still be on its way when the round ends is not seen in the next one, which starts from nothing; what always passes is already there. */
function later({ moments, tripMs, totalMs, delayMs, always, loop }: Travel, laterMs: number): Parameters<typeof tripChannels> {
  const startMs = delayMs + laterMs;
  if (always) return [moments, tripMs, totalMs, startMs > 0 ? startMs - totalMs : startMs, false];
  const seenMs = Math.min(tripMs, totalMs - startMs);
  return [cutAt(moments, seenMs / tripMs), seenMs, totalMs, startMs, !loop];
}

/** The packet, with what it is after each `data` of its way. */
function wholes(sheet: Sheet, { drawing, later: changes = [], roundMs }: Travel): MarkupElement[] {
  if (changes.length === 0) return elementsOf(drawing.whole);
  return [{ atMs: 0, drawing }, ...changes].map(({ atMs, drawing: seen }, i) => {
    const el = groupOf('oak-packet-look', elementsOf(seen.whole));
    if (i > 0) setAttribute(el, 'opacity', '0');
    sheet.run([el], windowChannel(atMs, changes[i]?.atMs, roundMs));
    return el;
  });
}

/** The packet and what follows it, the last ones first so the packet is over them. */
function travel(sheet: Sheet, trip: Travel): MarkupElement[] {
  const { drawing, trail, tripMs, always } = trip;
  const gapMs = Math.min(TRAIL_MS, (tripMs * TRAIL_SHARE) / TRAIL.length);
  const runs = [...(trail ? TRAIL.map((look, i) => ({ el: hidden([ghost(drawing.figure, look)]), laterMs: gapMs * (i + 1) })).reverse() : []), { el: hidden(wholes(sheet, trip)), laterMs: 0 }];
  for (const { el, laterMs } of runs) sheet.rules.add(el, tripChannels(...later(trip, laterMs)), always);
  return runs.map(({ el }) => el);
}

/** Drawings and ways are the same for many packets. */
class Travels {
  private readonly drawings = new Map<PacketDefinition, PacketDrawing>();
  private readonly moments = new Map<Way, Map<string, readonly Moment[]>>();

  constructor(private readonly icons: SceneDefinitions['icons']) {}

  drawing(packet: PacketDefinition): PacketDrawing {
    const known = this.drawings.get(packet) ?? drawPacket(packet, this.icons);
    this.drawings.set(packet, known);
    return known;
  }

  later({ changes = [] }: { changes?: SceneTrip['changes'] | undefined }): NonNullable<Travel['later']> {
    return changes.map(({ atMs, packet }) => ({ atMs, drawing: this.drawing(packet) }));
  }

  through(way: Way, ease: Ease): readonly Moment[] {
    const own = this.moments.get(way) ?? new Map<string, readonly Moment[]>();
    this.moments.set(way, own);
    const known = own.get(String(ease)) ?? momentsOf(way, ease);
    own.set(String(ease), known);
    return known;
  }
}

const turned = (moments: readonly Moment[]): Moment[] => moments.map(({ time, x, y }) => ({ time: 1 - time, x, y })).reverse();

/** Where the packets of a connection go in one journey, which starts and ends in a box. */
function journeyOf(moments: readonly Moment[], travel: SceneCargo['travel']): readonly Moment[] {
  if (travel === 'forward') return moments;
  if (travel === 'back') return turned(moments);
  const half = (list: readonly Moment[], from: number): Moment[] => list.map(({ time, x, y }) => ({ time: from + time / 2, x, y }));
  return [...half(moments, 0), ...half(turned(moments), 0.5).slice(1)];
}

function cargoGroup(sheet: Sheet, travels: Travels, cargo: SceneCargo, piece: ScenePiece | undefined, moves: Moves | undefined, roundMs: number): MarkupElement {
  const { packet, way, travelMs, everyMs } = cargo;
  const tripMs = cargo.travel === 'both' ? travelMs * 2 : travelMs;
  const many = Math.max(1, Math.ceil(tripMs / everyMs));
  const moments = journeyOf(travels.through(way, 'linear'), cargo.travel);
  const ghosts = packet.trail === true;
  const children = Array.from({ length: many }, (_, i) =>
    travel(sheet, { drawing: travels.drawing(packet), later: travels.later(cargo), roundMs, trail: ghosts, moments, tripMs, totalMs: many * everyMs, delayMs: -i * everyMs, always: true, loop: true }),
  ).flat();
  const group = groupOf('oak-cargo', children);
  if (piece?.ref.in === 'edge') setAttribute(group, 'data-index', String(piece.ref.index));
  const opacity = moves?.get('opacity');
  const rest = piece?.rest.opacity;
  if (!opacity && (rest === undefined || rest === 1)) return group;
  const own = groupOf('oak-own', group.children.filter(isElement));
  group.children = [own];
  if (rest !== undefined && rest !== 1) setAttribute(own, 'opacity', String(rest));
  sheet.play([own], opacity, (value) => `opacity:${String(value)}`);
  return group;
}

const tripMarkup = (sheet: Sheet, travels: Travels, { packet, changes, startMs, durationMs, ease, way }: SceneTrip, { totalMs, loop }: Pick<Scene, 'totalMs' | 'loop'>): MarkupElement[] =>
  travel(sheet, { drawing: travels.drawing(packet), later: travels.later({ changes }), roundMs: totalMs, trail: packet.trail === true, moments: travels.through(way, ease), tripMs: durationMs, totalMs, delayMs: startMs, always: false, loop });

/** Puts the packets of a scene over the lines and under the boxes. */
export function addPackets(sheet: Sheet, parts: Parts, scene: Scene, moves: ReadonlyMap<number, Moves>, icons: SceneDefinitions['icons']): void {
  const { trips, cargo, pieces } = scene;
  if (trips.length === 0 && cargo.length === 0) return;
  const travels = new Travels(icons);
  const byIndex = new Map(pieces.map((piece) => [piece.index, piece]));
  const layer = groupOf(LAYER, [
    ...cargo.map((one) => cargoGroup(sheet, travels, one, byIndex.get(one.piece), moves.get(one.piece), scene.totalMs)),
    ...trips.flatMap((trip) => tripMarkup(sheet, travels, trip, scene)),
  ]);
  const { parent, line } = parts.lastLine ?? { parent: parts.svg, line: undefined };
  const at = line ? parent.children.indexOf(line) + 1 : parent.children.length;
  parent.children.splice(at, 0, layer);
  const moveOf = ({ way, ease, startMs, durationMs }: SceneTrip): Channel => ({ points: travels.through(way, ease).map(({ time, ...at }) => ({ atMs: startMs + time * durationMs, value: placed(at), ease: 'linear' })), totalMs: scene.totalMs });
  const cards = trips.flatMap((trip) => (trip.card ? [cardGroup(sheet, trip.card, moveOf(trip), scene.totalMs)] : []));
  // Over the boxes: they have to be read.
  if (cards.length > 0) parts.svg.children.push(groupOf(CARDS, cards));
  addTripTags(sheet, parts.svg, scene, moveOf);
}
