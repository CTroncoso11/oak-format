import { describe, expect, it } from 'vitest';
import { partitionOf } from './murmur2.js';
import { placeEvents, topicProblems } from './place.js';
import type { TopicEvent } from '../types.js';

describe('placeEvents', () => {
  it('keeps a written partition, then uses the key, then batches keyless events by four', () => {
    const events: TopicEvent[] = [
      { label: 'escrito', key: 'Ana', partition: 2 },
      { label: 'ana', key: 'Ana' },
      { label: 'k0' },
      { label: 'k1' },
      { label: 'k2' },
      { label: 'k3' },
      { label: 'k4' },
      { label: 'k5' },
      { label: 'k6' },
      { label: 'k7' },
      { label: 'k8' },
    ];
    const placed = placeEvents(events, 3);
    expect(placed.map((event) => event.order)).toEqual(events.map((_, i) => i));
    expect(placed[0]?.partition).toBe(2);
    expect(placed[1]?.partition).toBe(partitionOf('Ana', 3));
    expect(placed.slice(2, 6).map((event) => event.partition)).toEqual([0, 0, 0, 0]);
    expect(placed.slice(6, 10).map((event) => event.partition)).toEqual([1, 1, 1, 1]);
    expect(placed[10]?.partition).toBe(2);
  });

  it('grows offsets in each partition and lets a written offset move the next one on', () => {
    const placed = placeEvents(
      [
        { label: 'a', partition: 0 },
        { label: 'b', partition: 1 },
        { label: 'c', partition: 0, offset: 5 },
        { label: 'd', partition: 0 },
        { label: 'e', partition: 1, offset: 0 },
      ],
      2,
    );
    expect(placed.map(({ partition, offset }) => [partition, offset])).toEqual([
      [0, 0],
      [1, 0],
      [0, 5],
      [0, 6],
      [1, 0],
    ]);
  });

  it('is deterministic for the same input', () => {
    const events: TopicEvent[] = Array.from({ length: 13 }, (_, i) => ({ label: `e${i}` }));
    expect(placeEvents(events, 3)).toEqual(placeEvents(events, 3));
  });

  it('works with names of Object.prototype as keys', () => {
    const placed = placeEvents([{ label: 'a', key: '__proto__' }, { label: 'b', key: 'constructor' }], 4);
    expect(placed[0]?.partition).toBe(partitionOf('__proto__', 4));
    expect(placed[1]?.partition).toBe(partitionOf('constructor', 4));
  });
});

describe('topicProblems', () => {
  it('accepts a well-formed topic', () => {
    expect(
      topicProblems(
        [
          { label: 'a', partition: 0, offset: 0 },
          { label: 'b', partition: 0, offset: 1 },
        ],
        2,
        [{ id: 'g', paceMs: 120, stopMs: 10, backMs: 20, committed: [1, 0] }],
      ),
    ).toEqual([]);
  });

  it('reports repeated and smaller offsets with exact paths', () => {
    const events: TopicEvent[] = [
      { label: 'a', partition: 0, offset: 2 },
      { label: 'b', partition: 0, offset: 1 },
      { label: 'c', partition: 0, offset: 1 },
      { label: 'd', partition: 0, offset: 3 },
    ];
    expect(topicProblems(events, 1)).toEqual([
      { code: 'smallerOffset', path: ['events', 1, 'offset'] },
      { code: 'repeatedOffset', path: ['events', 2, 'offset'] },
    ]);
  });

  it('reports a written offset repeated after a derived one', () => {
    const events: TopicEvent[] = [
      { label: 'a', partition: 0 },
      { label: 'b', partition: 0, offset: 0 },
    ];
    expect(topicProblems(events, 1)).toEqual([{ code: 'repeatedOffset', path: ['events', 1, 'offset'] }]);
  });

  it('reports bad partitions, offsets and group fields', () => {
    const found = topicProblems(
      [{ label: 'a', partition: 3 }, { label: 'b', partition: 0, offset: -1 }],
      2,
      [
        { id: 'g', paceMs: 0, stopMs: -1, backMs: 2.5, committed: [0] },
        { id: 'g' },
      ],
    );
    expect(found).toEqual([
      { code: 'badPartition', path: ['events', 0, 'partition'] },
      { code: 'badOffset', path: ['events', 1, 'offset'] },
      { code: 'badStop', path: ['groups', 0, 'stopMs'] },
      { code: 'badBack', path: ['groups', 0, 'backMs'] },
      { code: 'badCommitted', path: ['groups', 0, 'committed'] },
      { code: 'duplicateGroup', path: ['groups', 1, 'id'] },
    ]);
  });

  it('tells a smaller offset from the highest one of its partition, not from the last one', () => {
    const at = (offset: number, partition = 0): TopicEvent => ({ label: 'e', partition, offset });
    expect(topicProblems([at(5), at(2), at(4), at(5), at(1, 1), at(6)], 2)).toEqual([
      { code: 'smallerOffset', path: ['events', 1, 'offset'] },
      { code: 'smallerOffset', path: ['events', 2, 'offset'] },
      { code: 'repeatedOffset', path: ['events', 3, 'offset'] },
    ]);
  });

  it('accepts a topic object and enforces the limits', () => {
    const events: TopicEvent[] = Array.from({ length: 201 }, (_, i) => ({ label: `e${i}` }));
    const codes = topicProblems({ events, partitions: 13, groups: Array.from({ length: 7 }, (_, i) => ({ id: `g${i}` })) }).map((p) => p.code);
    expect(codes).toEqual(['tooManyPartitions', 'tooManyEvents', 'tooManyGroups']);
    expect(topicProblems({ events: [], partitions: 0 })).toEqual([{ code: 'badPartitions', path: ['partitions'] }]);
    expect(topicProblems({ events: [], partitions: 3, groups: [{ id: 'g', stopMs: 20, backMs: 10 }] })).toEqual([
      { code: 'badBack', path: ['groups', 0, 'backMs'] },
    ]);
  });
});
