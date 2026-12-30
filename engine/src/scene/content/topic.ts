import { OFF_OPACITY, chipId, chipText, eventId, groupId, lagCells, layoutOf, markId } from '../../render/topic.js';
import { isOldEvent, markX, momentOf, startMoment, stillMoment, topicTimeline, type GroupMoment, type TopicLane, type TopicLayout, type TopicLog } from '../../render/topic-layout.js';
import type { JsonObject } from '../../model/model.js';
import { objects } from '../../model/parts/common.js';
import type { Action, SetLook } from '../../model/scene/data.js';
import { topicProblems, type TopicTimeline } from '../../model/data/topic/index.js';
import { atPath } from '../../model/look/pieces.js';
import { isPlace } from '../places.js';
import { num, str } from '../../size/read.js';
import { langOf } from '../../size/node.js';
import { wordsIn } from '../../words.js';
import type { SceneSource, SourcePiece } from '../types.js';
import { animateIn } from './given.js';
import type { ContentSource, StartMetric } from './types.js';

/*
 * The movement of a topic, made of the actions that every scene has: the events fly from the producer to their place, the marks of
 * the groups go after them, and the numbers of the table follow. All of it is known before it starts, so any instant can be asked.
 */

const EVERY_MS = 620;
/** The most that the events take to arrive, and the most that all of it takes. */
const ARRIVE_MAX_MS = 20_000;
const PLAY_MAX_MS = 42_000;
const START_MS = 200;
const FLY_MS = 520;
const HOLD_MS = 2400;
/** Changes closer than this are seen as one. */
const TOGETHER_MS = 90;
const CHANGES_MAX = 120;
const MARK_MS = 180;
/** The metric that says which of its drawings a slot shows; what is drawn without movement is before the first one. */
const STEP = 'step';
const STILL = -1;

interface Play {
  spec: TopicLog;
  layout: TopicLayout;
  timeline: TopicTimeline;
  /** From the time of the log to the one of the round. */
  at: (ms: number) => number;
  /** The time of the log in which there is something new. */
  endMs: number;
}

const set = (on: string, look: SetLook, delayMs: number, overMs = 0, ease?: 'out'): Action => ({ do: 'set', on, look, delayMs, overMs, ...(ease ? { ease } : {}) });

/** One time for those that go together: the last of them. */
function gathered(times: readonly number[], apartMs: number): number[] {
  const out: number[] = [];
  let from = Number.NEGATIVE_INFINITY;
  for (const ms of [...new Set(times)].sort((a, b) => a - b)) {
    if (ms - from < apartMs && out.length > 0) out[out.length - 1] = ms;
    else {
      out.push(ms);
      from = ms;
    }
  }
  return out;
}

function playOf(spec: TopicLog): Play {
  const layout = layoutOf(spec);
  const count = layout.placed.length;
  const timeline = topicTimeline(spec, layout.placed, count > 0 ? Math.min(EVERY_MS, Math.round(ARRIVE_MAX_MS / count)) : EVERY_MS);
  const pauses = spec.groups.flatMap(({ stopMs, backMs }) => [stopMs, backMs].flatMap((ms) => (ms === undefined ? [] : [ms])));
  const endMs = Math.max(timeline.durationMs, ...pauses);
  const scale = Math.min(1, PLAY_MAX_MS / Math.max(1, endMs));
  return { spec, layout, timeline, endMs, at: (ms) => START_MS + FLY_MS + ms * scale };
}

function flights({ spec, layout: { lanes, producer }, timeline, at }: Play): Action[] {
  const arrivals = new Map(timeline.events.map((event) => [event.order, event.at]));
  const [cx, top] = [producer.x + producer.width / 2, producer.y];
  return lanes.flatMap(({ cards }) =>
    cards.flatMap(({ index, event, box }): Action[] => {
      if (isOldEvent(spec, event)) return [];
      const id = eventId(index);
      const landMs = at(arrivals.get(index) ?? 0);
      const from = { x: Math.round(cx - box.width / 2 - box.x), y: Math.round(top - box.y) };
      return [set(id, { ...from, opacity: 0 }, 0), set(id, { opacity: 1 }, landMs - FLY_MS, 80), set(id, { x: 0, y: 0 }, landMs - FLY_MS, FLY_MS, 'out')];
    }),
  );
}

