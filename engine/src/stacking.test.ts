import { describe, expect, it } from 'vitest';
import { paintOrder, reorder, stackChanges, stackedOrder, type StackCommand, type StackEntry } from './stacking.js';

const entries = (...zs: [string, number][]): StackEntry[] => zs.map(([id, z]) => ({ id, z }));

const run = (list: StackEntry[], ids: string[], command: StackCommand): string[] => stackedOrder(list, stackChanges(list, new Set(ids), command));

const ABC = entries(['a', 0], ['b', 0], ['c', 0], ['d', 0]);

describe('reorder (mxGraph.cellsOrdered)', () => {
  const order = ['a', 'b', 'c', 'd', 'e'];
  it('to front and to back keep the relative order of the selection', () => {
    expect(reorder(order, new Set(['b', 'd']), 'front')).toEqual(['a', 'c', 'e', 'b', 'd']);
    expect(reorder(order, new Set(['b', 'd']), 'back')).toEqual(['b', 'd', 'a', 'c', 'e']);
  });
  it('one step moves a single element past its neighbour', () => {
    expect(reorder(order, new Set(['b']), 'forward')).toEqual(['a', 'c', 'b', 'd', 'e']);
    expect(reorder(order, new Set(['b']), 'backward')).toEqual(['b', 'a', 'c', 'd', 'e']);
  });
  it('one step of adjacent elements does not swap them, and stops at the ends', () => {
    expect(reorder(order, new Set(['b', 'c']), 'forward')).toEqual(['a', 'd', 'b', 'c', 'e']);
    expect(reorder(order, new Set(['d', 'e']), 'forward')).toEqual(order);
    expect(reorder(order, new Set(['a', 'b']), 'backward')).toEqual(order);
  });
});

describe('stackChanges', () => {
  it('writes nothing when the selection is already there', () => {
    expect(stackChanges(ABC, new Set(['d']), 'front').size).toBe(0);
    expect(stackChanges(ABC, new Set(['a']), 'back').size).toBe(0);
    expect(stackChanges(ABC, new Set(['d']), 'forward').size).toBe(0);
  });

  it('brings one element to the front with one z and to the back with one z', () => {
    expect([...stackChanges(ABC, new Set(['b']), 'front')]).toEqual([['b', 1]]);
    expect([...stackChanges(ABC, new Set(['c']), 'back')]).toEqual([['c', -1]]);
  });

  it('keeps the painted order the command asks for, also through ties', () => {
    expect(run(ABC, ['a'], 'front')).toEqual(['b', 'c', 'd', 'a']);
    expect(run(ABC, ['d'], 'back')).toEqual(['d', 'a', 'b', 'c']);
    expect(run(ABC, ['b'], 'forward')).toEqual(['a', 'c', 'b', 'd']);
    expect(run(ABC, ['c'], 'backward')).toEqual(['a', 'c', 'b', 'd']);
    expect(run(ABC, ['a', 'c'], 'front')).toEqual(['b', 'd', 'a', 'c']);
    expect(run(ABC, ['b', 'd'], 'back')).toEqual(['b', 'd', 'a', 'c']);
  });

  it('respects z that is already set', () => {
    const list = entries(['a', 0], ['b', 3], ['c', 3], ['d', 5]);
    expect(run(list, ['a'], 'forward')).toEqual(['b', 'a', 'c', 'd']);
    expect(run(list, ['d'], 'backward')).toEqual(['a', 'b', 'd', 'c']);
    expect(run(list, ['a'], 'front')).toEqual(['b', 'c', 'd', 'a']);
  });

  it('compacts z values that grew, without changing the order', () => {
    const list = entries(['a', -900], ['b', 0], ['c', 400], ['d', 900]);
    const changes = stackChanges(list, new Set(['a']), 'front');
    expect(run(list, ['a'], 'front')).toEqual(['b', 'c', 'd', 'a']);
    expect(Math.max(...[...changes.values()].map(Math.abs))).toBeLessThanOrEqual(4);
  });
});

