import { murmur2, placeEvents, playTopic, type PlacedEvent, type TopicTimeline } from '../model/data/topic/index.js';
import { endOffsets } from '../model/data/topic/place.js';
import type { TopicSpec } from '../specs/topic.js';
import { measure, type TextStyle } from '../text.js';
import { PALETTE_SIZE, ellipsize } from './chart-common.js';
import type { Box } from './geometry.js';

/** What a topic is drawn and played from. */
export type TopicLog = Pick<TopicSpec, 'partitions' | 'events' | 'groups'>;

/* Where each part of a topic goes. The still drawing and its movement read the same places. */

export const TOPIC_TEXT = {
  lane: { size: 13, weight: 800 },
  key: { size: 11, weight: 700 },
  label: { size: 10 },
  small: { size: 9.5 },
  group: { size: 10.5, weight: 600 },
  cell: { size: 11 },
  head: { size: 9.5, weight: 600 },
} satisfies Record<string, TextStyle>;

export const CARD_H = 34;
export const MARK_ROW = 14;
export const TABLE_ROW = 22;
const LANE_X = 44;
const LANE_PAD = 4;
const LANE_H = CARD_H + LANE_PAD * 2;
const OFFSETS_H = 14;
const LANE_GAP = 14;
const CARD_GAP = 6;
const CARD_W = { min: 46, max: 104 } as const;
const CARD_PAD = 8;
/** The widest row of events: an older one gives its place to "… N more". */
const LANE_MAX_W = 860;
const LANE_MIN_W = 300;
const CHIP_W = 62;
const NAME_MAX = 110;
const PRODUCER = { height: 30, gap: 22, min: 84 } as const;
const COLUMN_W = 38;
const LAG_W = 150;
/** What passes from the last event to the moment of the still drawing. */
const SETTLE_MS = 700;

export interface TopicCard {
  /** Its place in `events`. */
  index: number;
  event: PlacedEvent;
  box: Box;
  key: string | undefined;
  label: string;
  /** The colour of its key; none without a key. */
  color: number | undefined;
}

export interface TopicLane {
  partition: number;
  box: Box;
  /** All of its events, in the order of the log. */
  events: readonly PlacedEvent[];
  cards: readonly TopicCard[];
  /** How many older events are not drawn. */
  hidden: number;
  chip: Box | undefined;
}

export interface TopicRow {
  index: number;
  id: string;
  title: string;
  /** Its name, at the side of its marks. */
  short: string;
  box: Box;
}

export interface GroupMoment {
  committed: readonly number[];
  lags: readonly number[];
  lag: number;
  isOff: boolean;
}

export interface TopicLayout {
  width: number;
  height: number;
  producer: Box;
  lanes: readonly TopicLane[];
  rows: readonly TopicRow[];
  table: { x: number; y: number; width: number; columns: readonly number[]; lagX: number } | undefined;
  placed: readonly PlacedEvent[];
}

/** One colour for each key, the same one whatever comes after it. Two keys share one only when there are more keys than colours. */
export function keyColors(events: readonly { key?: string | undefined }[]): Map<string, number> {
  const colors = new Map<string, number>();
  const taken = new Set<number>();
  for (const { key } of events) {
    if (key === undefined || colors.has(key)) continue;
    let color = (murmur2(key) >>> 0) % PALETTE_SIZE;
    if (taken.size < PALETTE_SIZE) while (taken.has(color)) color = (color + 1) % PALETTE_SIZE;
    taken.add(color);
    colors.set(key, color);
  }
  return colors;
}

function cardWidth(events: readonly PlacedEvent[]): number {
  const widest = Math.max(0, ...events.map(({ key, label }) => Math.max(measure(key ?? '', TOPIC_TEXT.key), measure(label, TOPIC_TEXT.label))));
  return Math.ceil(Math.min(CARD_W.max, Math.max(CARD_W.min, widest + CARD_PAD * 2)));
}

