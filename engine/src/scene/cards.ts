import { HIDDEN, isPrivateName } from '../model/data/private.js';
import { HTTP_METHODS, type PacketField } from '../model/data/types.js';
import type { PacketDefinition } from '../model/scene/data.js';
import type { MotionBox } from '../motion/types.js';
import { measure, type TextStyle } from '../text.js';
import type { PacketState } from './content/types.js';
import { packetBox } from './packet.js';
import type { PacketStates } from './packet-states.js';
import { CARD_MS, hasCard } from './timing.js';
import type { CardLine, CardLook, SceneCard, ScenePoint } from './types.js';

/* The data that a packet shows next to it: what is written, when, and on which side. */

export const CARD = { head: 24, line: 15, pad: 10, sign: 12, text: { size: 11, mono: true }, small: { size: 9.5, mono: true } } as const satisfies Record<string, number | TextStyle>;
const LETTERS_MAX = 30;
const GAP = 16;
/** To cover a box is worse than to go out of the drawing, whose frame grows. */
const COVERED = 3;
/** A card that would cover a box may go this much farther, over or under its packet, to leave it free with some air. */
const FAR_MAX = 80;
const AIR = 8;
/** To go farther costs less than to cover a box, and more than nothing: a card belongs beside its packet. */
const FAR = 0.5;
const NO_MARKS: PacketState['marks'] = new Map();
const JSON_TYPE = 'application/json';
const AUTHORIZED = /token|authorization/i;

/** Wide letters, as an emoji, take the room of two. */
const roomOf = (letter: string): number => ((letter.codePointAt(0) ?? 0) > 0x2e7f ? 2 : 1);

function cut(text: string): string {
  const letters = [...text];
  let used = 0;
  const end = letters.findIndex((letter) => (used += roomOf(letter)) > LETTERS_MAX);
  return end < 0 ? text : `${letters.slice(0, end - 1).join('')}…`;
}

const isCall = (title: string): boolean => HTTP_METHODS.some((method) => title.startsWith(`${method} `));

/** The content type of each body, by its name. */
type BodyTypes = ReadonlyMap<string, string>;
const NO_TYPES: BodyTypes = new Map();

/** Only what the packet says of itself: the type of what it carries, and that it has a token. */
function headersOf({ fields = [], body }: PacketDefinition, bodyTypes: BodyTypes): string[] {
  const type = (body === undefined ? undefined : bodyTypes.get(body)) ?? (fields.length > 0 ? JSON_TYPE : undefined);
  return [...(type === undefined ? [] : [`Content-Type: ${type}`]), ...(fields.some(({ name }) => AUTHORIZED.test(name)) ? [`Authorization: Bearer ${HIDDEN}`] : [])];
}

function fieldLine({ name, value, private: isPrivate }: PacketField, isLast: boolean, marks: PacketState['marks']): CardLine {
  const mark = marks.get(name);
  return { kind: 'field', text: cut(`${JSON.stringify(name)}: ${isPrivate || isPrivateName(name) ? HIDDEN : JSON.stringify(value)}${isLast ? '' : ','}`), ...(mark ? { mark } : {}) };
}

/** `gone`: the fields that the last change took away, which are seen once more, crossed out. */
export function cardLook({ packet, marks }: PacketState, gone: readonly PacketField[] = [], bodyTypes: BodyTypes = NO_TYPES): CardLook {
  const { label = '', fields = [], headers, color } = packet;
  const all = [...fields, ...gone];
  return {
    title: cut(label),
    ...(color === undefined ? {} : { color }),
    lines: [
      ...(headers && isCall(label) ? headersOf(packet, bodyTypes).map((text): CardLine => ({ kind: 'header', text })) : []),
      ...(all.length > 0 ? [{ kind: 'brace' as const, text: '{' }, ...all.map((field, i) => fieldLine(field, i === all.length - 1, marks)), { kind: 'brace' as const, text: '}' }] : []),
    ],
  };
}

function sizeOf({ title, lines }: CardLook): Size {
  const widths = lines.map(({ kind, text }) => (kind === 'field' ? CARD.sign : 0) + measure(text, kind === 'header' ? CARD.small : CARD.text));
  return { width: Math.ceil(Math.max(measure(title, CARD.text), ...widths) + CARD.pad * 2), height: CARD.head + (lines.length > 0 ? lines.length * CARD.line + CARD.pad : 0) };
}

const shared = (a: MotionBox, b: MotionBox): number => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

interface Size {
  width: number;
  height: number;
}

const cardAt = ({ x, y }: ScenePoint, side: ScenePoint, { width, height }: Size): MotionBox => ({ x: x + side.x, y: y + side.y, width, height });

