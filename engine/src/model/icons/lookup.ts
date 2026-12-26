import type { IconIndexRow, PreparedIndex } from './types.js';

const rowMaps = new WeakMap<PreparedIndex, ReadonlyMap<string, IconIndexRow>>();

function rowsByKey(index: PreparedIndex): ReadonlyMap<string, IconIndexRow> {
  const existing = rowMaps.get(index);
  if (existing) return existing;
  const map = new Map<string, IconIndexRow>();
  for (const row of index.rows) {
    if (!map.has(row[0])) map.set(row[0], row);
  }
  rowMaps.set(index, map);
  return map;
}

export function prepareIconLookup(index: PreparedIndex): void {
  rowsByKey(index);
}

export function findIconRow(index: PreparedIndex, key: string): IconIndexRow | undefined {
  return rowsByKey(index).get(key);
}
