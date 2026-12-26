import { describe, expect, it } from 'vitest';
import { catalogEntry, catalogEdgeLook as catalogEdgeLookFromIndex } from '../catalog.js';
import type { CatalogEntry, EdgePreset } from './types.js';
import {
  EDGE_DASH_ARRAYS,
  SHAPE_PART_PAINT,
  catalogEdgeLook,
  edgeDashArray,
  entryDash,
  fieldString,
  markerOf,
  presetEdgeLook,
} from './edge-look.js';

const entry = (over: Partial<CatalogEntry> = {}): CatalogEntry => ({
  id: 'test-entry',
  label: 'Prueba',
  kind: 'free',
  family: 'general',
  priority: 'M',
  item: { type: 'shape', id: 'test-entry' },
  geometry: 'line',
  size: { w: 120, h: 0 },
  aspect: 'free',
  keywords: ['prueba'],
  match: {},
  ...over,
});

const preset = (over: Partial<EdgePreset> = {}): EdgePreset => ({
  id: 'test-preset',
  label: 'Prueba',
  family: 'general',
  keywords: ['prueba'],
  ...over,
});

describe('edge look', () => {
  it('reads string fields from create first and then params', () => {
    const item = entry({
      create: { into: 'shape', base: 'x', fields: { line: 'dashed', count: 2 } },
      params: { line: 'dotted', dash: 'dotted', kind: 'arrow', count: 3 },
    });
    expect(fieldString(item, 'line')).toBe('dashed');
    expect(fieldString(item, 'dash')).toBe('dotted');
    expect(fieldString(item, 'kind')).toBe('arrow');
    expect(fieldString(item, 'count')).toBeUndefined();
    expect(fieldString(entry({ params: { dash: 'dotted' } }), 'dash')).toBe('dotted');
  });

  it('derives the dash from line or dash fields and ignores solid', () => {
    expect(entryDash(entry({ create: { into: 'shape', base: 'x', fields: { line: 'dashed' } } }))).toBe('dashed');
    expect(entryDash(entry({ params: { dash: 'dotted' } }))).toBe('dotted');
    expect(entryDash(entry({ params: { line: 'solid', dash: 'dotted' } }))).toBeUndefined();
    expect(entryDash(entry({ params: { line: 'other' } }))).toBeUndefined();
    expect(entryDash(entry())).toBeUndefined();
  });

  it('resolves explicit markers and defaults arrow kind to an arrow end', () => {
    const item = entry({
      create: { into: 'shape', base: 'x', fields: { kind: 'arrow' } },
      params: { start: 'diamond', end: 'open' },
    });
    expect(markerOf(item, 'start')).toBe('diamond');
    expect(markerOf(item, 'end')).toBe('open');
    expect(markerOf(entry({ create: { into: 'shape', base: 'x', fields: { kind: 'arrow' } } }), 'end')).toBe('arrow');
    expect(markerOf(entry({ create: { into: 'shape', base: 'x', fields: { kind: 'arrow' } } }), 'start')).toBe('none');
    expect(markerOf(entry({ params: { start: 'invalid', end: 'none' } }), 'start')).toBe('none');
    expect(markerOf(entry({ create: { into: 'shape', base: 'x', fields: { kind: 'arrow' } }, params: { end: 'none' } }), 'end')).toBe('none');
  });

  it('builds a catalog entry look with dash arrays and markers', () => {
    const arrow = catalogEdgeLook(
      entry({ create: { into: 'shape', base: 'flecha', fields: { kind: 'arrow', line: 'dashed', end: 'open' } } }),
    );
    expect(arrow).toEqual({ line: 'dashed', dash: 'dashed', dashArray: '6 4', start: 'none', end: 'open' });
    const plain = catalogEdgeLook(entry());
    expect(plain).toEqual({ line: 'solid', dash: undefined, dashArray: undefined, start: 'none', end: 'none' });
    expect(catalogEdgeLookFromIndex(catalogEntry('gen-arrow-dashed')!)).toMatchObject({ dash: 'dashed', dashArray: '6 4', end: 'open' });
    expect(catalogEdgeLookFromIndex(catalogEntry('gen-arrow-double')!)).toMatchObject({ start: 'arrow', end: 'arrow' });
  });

  it('builds a preset look from its relation, falling back to edge fields', () => {
    expect(presetEdgeLook(preset())).toEqual({ line: 'solid', dash: undefined, dashArray: undefined, start: 'none', end: 'none' });
    expect(presetEdgeLook(preset({ edge: { line: 'dotted', start: 'circle', end: 'open' } }))).toEqual({
      line: 'dotted',
      dash: 'dotted',
      dashArray: '1.5 3',
      start: 'circle',
      end: 'open',
    });
    expect(
      presetEdgeLook(
        preset({ relation: 'implementation', edge: { line: 'dotted', start: 'none', end: 'open' } }),
      ),
    ).toEqual({ line: 'dashed', dash: 'dashed', dashArray: '6 4', start: 'triangle', end: 'open' });
  });

  it('exposes the renderer dash lengths and shape part paint', () => {
    expect(EDGE_DASH_ARRAYS).toEqual({ dashed: '6 4', dotted: '1.5 3' });
    expect(edgeDashArray(undefined)).toBeUndefined();
    expect(edgeDashArray('dashed')).toBe('6 4');
    expect(edgeDashArray('dotted')).toBe('1.5 3');
    expect(SHAPE_PART_PAINT).toEqual({
      body: { fill: 'var(--color-white, #ffffff)', stroke: 'currentColor', strokeWidth: 1.3 },
      detail: { fill: 'none', stroke: 'currentColor', strokeWidth: 1.3 },
      solid: { fill: 'currentColor' },
      shade: { fill: 'currentColor', fillOpacity: 0.14 },
      light: { fill: 'var(--color-white, #ffffff)', stroke: 'currentColor', strokeWidth: 1 },
    });
  });
});