/** The same side, as far over (-1) or under (1) the packet as the card needs to leave every box free; undefined when that is too far. */
function farther(side: ScenePoint, way: -1 | 1, size: Size, places: readonly ScenePoint[], boxes: readonly MotionBox[]): ScenePoint | undefined {
  let { y } = side;
  while (Math.abs(y - side.y) <= FAR_MAX) {
    const free = places.flatMap((place) => {
      const card = cardAt(place, { x: side.x, y }, size);
      return boxes.filter((box) => shared(card, box) > 0).map((box) => (way < 0 ? box.y - AIR - size.height : box.y + box.height + AIR) - place.y);
    });
    if (free.length === 0) return { x: side.x, y };
    y = way < 0 ? Math.min(...free) : Math.max(...free);
  }
  return undefined;
}

/** The side of the packet where the card covers the least and stays in what is seen, for all these places of the packet. */
function sideOf(size: Size, half: ScenePoint, places: readonly ScenePoint[], frame: MotionBox, boxes: readonly MotionBox[]): ScenePoint {
  const { width, height } = size;
  const [sideways, down] = [half.x + GAP, half.y + GAP];
  const sides: ScenePoint[] = [
    { x: sideways, y: -height / 2 },
    { x: -sideways - width, y: -height / 2 },
    { x: -width / 2, y: down },
    { x: -width / 2, y: -down - height },
    { x: sideways, y: down },
    { x: -sideways - width, y: down },
    { x: sideways, y: -down - height },
    { x: -sideways - width, y: -down - height },
  ];
  const cost = (side: ScenePoint): number =>
    places.reduce((sum, place) => {
      const card = cardAt(place, side, size);
      return sum + (width * height - shared(card, frame)) + boxes.reduce((covered, box) => covered + shared(card, box), 0) * COVERED;
    }, 0);
  const near = sides.map((side) => ({ side, cost: cost(side) }));
  const far = sides.slice(2).flatMap((from) => {
    const side = farther(from, from.y < 0 ? -1 : 1, size, places, boxes);
    return side ? [{ side, cost: cost(side) + Math.abs(side.y - from.y) * width * places.length * FAR }] : [];
  });
  return [...near, ...far].reduce((best, one) => (one.cost < best.cost - 1 ? one : best)).side;
}

/** What the cards of the packets may cover, and what they should not. */
export interface CardPlace {
  /** What the view shows at an instant. */
  seenAt: (atMs: number) => MotionBox;
  boxes: readonly MotionBox[];
  totalMs: number;
  bodyTypes?: BodyTypes;
}

export interface CardTrip {
  name: string;
  startMs: number;
  arriveMs: number;
  /** When the next packet of this name leaves. */
  nextMs: number | undefined;
  way: readonly ScenePoint[];
}

/** The card of one trip; undefined for a packet that has nothing to show. */
export function cardOf({ name, startMs, arriveMs, nextMs, way }: CardTrip, states: PacketStates, { seenAt, boxes, totalMs, bodyTypes }: CardPlace): SceneCard | undefined {
  const start = states.at(name, startMs);
  const isAlways = start?.packet.open === 'always';
  const lastMs = Math.min(totalMs, arriveMs + CARD_MS);
  const closeMs = isAlways && nextMs !== undefined ? Math.max(arriveMs, Math.min(lastMs, nextMs)) : lastMs;
  const openMs = isAlways ? startMs : arriveMs;
  const atOpen = states.at(name, openMs);
  if (!start || !atOpen || !hasCard(atOpen.packet) || closeMs <= openMs) return undefined;
  const changes = states.between(name, openMs, closeMs);
  // What it lost or won before this trip is not news any more; what changes when it arrives is.
  const isNews = !isAlways && atOpen !== start;
  const goneFrom = (before: PacketState, now: PacketState): PacketField[] => (before.packet.fields ?? []).filter((field) => now.marks.get(field.name) === 'gone');
  const looks = [
    { atMs: openMs, look: cardLook(isNews ? atOpen : { ...atOpen, marks: NO_MARKS }, isNews ? goneFrom(start, atOpen) : [], bodyTypes) },
    ...changes.map((change, i) => ({ atMs: change.atMs, look: cardLook(change, goneFrom(changes[i - 1] ?? atOpen, change), bodyTypes) })),
  ];
  const sizes = looks.map(({ look }) => sizeOf(look));
  const [width, height] = [Math.max(...sizes.map((size) => size.width)), Math.max(...sizes.map((size) => size.height))];
  const own = packetBox(start.packet);
  const [first, last, middle] = [way[0], way.at(-1), way[Math.floor(way.length / 2)]];
  const places = (isAlways ? [first, middle, last] : [last]).filter((point) => point !== undefined);
  return { ...sideOf({ width, height }, { x: own.width / 2, y: own.height / 2 }, places, seenAt(openMs), boxes), width, height, openMs, closeMs, looks };
}
