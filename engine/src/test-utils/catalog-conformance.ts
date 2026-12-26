import { expect } from 'vitest';
import { entryForItem, type CatalogEntry } from '../model/catalog.js';
import { recipeOf } from '../render/shape-geometry.js';
import {
  ARCH_KINDS,
  CLASS_KINDS,
  ER_KINDS,
  FLOW_KINDS,
  FREE_SHAPE_KINDS,
  SPEC_ZONE_KINDS,
  STATE_KINDS,
} from '../model/kinds.js';
import { stripMarks } from '../model/search.js';

const SCOPE_KINDS: Readonly<Record<string, readonly string[]>> = {
  flow: FLOW_KINDS,
  architecture: [...ARCH_KINDS, ...SPEC_ZONE_KINDS],
  class: CLASS_KINDS,
  state: STATE_KINDS,
  er: ER_KINDS,
  free: FREE_SHAPE_KINDS,
};

export function checkEntries(entries: readonly CatalogEntry[], prefix: readonly string[]): void {
  const seen = new Set<string>();
  for (const entry of entries) {
    expect(entry.id.length, 'id no vacío').toBeGreaterThan(0);
    expect(seen.has(entry.id), `id repetido: ${entry.id}`).toBe(false);
    seen.add(entry.id);
    if (prefix.length > 0) {
      expect(
        prefix.some((p) => entry.id.startsWith(p)),
        `${entry.id}: prefijo esperado ${prefix.join(' | ')}`,
      ).toBe(true);
    }
    expect(entry.label.trim().length, `${entry.id}: etiqueta`).toBeGreaterThan(0);
    expect(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/.test(entry.label), `${entry.id}: etiqueta en español`).toBe(true);
    expect(entry.keywords.length, `${entry.id}: keywords`).toBeGreaterThan(0);
    for (const keyword of entry.keywords) {
      expect(keyword, `${entry.id}: keyword vacía`).not.toBe('');
      expect(keyword, `${entry.id}: ${keyword}`).toBe(stripMarks(keyword.toLowerCase()));
    }
    expect(recipeOf(entry.geometry), `${entry.id}: geometría ${entry.geometry}`).toBeDefined();
    const recipe = recipeOf(entry.geometry);
    expect(entry.size.w, `${entry.id}: size.w ≥ minSize.w`).toBeGreaterThanOrEqual(recipe.minSize.w);
    expect(entry.size.h, `${entry.id}: size.h ≥ minSize.h`).toBeGreaterThanOrEqual(recipe.minSize.h);
    expect(entry.create?.into === 'shape', `${entry.id}: create.into shape ⇔ free`).toBe(entry.kind === 'free');
    if (entry.kind === 'free' && entry.create?.into === 'shape') {
      const kind = entry.create.fields.kind;
      expect(typeof kind === 'string' && (FREE_SHAPE_KINDS as readonly string[]).includes(kind), `${entry.id}: fields.kind libre`).toBe(true);
    }
    if (typeof entry.match.kind === 'string') {
      const valid = SCOPE_KINDS[entry.kind];
      expect(valid, `${entry.id}: ámbito con kinds`).toBeDefined();
      expect(valid as readonly string[], `${entry.id}: match.kind ${entry.match.kind}`).toContain(entry.match.kind);
    }
    expect(entryForItem(entry.kind, entry.item), `${entry.id}: entryForItem`).toBe(entry);
  }
}
