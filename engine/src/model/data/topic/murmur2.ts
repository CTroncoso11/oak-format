const SEED = 0x9747b28c | 0;
const M = 0x5bd1e995 | 0;
const R = 24;
const encoder = new TextEncoder();

export function murmur2Bytes(bytes: Uint8Array): number {
  const length = bytes.length;
  const byte = (at: number): number => bytes[at] ?? 0;
  let h = (SEED ^ length) | 0;
  const blocks = Math.floor(length / 4);
  for (let i = 0; i < blocks; i++) {
    const at = i * 4;
    let k = byte(at) | (byte(at + 1) << 8) | (byte(at + 2) << 16) | (byte(at + 3) << 24);
    k = Math.imul(k, M);
    k ^= k >>> R;
    k = Math.imul(k, M);
    h = Math.imul(h, M);
    h ^= k;
  }
  const tail = blocks * 4;
  const rest = length - tail;
  if (rest > 2) h ^= byte(tail + 2) << 16;
  if (rest > 1) h ^= byte(tail + 1) << 8;
  if (rest > 0) h = Math.imul(h ^ byte(tail), M);
  h ^= h >>> 13;
  h = Math.imul(h, M);
  h ^= h >>> 15;
  return h | 0;
}

export const murmur2 = (key: string): number => murmur2Bytes(encoder.encode(key));

export function partitionOf(key: string, partitions: number): number {
  if (!Number.isInteger(partitions) || partitions <= 0) return 0;
  return (murmur2(key) & 0x7fffffff) % partitions;
}
