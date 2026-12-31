import { DATA_LIMITS, type TopicEvent, type TopicGroup } from '../types.js';
import { partitionOf } from './murmur2.js';

export type PlacedEvent = TopicEvent & { partition: number; offset: number; order: number };

export type TopicProblemCode =
  | 'badPartitions'
  | 'tooManyPartitions'
  | 'tooManyEvents'
  | 'tooManyGroups'
  | 'badPartition'
  | 'badOffset'
  | 'repeatedOffset'
  | 'smallerOffset'
  | 'duplicateGroup'
  | 'badPace'
  | 'badStop'
  | 'badBack'
  | 'badCommitted';

export interface TopicProblem {
  code: TopicProblemCode;
  path: (string | number)[];
}

export type TopicInput = {
  events: readonly TopicEvent[];
  partitions: number;
  groups?: readonly TopicGroup[];
};

const BATCH = 4;

export const positive = (n: number): boolean => Number.isInteger(n) && n > 0;
const isOffset = (n: number): boolean => Number.isInteger(n) && n >= 0;

function partitionFor(event: TopicEvent, partitions: number, keyless: number): number {
  if (event.partition !== undefined) return event.partition;
  if (event.key !== undefined) return partitionOf(event.key, partitions);
  return Math.floor(keyless / BATCH) % partitions;
}

export function placeEvents(events: readonly TopicEvent[], partitions: number): PlacedEvent[] {
  const count = positive(partitions) ? partitions : 1;
  const next = new Map<number, number>();
  let keyless = 0;
  return events.map((event, order) => {
    const derived = event.partition === undefined && event.key === undefined;
    const partition = partitionFor(event, count, keyless);
    if (derived) keyless += 1;
    const expected = next.get(partition) ?? 0;
    const offset = event.offset ?? expected;
    // A written offset that is wrong does not move the next one.
    if (event.offset === undefined) next.set(partition, expected + 1);
    else if (isOffset(offset) && offset >= expected) next.set(partition, offset + 1);
    return { ...event, partition, offset, order };
  });
}

const isList = (v: unknown): v is readonly TopicEvent[] => Array.isArray(v);

function partitionProblems(partitions: number): TopicProblem[] {
  if (!positive(partitions)) return [{ code: 'badPartitions', path: ['partitions'] }];
  return partitions > DATA_LIMITS.partitions ? [{ code: 'tooManyPartitions', path: ['partitions'] }] : [];
}

function eventLimits(events: readonly TopicEvent[]): TopicProblem[] {
  return events.length > DATA_LIMITS.events ? [{ code: 'tooManyEvents', path: ['events'] }] : [];
}

function eventProblems(events: readonly TopicEvent[], partitions: number): TopicProblem[] {
  if (!positive(partitions)) return [];
  const found: TopicProblem[] = [];
  const used = new Map<number, { offsets: Set<number>; highest: number }>();
  placeEvents(events, partitions).forEach(({ partition, offset, order }) => {
    const written = events[order];
    const path = ['events', order] as const;
    if (written?.partition !== undefined && !(isOffset(written.partition) && written.partition < partitions)) {
      found.push({ code: 'badPartition', path: [...path, 'partition'] });
    }
    const taken = used.get(partition) ?? { offsets: new Set<number>(), highest: -1 };
    used.set(partition, taken);
    if (!isOffset(offset)) {
      found.push({ code: 'badOffset', path: [...path, 'offset'] });
      return;
    }
    // Only a written offset can be at or under one before it: a derived one is always past them.
    if (taken.offsets.has(offset)) found.push({ code: 'repeatedOffset', path: [...path, 'offset'] });
    else if (offset < taken.highest) found.push({ code: 'smallerOffset', path: [...path, 'offset'] });
    taken.offsets.add(offset);
    taken.highest = Math.max(taken.highest, offset);
  });
  return found;
}

/** The offset after the last one of each partition. */
export function endOffsets(events: readonly PlacedEvent[], partitions: number): number[] {
  const ends = Array.from({ length: partitions }, () => 0);
  for (const { partition, offset } of events) {
    const end = ends[partition];
    if (end !== undefined && isOffset(offset)) ends[partition] = Math.max(end, offset + 1);
  }
  return ends;
}

function groupProblems(groups: readonly TopicGroup[], ends: readonly number[] | undefined): TopicProblem[] {
  const found: TopicProblem[] = [];
  if (groups.length > DATA_LIMITS.groups) found.push({ code: 'tooManyGroups', path: ['groups'] });
  const ids = new Set<string>();
  groups.forEach((group, i) => {
    const path = ['groups', i] as const;
    if (ids.has(group.id)) found.push({ code: 'duplicateGroup', path: [...path, 'id'] });
    ids.add(group.id);
    if (group.paceMs !== undefined && !isOffset(group.paceMs)) found.push({ code: 'badPace', path: [...path, 'paceMs'] });
    if (group.stopMs !== undefined && !isOffset(group.stopMs)) found.push({ code: 'badStop', path: [...path, 'stopMs'] });
    if (group.backMs !== undefined && (!isOffset(group.backMs) || (group.stopMs !== undefined && group.backMs < group.stopMs))) {
      found.push({ code: 'badBack', path: [...path, 'backMs'] });
    }
    if (group.committed !== undefined && !committedOk(group.committed, ends)) {
      found.push({ code: 'badCommitted', path: [...path, 'committed'] });
    }
  });
  return found;
}

/** One per partition, none past the end of its partition; without a good number of partitions only the values are checked. */
const committedOk = (committed: readonly number[], ends: readonly number[] | undefined): boolean =>
  committed.every(isOffset) && (ends === undefined || (committed.length === ends.length && committed.every((value, p) => value <= (ends[p] ?? 0))));

export function topicProblems(topic: TopicInput): TopicProblem[];
export function topicProblems(events: readonly TopicEvent[], partitions: number, groups?: readonly TopicGroup[]): TopicProblem[];
export function topicProblems(
  first: readonly TopicEvent[] | TopicInput,
  partitions = 1,
  groups: readonly TopicGroup[] = [],
): TopicProblem[] {
  const input: TopicInput = isList(first) ? { events: first, partitions, groups } : first;
  const counted = positive(input.partitions) && input.partitions <= DATA_LIMITS.partitions;
  const ends = counted ? endOffsets(placeEvents(input.events, input.partitions), input.partitions) : undefined;
  return [
    ...partitionProblems(input.partitions),
    ...eventLimits(input.events),
    ...eventProblems(input.events, input.partitions),
    ...groupProblems(input.groups ?? [], ends),
  ];
}
