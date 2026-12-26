import { describe, expect, it } from 'vitest';
import { modelTexts } from '../../i18n/model.js';
import { checkEntries } from '../../test-utils/catalog-conformance.js';
import { ER_KINDS } from '../kinds.js';
import { ER_ENTRIES } from './er.js';
import type { CatalogEntry } from './types.js';

interface Row {
  id: string;
  label: string;
  size: { w: number; h: number };
  geometry: CatalogEntry['geometry'];
  params?: CatalogEntry['params'];
  text?: CatalogEntry['text'];
  priority: 'M' | 'S';
  kind: string;
}

const ROWS: readonly Row[] = [
  { id: 'er-weak-entity', label: 'Entidad débil', size: { w: 120, h: 60 }, geometry: 'double-rect', priority: 'M', kind: 'weak-entity' },
  { id: 'er-associative', label: 'Entidad asociativa', size: { w: 140, h: 70 }, geometry: 'associative', priority: 'S', kind: 'associative' },
  { id: 'er-attribute', label: 'Atributo', size: { w: 110, h: 50 }, geometry: 'ellipse', priority: 'M', kind: 'attribute' },
  { id: 'er-key-attribute', label: 'Atributo clave', size: { w: 110, h: 50 }, geometry: 'ellipse', text: { underline: true }, priority: 'M', kind: 'key-attribute' },
  { id: 'er-multivalued', label: 'Atributo multivalor', size: { w: 110, h: 50 }, geometry: 'double-ellipse', priority: 'M', kind: 'multivalued' },
  { id: 'er-derived', label: 'Atributo derivado', size: { w: 110, h: 50 }, geometry: 'ellipse', params: { dash: 'dashed' }, priority: 'M', kind: 'derived' },
  { id: 'er-relationship', label: 'Relación', size: { w: 120, h: 70 }, geometry: 'diamond', priority: 'M', kind: 'relationship' },
  { id: 'er-identifying', label: 'Relación identificadora', size: { w: 120, h: 70 }, geometry: 'double-diamond', priority: 'M', kind: 'identifying-relationship' },
  { id: 'er-view', label: modelTexts().names.databaseView, size: { w: 170, h: 60 }, geometry: 'entity', params: { dash: 'dashed' }, priority: 'S', kind: 'view' },
  { id: 'er-routine', label: modelTexts().names.routine, size: { w: 170, h: 60 }, geometry: 'entity', params: { dash: 'dashed' }, priority: 'S', kind: 'routine' },
];

describe('er catalog', () => {
  checkEntries(ER_ENTRIES, ['er-']);

  it('lists every ER Chen table row with its id, label, size, geometry, params, text and priority', () => {
    expect(ER_ENTRIES.map((e) => e.id).sort()).toEqual(ROWS.map((r) => r.id).sort());
    for (const row of ROWS) {
      const entry = ER_ENTRIES.find((e) => e.id === row.id);
      expect(entry, row.id).toBeDefined();
      if (!entry) continue;
      expect(entry.label, row.id).toBe(row.label);
      expect(entry.size, row.id).toEqual(row.size);
      expect(entry.geometry, row.id).toBe(row.geometry);
      expect(entry.params, row.id).toEqual(row.params);
      expect(entry.text, row.id).toEqual(row.text);
      expect(entry.priority, row.id).toBe(row.priority);
      expect(entry.kind, row.id).toBe('er');
      expect(entry.family, row.id).toBe('er');
      expect(entry.item, row.id).toEqual({ type: 'shape', id: row.id });
    }
  });

  it('keeps M entries before S entries', () => {
    const priorities = ER_ENTRIES.map((e) => e.priority);
    expect(priorities.indexOf('S') === -1 || priorities.lastIndexOf('M') < priorities.indexOf('S')).toBe(true);
  });

  it('creates every Chen node with its kind and Spanish label', () => {
    for (const row of ROWS) {
      const entry = ER_ENTRIES.find((e) => e.id === row.id);
      expect(entry?.match, row.id).toEqual({ kind: row.kind });
      expect(entry?.create, row.id).toEqual({
        into: 'node',
        base: row.label,
        fields: { kind: row.kind, label: row.label },
      });
    }
  });

  it('covers every ER kind except entity exactly once', () => {
    for (const kind of ER_KINDS) {
      const hits = ER_ENTRIES.filter((e) => Object.keys(e.match).length === 1 && e.match.kind === kind);
      if (kind === 'entity') expect(hits, kind).toHaveLength(0);
      else expect(hits, kind).toHaveLength(1);
    }
  });

  it('includes the Spanish and English search keywords for the Chen shapes', () => {
    const keywords = (id: string): readonly string[] => ER_ENTRIES.find((e) => e.id === id)?.keywords ?? [];
    for (const k of ['entidad debil', 'weak entity']) expect(keywords('er-weak-entity'), k).toContain(k);
    for (const k of ['atributo', 'attribute']) expect(keywords('er-attribute'), k).toContain(k);
    for (const k of ['clave', 'key', 'primary']) expect(keywords('er-key-attribute'), k).toContain(k);
    for (const k of ['multivalor', 'multivalued']) expect(keywords('er-multivalued'), k).toContain(k);
    for (const k of ['derivado', 'derived']) expect(keywords('er-derived'), k).toContain(k);
    for (const k of ['relacion', 'relationship', 'rombo']) expect(keywords('er-relationship'), k).toContain(k);
    for (const k of ['identificadora', 'identifying']) expect(keywords('er-identifying'), k).toContain(k);
  });
});
