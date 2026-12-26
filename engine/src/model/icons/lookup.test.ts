import { describe, expect, it } from 'vitest';
import { findIconRow, prepareIconLookup } from './lookup.js';
import { prepareIndex } from './search.js';
import type { IconIndexRow, IconLibMeta, PreparedIndex } from './types.js';

const meta: IconLibMeta = {
  id: 'aws4',
  label: 'AWS',
  status: 'ready',
  count: 3,
  shards: 1,
  categories: ['Compute'],
  version: 'v1',
  skipped: 0,
  licence: { holder: 'h', terms: 't', url: 'u', source: 's', sourceLicence: 'sl', trademark: 'tm' },
};

const first: IconIndexRow = ['lambda', 'Lambda', 0, 0, 'compute'];
const duplicate: IconIndexRow = ['lambda', 'Lambda bis', 0, 0, 'compute'];
const database: IconIndexRow = ['database', 'Database', 0, 1, 'storage'];

describe('icon row lookup', () => {
  it('finds rows prepared by prepareIndex and returns undefined for missing keys', () => {
    const prepared = prepareIndex(meta, { lib: 'aws4', version: 'v1', rows: [first, database] });
    expect(findIconRow(prepared, 'lambda')).toEqual(first);
    expect(findIconRow(prepared, 'database')).toEqual(database);
    expect(findIconRow(prepared, 'missing')).toBeUndefined();
  });

  it('returns the first row when a key is duplicated', () => {
    const prepared = prepareIndex(meta, { lib: 'aws4', version: 'v1', rows: [first, duplicate] });
    expect(findIconRow(prepared, 'lambda')).toEqual(first);
  });

  it('builds the lookup lazily for indexes not created through prepareIndex', () => {
    const prepared: PreparedIndex = { meta, rows: [database], haystack: ['database database compute storage'] };
    prepareIconLookup(prepared);
    expect(findIconRow(prepared, 'database')).toEqual(database);
    expect(findIconRow(prepared, 'lambda')).toBeUndefined();
  });
});
