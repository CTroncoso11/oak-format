import { describe, expect, it } from 'vitest';
import { Memory } from './memory.js';

describe('Memory', () => {
  it('forgets the answers used the longest ago when there are too many', () => {
    const memory = new Memory<number>(2, 1000);
    memory.keep('a', 1, 1);
    memory.keep('b', 2, 1);
    expect(memory.get('a')).toBe(1);
    memory.keep('c', 3, 1);
    expect(['a', 'b', 'c'].map((key) => memory.get(key))).toEqual([1, undefined, 3]);
  });

  it('holds only so much text in all, and never one answer larger than that', () => {
    const memory = new Memory<string>(100, 30);
    memory.keep('a', 'x', 9);
    memory.keep('b', 'x', 9);
    memory.keep('c', 'x', 14);
    expect(['a', 'b', 'c'].map((key) => memory.get(key))).toEqual([undefined, 'x', 'x']);
    memory.keep('d', 'x', 30);
    expect(['b', 'c', 'd'].map((key) => memory.get(key))).toEqual(['x', 'x', undefined]);
  });

  it('counts an answer once when it is kept again', () => {
    const memory = new Memory<string>(100, 30);
    for (let i = 0; i < 10; i++) memory.keep('a', `${i}`, 9);
    memory.keep('b', 'x', 9);
    expect([memory.get('a'), memory.get('b')]).toEqual(['9', 'x']);
  });
});
