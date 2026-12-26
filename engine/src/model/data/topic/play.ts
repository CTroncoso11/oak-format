import { DATA_LIMITS, type TopicGroup } from '../types.js';
import { endOffsets, type PlacedEvent } from './place.js';

const DEFAULT_PACE_MS = 120;
const DEFAULT_EVERY_MS = 620;

export interface EventArrival extends PlacedEvent {
  at: number;
}

export interface EventRead extends PlacedEvent {
  group: string;
  at: number;
}

export interface PartitionState {
  committed: number;
  end: number;
  lag: number;
}

export type TopicState = Record<string, PartitionState[]>;

export interface TopicTimeline {
  /** When each event is in the log; those that a group has already read are there from the start. */
  events: EventArrival[];
  reads: EventRead[];
  readsByGroup: Record<string, EventRead[]>;
  durationMs: number;
  stateAt(ms: number): TopicState;
}

export interface PlayTopicInput {
  events: readonly PlacedEvent[];
  partitions: number;
  groups: readonly TopicGroup[];
  everyMs?: number;
}

const isCount = (n: number): boolean => Number.isInteger(n) && n > 0;
const nonNegative = (n: number): boolean => Number.isFinite(n) && n >= 0;

function paceOf(group: TopicGroup): number {
  return group.paceMs !== undefined && nonNegative(group.paceMs) ? group.paceMs : DEFAULT_PACE_MS;
}

/** The committed offset of a group, never past the end of the partition. */
function initialCommitted(group: TopicGroup, partition: number, end: number): number {
  const value = group.committed?.[partition];
  return value !== undefined && Number.isInteger(value) && value >= 0 ? Math.min(value, end) : 0;
}

type ReadPoint = { offset: number; at: number };

/** Events arrive in turn, except the ones that are under a committed offset. */
function arrivalsOf(events: readonly PlacedEvent[], groups: readonly TopicGroup[], everyMs: number): EventArrival[] {
  let turn = 0;
  return events.map((event) => {
    const old = groups.some((group) => event.offset < (group.committed?.[event.partition] ?? 0));
    return { ...event, at: old ? 0 : turn++ * everyMs };
  });
}

function stateFor(
  groups: readonly TopicGroup[],
  starts: readonly (readonly number[])[],
  log: ReadPoint[][][],
  arrivals: readonly EventArrival[],
  partitions: number,
  ms: number,
): TopicState {
  const time = Number.isNaN(ms) ? 0 : Math.max(0, ms);
  const ends = endOffsets(arrivals.filter((event) => event.at <= time), partitions);
  return Object.fromEntries(
    groups.map((group, gi) => [
      group.id,
      ends.map((end, p) => {
        let committed = starts[gi]?.[p] ?? 0;
        for (const read of log[gi]?.[p] ?? []) {
          if (read.at > time) break;
          committed = read.offset + 1;
        }
        return { committed, end, lag: end - committed };
      }),
    ]),
  );
}

export function playTopic(input: PlayTopicInput): TopicTimeline {
  const partitions = isCount(input.partitions) ? Math.min(input.partitions, DATA_LIMITS.partitions) : 1;
  const everyMs = input.everyMs !== undefined && nonNegative(input.everyMs) ? input.everyMs : DEFAULT_EVERY_MS;
  const inLog = input.events.filter(({ partition }) => Number.isInteger(partition) && partition >= 0 && partition < partitions);
  const arrivals = arrivalsOf([...inLog].sort((a, b) => a.order - b.order), input.groups, everyMs);
  const perPartition = Array.from({ length: partitions }, (_, p) =>
    arrivals.filter((event) => event.partition === p).sort((a, b) => a.offset - b.offset || a.order - b.order),
  );
  const ends = endOffsets(arrivals, partitions);

  const reads: EventRead[] = [];
  const starts: number[][] = [];
  const log: ReadPoint[][][] = [];
  input.groups.forEach((group) => {
    const pace = paceOf(group);
    const back = group.backMs !== undefined && nonNegative(group.backMs) ? group.backMs : undefined;
    // With only `back`, the group is off from the start until then.
    const stop = group.stopMs !== undefined && nonNegative(group.stopMs) ? group.stopMs : back === undefined ? undefined : 0;
    const groupStarts = Array.from({ length: partitions }, (_, p) => initialCommitted(group, p, ends[p] ?? 0));
    starts.push(groupStarts);
    const groupLog: ReadPoint[][] = Array.from({ length: partitions }, () => []);
    log.push(groupLog);
    perPartition.forEach((list, p) => {
      const start = groupStarts[p] ?? 0;
      let free = 0;
      for (const event of list) {
        if (event.offset < start) continue;
        let at = Math.max(event.at, free) + pace;
        if (stop !== undefined && at > stop) {
          if (back === undefined) break;
          if (back > stop) at = Math.max(event.at, free, back) + pace;
        }
        free = at;
        groupLog[p]?.push({ offset: event.offset, at });
        reads.push({ ...event, group: group.id, at });
      }
    });
  });

  const compareReads = (a: EventRead, b: EventRead): number =>
    a.at - b.at ||
    (a.group < b.group ? -1 : a.group > b.group ? 1 : 0) ||
    a.partition - b.partition ||
    a.offset - b.offset ||
    a.order - b.order;
  reads.sort(compareReads);

  const readsByGroup: Record<string, EventRead[]> = Object.fromEntries(input.groups.map((group) => [group.id, reads.filter((read) => read.group === group.id)]));

  const durationMs = [...arrivals, ...reads].reduce((max, item) => Math.max(max, item.at), 0);

  return {
    events: arrivals,
    reads,
    readsByGroup,
    durationMs,
    stateAt: (ms) => stateFor(input.groups, starts, log, arrivals, partitions, ms),
  };
}