/** The marks are drawn in the place of the still drawing: from there they go to where each one is at each time. */
function marks(play: Play, still: readonly GroupMoment[]): Action[] {
  const { spec, layout, timeline, at } = play;
  return layout.lanes.flatMap((lane) =>
    spec.groups.flatMap((group, i): Action[] => {
      const id = markId(i, lane.partition);
      const home = markX(lane, still[i]?.committed[lane.partition] ?? 0);
      const placeOf = ({ committed }: GroupMoment): number => Math.round((markX(lane, committed[lane.partition] ?? 0) - home) * 10) / 10;
      const start = startMoment(spec, layout.placed, i);
      const own = timeline.reads.filter((read) => read.group === group.id && read.partition === lane.partition).map((read) => read.at);
      const actions = [set(id, { x: placeOf(start), opacity: start.isOff ? OFF_OPACITY : 1 }, 0)];
      for (const ms of gathered(own, apart(play))) actions.push(set(id, { x: placeOf(momentOf(spec, timeline, i, ms)) }, at(ms), MARK_MS, 'out'));
      for (const ms of switches(group)) actions.push(set(id, { opacity: momentOf(spec, timeline, i, ms).isOff ? OFF_OPACITY : 1 }, at(ms), MARK_MS));
      return actions;
    }),
  );
}

const switches = ({ stopMs, backMs }: TopicLog['groups'][number]): number[] => [stopMs, backMs].flatMap((ms) => (ms === undefined || ms === 0 ? [] : [ms]));
const apart = ({ endMs }: Play): number => Math.max(TOGETHER_MS, endMs / CHANGES_MAX);

interface Changing {
  source: ContentSource;
  start: StartMetric;
  actions: Action[];
}

/** A slot that shows one drawing after another, each one at its time. */
function changing(piece: string, slot: string, still: string, start: string, times: readonly number[], at: Play['at'], draw: (ms: number) => string): Changing {
  const drawn: string[] = [];
  const actions: Action[] = [];
  const show = (svg: string, delayMs: number): void => {
    if (svg === drawn.at(-1)) return;
    drawn.push(svg);
    actions.push({ do: 'set', on: piece, metrics: { [STEP]: drawn.length - 1 }, delayMs, overMs: 0 });
  };
  // At 0 the slot has what is drawn without movement: its first change is one instant after it.
  show(start, 1);
  for (const ms of times) show(draw(ms), at(ms));
  return {
    source: { piece, slot, reads: { metrics: [STEP] }, isStillWhenCalm: true, draw: ({ metric }) => drawn[Math.round(metric(STEP) ?? STILL)] ?? still },
    start: { piece, name: STEP, value: STILL },
    actions,
  };
}

function rowsOf(play: Play, still: readonly GroupMoment[]): Changing[] {
  const { spec, layout, timeline, at } = play;
  const arrived = timeline.events.map((event) => event.at);
  return layout.rows.flatMap((row) => {
    const [group, moment] = [spec.groups[row.index], still[row.index]];
    if (!group || !moment) return [];
    const times = [...arrived, ...timeline.reads.filter((read) => read.group === group.id).map((read) => read.at), ...switches(group)];
    return [changing(groupId(row.index), 'lag', lagCells(layout, row, moment), lagCells(layout, row, startMoment(spec, layout.placed, row.index)), gathered(times, apart(play)), at, (ms) => lagCells(layout, row, momentOf(spec, timeline, row.index, ms)))];
  });
}

