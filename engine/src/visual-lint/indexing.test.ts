import { describe, expect, it } from 'vitest';
import type { Box } from '../render/geometry.js';
import { Index, pairs } from './indexing.js';
import { numbersFrom } from './testing.js';

interface Thing {
  id: string;
  box: Box;
}

const things = (seed: number, count: number): Thing[] => {
  const { int, pick } = numbersFrom(seed);
  return Array.from({ length: count }, (_, i) => ({ id: `t${i}`, box: { x: int(-3000, 3000), y: int(-3000, 3000), width: pick([0, 5, 80, 300, 2500]), height: pick([0, 5, 60, 300, 2500]) } }));
};
const names = (all: Iterable<[Thing, Thing]>): string[] => [...all].map(([a, b]) => `${a.id}+${b.id}`);

describe('the wide phase', () => {
  it('finds the same things and the same pairs as a look at all of them', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const all = things(seed, 80);
      for (const room of [0, 1, 25, 400]) {
        expect(names(pairs(all, room))).toEqual(names(pairs(all, room, { exhaustive: true })));
        const area = all[0]?.box as Box;
        expect(new Index(all).near(area, room).map((t) => t.id)).toEqual(new Index(all, { exhaustive: true }).near(area, room).map((t) => t.id));
      }
    }
  });

  it('gives each pair once and does not depend on the order', () => {
    const all = things(4, 60);
    const found = names(pairs(all, 10));
    expect(new Set(found).size).toBe(found.length);
    expect(names(pairs([...all].reverse(), 10))).toEqual(found);
  });

  it('counts the ones that only touch, and leaves the ones over the room', () => {
    const at = (id: string, x: number): Thing => ({ id, box: { x, y: 0, width: 10, height: 10 } });
    expect(names(pairs([at('a', 0), at('b', 10), at('c', 20.001)], 0))).toEqual(['a+b']);
    expect(names(pairs([at('a', 0), at('b', 12)], 2))).toEqual(['a+b']);
    expect(names(pairs([at('a', 0), at('b', 12.01)], 2))).toEqual([]);
  });
});
