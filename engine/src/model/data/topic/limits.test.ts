import { describe, expect, it } from 'vitest';
import { murmur2Bytes, partitionOf } from './murmur2.js';
import { placeEvents, topicProblems } from './place.js';
import { playTopic } from './play.js';
import type { TopicEvent } from '../types.js';

const codes = (...args: Parameters<typeof topicProblems>): string[] => topicProblems(...args).map(({ code }) => code);

describe('hard cases of a topic', () => {
  it('hashes every tail length and high bytes as the Java client does with signed bytes', () => {
    const hashes = [1, 2, 3, 4, 5, 6, 7].map((length) => murmur2Bytes(new Uint8Array(length).fill(0xff)));
    expect(new Set(hashes).size).toBe(7);
    expect(hashes.every((hash) => Number.isInteger(hash) && hash >= -(2 ** 31) && hash < 2 ** 31)).toBe(true);
    expect(partitionOf('', 12)).toBeLessThan(12);
    expect(partitionOf('a', -3)).toBe(0);
    expect(partitionOf('a', 2.5)).toBe(0);
  });

  it('does not let a wrong written offset move the next one', () => {
    const events: TopicEvent[] = [{ label: 'a', offset: 1.5 }, { label: 'b', offset: -4 }, { label: 'c' }, { label: 'd', offset: NaN }];
    expect(placeEvents(events, 1).map(({ offset }) => offset)[2]).toBe(0);
    expect(codes(events, 1)).toEqual(['badOffset', 'badOffset', 'badOffset']);
  });

  it('refuses negative partitions, committed offsets past the end and negative times', () => {
    expect(codes([{ label: 'a', partition: -1 }], 2)).toEqual(['badPartition']);
    const two: TopicEvent[] = [{ label: 'a', partition: 0 }, { label: 'b', partition: 0 }];
    expect(codes(two, 2, [{ id: 'g', committed: [2, 0] }])).toEqual([]);
    expect(codes(two, 2, [{ id: 'g', committed: [3, 0] }])).toEqual(['badCommitted']);
    expect(codes(two, 2, [{ id: 'g', committed: [-1, 0] }])).toEqual(['badCommitted']);
    expect(codes([], 2, [{ id: 'g', paceMs: -5, backMs: -1 }])).toEqual(['badPace', 'badBack']);
  });

  it('never has a negative lag', () => {
    const events = placeEvents([{ label: 'a', partition: 0 }, { label: 'b', partition: 0 }, { label: 'c', partition: 0 }], 1);
    const timeline = playTopic({ events, partitions: 1, groups: [{ id: 'old', committed: [2] }, { id: 'far', committed: [99] }], everyMs: 100 });
    expect(timeline.events.map(({ at }) => at)).toEqual([0, 0, 0]);
    for (const ms of [-1, 0, 50, 1000, Infinity, NaN]) {
      expect(Object.values(timeline.stateAt(ms)).flat().every(({ lag }) => lag >= 0)).toBe(true);
    }
    expect(timeline.stateAt(Infinity).old).toEqual([{ committed: 3, end: 3, lag: 0 }]);
  });

  it('keeps a group with only backMs off until then', () => {
    const events = placeEvents([{ label: 'a', partition: 0 }], 1);
    const timeline = playTopic({ events, partitions: 1, groups: [{ id: 'g', paceMs: 10, backMs: 500 }], everyMs: 100 });
    expect(timeline.reads.map(({ at }) => at)).toEqual([510]);
  });

  it('does not build more partitions than a topic can have', () => {
    const timeline = playTopic({ events: [], partitions: 1e9, groups: [{ id: '__proto__' }], everyMs: -1 });
    expect(Object.values(timeline.stateAt(0))[0]).toHaveLength(12);
  });
});
