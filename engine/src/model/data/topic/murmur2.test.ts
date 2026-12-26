import { describe, expect, it } from 'vitest';
import { murmur2, murmur2Bytes, partitionOf } from './murmur2.js';

describe('murmur2', () => {
  it.each([
    ['21', -973932308],
    ['foobar', -790332482],
    ['a-little-bit-long-string', -985981536],
    ['a-little-bit-longer-string', -1486304829],
    ['lkjh234lh9fiuh90y23oiuhsafujhadof229phr9h19h89h8', -58897971],
    ['abc', 479470107],
  ])('matches the Java client for %s', (key, expected) => {
    expect(murmur2(key)).toBe(expected);
  });

  it('hashes UTF-8 bytes and handles empty text', () => {
    const key = 'concepción/ñ';
    expect(murmur2(key)).toBe(murmur2Bytes(new TextEncoder().encode(key)));
    expect(murmur2('')).toBe(murmur2Bytes(new Uint8Array()));
    expect(murmur2('ñ')).not.toBe(murmur2('n'));
  });

  it('turns the hash into a non-negative partition', () => {
    expect(partitionOf('21', 3)).toBe(((-973932308 & 0x7fffffff) % 3));
    expect(partitionOf('foobar', 12)).toBeGreaterThanOrEqual(0);
    expect(partitionOf('foobar', 12)).toBeLessThan(12);
    expect(partitionOf('__proto__', 4)).toBe((murmur2('__proto__') & 0x7fffffff) % 4);
    expect(partitionOf('21', 0)).toBe(0);
  });
});
