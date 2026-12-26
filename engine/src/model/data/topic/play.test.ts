import { describe, expect, it } from 'vitest';
import { placeEvents, type PlacedEvent } from './place.js';
import { playTopic } from './play.js';

const placed = (events: Parameters<typeof placeEvents>[0], partitions: number): PlacedEvent[] => placeEvents(events, partitions);

describe('playTopic', () => {
  it('reads one partition at the pace and reports committed, end and lag', () => {
    const events = placed([{ key: 'a', label: '0' }, { key: 'a', label: '1' }, { key: 'a', label: '2' }, { key: 'a', label: '3' }], 1);
    const timeline = playTopic({ events, partitions: 1, groups: [{ id: 'g', paceMs: 50 }], everyMs: 100 });
    expect(timeline.events.map((event) => event.at)).toEqual([0, 100, 200, 300]);
    expect(timeline.reads.map((read) => read.at)).toEqual([50, 150, 250, 350]);
    expect(timeline.durationMs).toBe(350);
    expect(timeline.stateAt(0)).toEqual({ g: [{ committed: 0, end: 1, lag: 1 }] });
    expect(timeline.stateAt(149).g?.[0]).toEqual({ committed: 1, end: 2, lag: 1 });
    expect(timeline.stateAt(150).g?.[0]).toEqual({ committed: 2, end: 2, lag: 0 });
    expect(timeline.stateAt(350).g?.[0]).toEqual({ committed: 4, end: 4, lag: 0 });
    expect(timeline.stateAt(1000).g?.[0]).toEqual({ committed: 4, end: 4, lag: 0 });
  });

  it('has one independent consumer per partition and sorts reads by time', () => {
    const events = placed(
      [
        { label: 'p0e0', partition: 0 },
        { label: 'p1e0', partition: 1 },
        { label: 'p0e1', partition: 0 },
        { label: 'p1e1', partition: 1 },
      ],
      2,
    );
    const timeline = playTopic({ events, partitions: 2, groups: [{ id: 'g', paceMs: 100 }], everyMs: 100 });
    expect(timeline.reads.map(({ partition, offset, at }) => [partition, offset, at])).toEqual([
      [0, 0, 100],
      [1, 0, 200],
      [0, 1, 300],
      [1, 1, 400],
    ]);
    expect(timeline.stateAt(250).g).toEqual([
      { committed: 1, end: 2, lag: 1 },
      { committed: 1, end: 1, lag: 0 },
    ]);
    expect(timeline.durationMs).toBe(400);
  });

  it('pauses with stopMs and continues from its committed offset at backMs', () => {
    const events = placed(
      [
        { label: '0', partition: 0 },
        { label: '1', partition: 0 },
        { label: '2', partition: 0 },
        { label: '3', partition: 0 },
        { label: '4', partition: 0 },
      ],
      1,
    );
    const timeline = playTopic({
      events,
      partitions: 1,
      groups: [{ id: 'g', paceMs: 50, stopMs: 150, backMs: 500 }],
      everyMs: 100,
    });
    expect(timeline.reads.map(({ offset, at }) => [offset, at])).toEqual([
      [0, 50],
      [1, 150],
      [2, 550],
      [3, 600],
      [4, 650],
    ]);
    expect(timeline.stateAt(300).g?.[0]).toEqual({ committed: 2, end: 4, lag: 2 });
    expect(timeline.stateAt(550).g?.[0]).toEqual({ committed: 3, end: 5, lag: 2 });
    expect(timeline.stateAt(650).g?.[0]).toEqual({ committed: 5, end: 5, lag: 0 });
    expect(timeline.durationMs).toBe(650);
  });

  it('reads only up to stopMs when there is no backMs and keeps the lag', () => {
    const events = placed([{ label: '0', partition: 0 }, { label: '1', partition: 0 }, { label: '2', partition: 0 }], 1);
    const timeline = playTopic({ events, partitions: 1, groups: [{ id: 'g', paceMs: 50, stopMs: 100 }], everyMs: 100 });
    expect(timeline.reads.map(({ offset, at }) => [offset, at])).toEqual([[0, 50]]);
    expect(timeline.stateAt(1000).g?.[0]).toEqual({ committed: 1, end: 3, lag: 2 });
  });

  it('starts from each group committed offset and never deletes events', () => {
    const events = placed([{ label: 'a', partition: 0 }, { label: 'b', partition: 0 }, { label: 'c', partition: 1 }], 2);
    const timeline = playTopic({
      events,
      partitions: 2,
      groups: [
        { id: 'atras', committed: [1, 0], paceMs: 100 },
        { id: 'al_dia', committed: [2, 1], paceMs: 100 },
      ],
      everyMs: 100,
    });
    expect(timeline.reads.map(({ group, partition, offset, at }) => [group, partition, offset, at])).toEqual([
      ['atras', 0, 1, 100],
      ['atras', 1, 0, 100],
    ]);
    expect(timeline.stateAt(0).atras).toEqual([
      { committed: 1, end: 2, lag: 1 },
      { committed: 0, end: 1, lag: 1 },
    ]);
    expect(timeline.stateAt(1000).al_dia).toEqual([
      { committed: 2, end: 2, lag: 0 },
      { committed: 1, end: 1, lag: 0 },
    ]);
    expect(timeline.events).toHaveLength(3);
    expect(events).toHaveLength(3);
    expect(timeline.durationMs).toBe(100);
  });

  it('handles group ids that are names of Object.prototype', () => {
    const events = placed([{ label: 'a', partition: 0 }], 1);
    const timeline = playTopic({
      events,
      partitions: 1,
      groups: [
        { id: '__proto__', paceMs: 10 },
        { id: 'constructor', paceMs: 10 },
      ],
      everyMs: 0,
    });
    expect(Object.hasOwn(timeline.stateAt(10), '__proto__')).toBe(true);
    expect(Object.hasOwn(timeline.stateAt(10), 'constructor')).toBe(true);
    expect(timeline.stateAt(10)['constructor']?.[0]).toEqual({ committed: 1, end: 1, lag: 0 });
    expect(timeline.readsByGroup['__proto__']).toHaveLength(1);
  });

  it('is deterministic and works with no events', () => {
    const events = placed([{ label: 'a', partition: 0 }, { label: 'b', partition: 1 }], 2);
    const input = { events, partitions: 2, groups: [{ id: 'g', paceMs: 30, stopMs: 10, backMs: 90 }], everyMs: 80 };
    const first = playTopic(input);
    const second = playTopic(input);
    expect(second.events).toEqual(first.events);
    expect(second.reads).toEqual(first.reads);
    expect(second.durationMs).toBe(first.durationMs);
    expect(second.stateAt(80)).toEqual(first.stateAt(80));
    const empty = playTopic({ events: [], partitions: 2, groups: [{ id: 'g' }], everyMs: 100 });
    expect(empty.durationMs).toBe(0);
    expect(empty.stateAt(0).g).toEqual([
      { committed: 0, end: 0, lag: 0 },
      { committed: 0, end: 0, lag: 0 },
    ]);
  });
});
