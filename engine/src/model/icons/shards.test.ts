import { describe, expect, it } from 'vitest';
import { ICON_SHARDS, shardOf } from './shards.js';

describe('icon shards', () => {
  it('spreads names over ICON_SHARDS files with 32-bit FNV-1a', () => {
    expect(ICON_SHARDS).toBe(256);
    expect(shardOf('si:nestjs')).toBe(20);
    expect(shardOf('aws4:lambda')).toBe(39);
    expect(shardOf('cloud:gcp-cloudrun')).toBe(239);
  });

  it('always returns a shard in range', () => {
    for (const name of ['', 'a', 'si:postgresql', 'cloud:aws-lambda', 'azure:virtual-machine']) {
      const n = shardOf(name);
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(ICON_SHARDS);
    }
  });
});
