import { createHash } from 'node:crypto';
import { expect, test } from 'vitest';
import { sha256 } from '../engine/src/sha256.ts';

test.each(['', 'abc', 'ñ€😀'.repeat(500), ...[55, 56, 63, 64, 65, 119, 120].map((length) => 'a'.repeat(length))])('gives the same SHA-256 as Node (%#)', (text) => {
  expect(sha256(text)).toBe(createHash('sha256').update(text).digest('hex'));
});