function chipsOf(play: Play): Changing[] {
  const { spec, layout, timeline, at } = play;
  const arrivals = new Map(timeline.events.map((event) => [event.order, event]));
  return layout.lanes.flatMap((lane: TopicLane) => {
    if (!lane.chip) return [];
    const older = lane.events.slice(0, lane.hidden).map((event) => ({ at: arrivals.get(event.order)?.at ?? 0, isOld: isOldEvent(spec, event) }));
    const times = gathered(older.flatMap((event) => (event.isOld ? [] : [event.at])), apart(play));
    const countAt = (ms: number): number => older.filter((event) => event.isOld || event.at <= ms).length;
    return [changing(chipId(lane.partition), 'more', chipText(lane, lane.hidden), chipText(lane, older.filter((event) => event.isOld).length), times, at, (ms) => chipText(lane, countAt(ms)))];
  });
}

const pieceOf = (id: string, look: SourcePiece['look'] = {}): SourcePiece => ({ ref: { in: 'node', id }, role: 'node', look });

const hasActions = ({ animate }: SceneSource): boolean => (animate.steps ?? []).some(({ actions = [] }) => actions.length > 0);

/** The log as it is written, without the schema, which the page of a person does not have; undefined when there is nothing to play or it is wrong. */
function readLog({ partitions = 1, events, groups }: JsonObject): TopicLog | undefined {
  const log: TopicLog = {
    partitions: num(partitions) ?? 0,
    events: objects(events).map(({ key, label, partition, offset }) => ({ key: str(key), label: str(label) ?? '', partition: num(partition), offset: num(offset) })),
    groups: objects(groups).map(({ id, title, paceMs, stopMs, backMs, committed }) => ({
      id: str(id) ?? '',
      title: str(title),
      paceMs: num(paceMs),
      stopMs: num(stopMs),
      backMs: num(backMs),
      ...(Array.isArray(committed) ? { committed: committed.filter((at) => typeof at === 'number') } : {}),
    })),
  };
  return log.events.length === 0 || topicProblems(log).length > 0 ? undefined : log;
}

/** Adds to the scene of a topic the movement of its log; a topic whose steps have actions of their own plays those. */
export function withTopicScene(diagram: JsonObject, source: SceneSource | undefined): SceneSource | undefined {
  if (diagram.type !== 'topic' || (source && hasActions(source))) return source;
  const spec = readLog(diagram);
  if (!spec) return source;
  return wordsIn(langOf(diagram), () => {
    const play = playOf(spec);
    const { layout, at, endMs } = play;
    const still = layout.rows.map(({ index }) => stillMoment(spec, topicTimeline(spec, layout.placed), index));
    const contents = [...rowsOf(play, still), ...chipsOf(play)];
    // What the look of a card or a group says goes with the piece that the log moves.
    const written = new Map((source?.pieces ?? []).map((piece) => [piece.ref.in === 'node' ? piece.ref.id : '', piece]));
    const logged = (id: string): SourcePiece => ({ ...pieceOf(id), ...written.get(atPath([id])), ref: { in: 'node', id } });
    const pieces = [
      ...layout.lanes.flatMap(({ cards, chip, partition }) => [
        ...cards.map(({ index }) => logged(eventId(index))),
        ...(chip ? [pieceOf(chipId(partition))] : []),
        ...still.map(({ isOff }, i) => pieceOf(markId(i, partition), isOff ? { opacity: OFF_OPACITY } : {})),
      ]),
      ...layout.rows.map(({ index }) => logged(groupId(index))),
    ];
    const actions = [...flights(play), ...marks(play, still), ...contents.flatMap((content) => content.actions)];
    const { steps: _steps, ...animate } = animateIn(diagram);
    return {
      pieces: [...(source?.pieces ?? []).filter(({ ref }) => ref.in !== 'node' || !isPlace(ref.id)), ...pieces],
      animate: { preset: 'scene', ...animate, steps: [{ actions, holdMs: Math.round(at(endMs) + HOLD_MS) }] },
      definitions: source?.definitions ?? {},
      data: {
        ...source?.data,
        lang: langOf(diagram),
        metrics: [...(source?.data?.metrics ?? []), ...contents.map(({ start }) => start)],
        sources: [...(source?.data?.sources ?? []), ...contents.map((content) => content.source)],
      },
    };
  });
}