export function topicLayout(spec: TopicLog, words: { producer: string; group: string }): TopicLayout {
  const { events, partitions, groups } = spec;
  const placed = placeEvents(events, partitions);
  const colors = keyColors(events);
  const cardW = cardWidth(placed);
  const slot = cardW + CARD_GAP;
  const names = groups.map(({ id, title }) => ({ id, title: title ?? id, short: ellipsize(title ?? id, NAME_MAX, TOPIC_TEXT.group) }));
  const tail = names.length > 0 ? Math.ceil(Math.max(...names.map(({ short }) => measure(short, TOPIC_TEXT.group)))) + 18 : LANE_PAD;
  const most = Math.max(1, Math.floor((LANE_MAX_W - LANE_X - CHIP_W - tail) / slot));
  const top = PRODUCER.height + PRODUCER.gap;
  const pitch = OFFSETS_H + LANE_H + groups.length * MARK_ROW + LANE_GAP;
  const text = (value: string, style: TextStyle): string => ellipsize(value, cardW - CARD_PAD, style);

  const rough = Array.from({ length: partitions }, (_, partition) => {
    const own = placed.filter((event) => event.partition === partition).sort((a, b) => a.offset - b.offset);
    const hidden = Math.max(0, own.length - most);
    const y = top + partition * pitch + OFFSETS_H;
    const start = LANE_X + LANE_PAD + (hidden > 0 ? CHIP_W : 0);
    const cards = own.slice(hidden).map(
      (event, i): TopicCard => ({
        index: event.order,
        event,
        box: { x: start + i * slot, y: y + LANE_PAD, width: cardW, height: CARD_H },
        key: event.key === undefined ? undefined : text(event.key, TOPIC_TEXT.key),
        label: text(event.label, TOPIC_TEXT.label),
        color: event.key === undefined ? undefined : colors.get(event.key),
      }),
    );
    return { partition, y, events: own, cards, hidden, end: start + cards.length * slot };
  });
  const right = Math.max(LANE_X + LANE_MIN_W, ...rough.map(({ end }) => end + tail));
  const lanes = rough.map(({ y, end: _end, ...lane }): TopicLane => ({
    ...lane,
    box: { x: LANE_X, y, width: right - LANE_X, height: LANE_H },
    chip: lane.hidden > 0 ? { x: LANE_X + LANE_PAD, y: y + LANE_PAD, width: CHIP_W - CARD_GAP, height: CARD_H } : undefined,
  }));

  const nameW = Math.max(60, Math.ceil(measure(words.group, TOPIC_TEXT.head)) + 14, ...names.map(({ short }) => Math.ceil(measure(short, TOPIC_TEXT.group)) + 26));
  const tableY = top + partitions * pitch;
  const tableW = nameW + partitions * COLUMN_W + LAG_W;
  const rows = names.map((name, index): TopicRow => ({ index, ...name, box: { x: LANE_X, y: tableY + TABLE_ROW * (index + 1), width: tableW, height: TABLE_ROW } }));
  const width = Math.max(right, groups.length > 0 ? LANE_X + tableW : 0);
  const producerW = Math.max(PRODUCER.min, Math.ceil(measure(words.producer, TOPIC_TEXT.group)) + 28);
  return {
    width,
    height: groups.length > 0 ? tableY + TABLE_ROW * (groups.length + 1) : tableY - LANE_GAP,
    producer: { x: (LANE_X + right - producerW) / 2, y: 0, width: producerW, height: PRODUCER.height },
    lanes,
    rows,
    table: groups.length > 0 ? { x: LANE_X, y: tableY, width: tableW, columns: Array.from({ length: partitions }, (_, p) => LANE_X + nameW + (p + 0.5) * COLUMN_W), lagX: LANE_X + nameW + partitions * COLUMN_W + 14 } : undefined,
    placed,
  };
}

/** Where the mark of a group is when the next event that it reads is `committed`. */
export function markX({ events, cards, hidden, chip, box }: TopicLane, committed: number): number {
  const next = events.findIndex(({ offset }) => offset >= committed);
  if (next >= hidden) return (cards[next - hidden]?.box.x ?? box.x) - 1;
  if (next >= 0) return (chip?.x ?? box.x) - 1;
  const last = cards.at(-1);
  return last ? last.box.x + last.box.width + CARD_GAP - 1 : box.x + LANE_PAD - 1;
}

export const markY = ({ box }: TopicLane, group: number): number => box.y + box.height + 3 + group * MARK_ROW;

type Group = TopicLog['groups'][number];

const isOffAt = ({ stopMs, backMs }: Group, ms: number): boolean => (stopMs !== undefined || backMs !== undefined) && ms >= (stopMs ?? 0) && (backMs === undefined || ms < backMs);

export const topicTimeline = ({ partitions, groups }: TopicLog, placed: readonly PlacedEvent[], everyMs?: number): TopicTimeline => playTopic({ events: placed, partitions, groups, ...(everyMs === undefined ? {} : { everyMs }) });

export function momentOf(spec: TopicLog, timeline: TopicTimeline, group: number, ms: number): GroupMoment {
  const own = spec.groups[group];
  const state = own && Object.hasOwn(timeline.readsByGroup, own.id) ? (timeline.stateAt(ms)[own.id] ?? []) : [];
  const lags = state.map(({ lag }) => lag);
  return { committed: state.map(({ committed }) => committed), lags, lag: lags.reduce((sum, lag) => sum + lag, 0), isOff: own !== undefined && isOffAt(own, ms) };
}

/** Already read by some group: it is in the log before anything arrives. */
export const isOldEvent = ({ groups }: TopicLog, { partition, offset }: Pick<PlacedEvent, 'partition' | 'offset'>): boolean => groups.some(({ committed }) => offset < (committed?.[partition] ?? 0));

const momentFrom = (ends: readonly number[], committed: readonly number[], isOff: boolean): GroupMoment => {
  const lags = ends.map((end, p) => end - (committed[p] ?? 0));
  return { committed, lags, lag: lags.reduce((sum, lag) => sum + lag, 0), isOff };
};

/** Before the first event arrives. */
export function startMoment(spec: TopicLog, placed: readonly PlacedEvent[], group: number): GroupMoment {
  const own = spec.groups[group];
  const ends = endOffsets(placed.filter((event) => isOldEvent(spec, event)), spec.partitions);
  return momentFrom(ends, ends.map((end, p) => Math.min(end, own?.committed?.[p] ?? 0)), own !== undefined && isOffAt(own, 0));
}

/** What the still drawing shows: the written `committed`, or how the group is a little after the last event arrives. */
export function stillMoment(spec: TopicLog, timeline: TopicTimeline, group: number): GroupMoment {
  const last = Math.max(0, ...timeline.events.map(({ at }) => at));
  const seen = momentOf(spec, timeline, group, last + SETTLE_MS);
  const written = spec.groups[group]?.committed;
  if (!written) return seen;
  const ends = seen.committed.map((committed, p) => committed + (seen.lags[p] ?? 0));
  return momentFrom(ends, ends.map((end, p) => Math.min(end, written[p] ?? 0)), seen.isOff);
}
