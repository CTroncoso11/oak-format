import { describe, expect, it } from 'vitest';
import { catalogEntry, catalogEntryOfShape, edgePreset } from '../catalog.js';
import { FREE_SHAPE_KINDS } from '../kinds.js';
import { checkEntries } from '../../test-utils/catalog-conformance.js';
import { GENERAL_EDGE_PRESETS, GENERAL_ENTRIES } from './general.js';
import { freeEntry } from './free.js';

const EXPECTED: Readonly<Record<string, { geometry: string; w: number; h: number }>> = {
  'gen-rect': { geometry: 'rect', w: 120, h: 60 },
  'gen-rounded': { geometry: 'rounded', w: 120, h: 60 },
  'gen-square': { geometry: 'rect', w: 80, h: 80 },
  'gen-pill': { geometry: 'rounded', w: 120, h: 50 },
  'gen-ellipse': { geometry: 'ellipse', w: 120, h: 80 },
  'gen-circle': { geometry: 'circle', w: 80, h: 80 },
  'gen-diamond': { geometry: 'diamond', w: 120, h: 80 },
  'gen-triangle': { geometry: 'triangle', w: 100, h: 80 },
  'gen-right-triangle': { geometry: 'right-triangle', w: 100, h: 80 },
  'gen-pentagon': { geometry: 'pentagon', w: 100, h: 95 },
  'gen-hexagon': { geometry: 'hexagon', w: 120, h: 80 },
  'gen-octagon': { geometry: 'octagon', w: 100, h: 100 },
  'gen-star': { geometry: 'star', w: 80, h: 76 },
  'gen-cross': { geometry: 'cross', w: 100, h: 100 },
  'gen-parallelogram': { geometry: 'parallelogram', w: 120, h: 60 },
  'gen-trapezoid': { geometry: 'trapezoid', w: 120, h: 60 },
  'gen-cloud': { geometry: 'cloud', w: 120, h: 80 },
  'gen-cylinder': { geometry: 'cylinder', w: 60, h: 80 },
  'gen-cube': { geometry: 'cube', w: 120, h: 80 },
  'gen-document': { geometry: 'document', w: 120, h: 80 },
  'gen-note': { geometry: 'note', w: 120, h: 80 },
  'gen-card': { geometry: 'card', w: 120, h: 80 },
  'gen-callout': { geometry: 'callout', w: 140, h: 90 },
  'gen-callout-oval': { geometry: 'callout-oval', w: 140, h: 90 },
  'gen-callout-cloud': { geometry: 'callout-cloud', w: 140, h: 90 },
  'gen-tape': { geometry: 'tape', w: 120, h: 80 },
  'gen-heart': { geometry: 'heart', w: 100, h: 90 },
  'gen-lightning': { geometry: 'lightning', w: 60, h: 100 },
  'gen-donut': { geometry: 'donut', w: 100, h: 100 },
  'gen-no-symbol': { geometry: 'no-symbol', w: 100, h: 100 },
  'gen-frame': { geometry: 'frame', w: 160, h: 100 },
  'gen-stick-figure': { geometry: 'actor', w: 40, h: 80 },
  'gen-person': { geometry: 'person-silhouette', w: 60, h: 80 },
  'gen-brace-left': { geometry: 'brace', w: 20, h: 100 },
  'gen-brace-right': { geometry: 'brace', w: 20, h: 100 },
  'gen-bracket-left': { geometry: 'bracket', w: 16, h: 100 },
  'gen-bracket-right': { geometry: 'bracket', w: 16, h: 100 },
  'gen-swimlane': { geometry: 'swimlane', w: 240, h: 160 },
  'gen-swimlane-h': { geometry: 'swimlane', w: 320, h: 120 },
  'gen-group': { geometry: 'group-box', w: 240, h: 160 },
  'gen-text': { geometry: 'text', w: 160, h: 24 },
  'gen-line': { geometry: 'line', w: 160, h: 0 },
  'gen-line-dashed': { geometry: 'line', w: 160, h: 0 },
  'gen-line-dotted': { geometry: 'line', w: 160, h: 0 },
  'gen-arrow': { geometry: 'line', w: 160, h: 0 },
  'gen-arrow-double': { geometry: 'line', w: 160, h: 0 },
  'gen-arrow-dashed': { geometry: 'line', w: 160, h: 0 },
  'arr-right': { geometry: 'block-arrow', w: 120, h: 60 },
  'arr-left': { geometry: 'block-arrow', w: 120, h: 60 },
  'arr-up': { geometry: 'block-arrow', w: 72, h: 120 },
  'arr-down': { geometry: 'block-arrow', w: 72, h: 120 },
  'arr-double': { geometry: 'block-arrow-double', w: 140, h: 60 },
  'arr-double-v': { geometry: 'block-arrow-double', w: 72, h: 150 },
  'arr-step': { geometry: 'step', w: 120, h: 60 },
  'arr-process': { geometry: 'process-arrow', w: 120, h: 60 },
};

const GENERAL_FREE_KINDS = FREE_SHAPE_KINDS.slice(0, FREE_SHAPE_KINDS.indexOf('subject'));

describe('general catalog entries', () => {
  checkEntries(GENERAL_ENTRIES, ['gen-', 'arr-']);

  it('contains every entry of section 3.2 with its geometry and size', () => {
    expect(GENERAL_ENTRIES).toHaveLength(Object.keys(EXPECTED).length);
    for (const [id, expected] of Object.entries(EXPECTED)) {
      const entry = catalogEntry(id);
      expect(entry, id).toBeDefined();
      expect(entry?.geometry, id).toBe(expected.geometry);
      expect(entry?.size, id).toEqual({ w: expected.w, h: expected.h });
      expect(entry?.kind, id).toBe('free');
      expect(entry?.create?.into, id).toBe('shape');
      if (id === 'gen-circle') {
        expect(entry?.create?.fields).toEqual({ kind: 'ellipse', fixed: true });
        expect(entry?.match).toEqual({ fixed: true });
      } else {
        expect(entry?.match, id).toEqual(entry?.create?.fields);
      }
    }
    expect(catalogEntry('gen-square')?.aspect).toBe('fixed');
    expect(catalogEntry('gen-circle')?.aspect).toBe('fixed');
    expect(catalogEntry('gen-swimlane')?.alsoIn).toEqual(['uml-activity', 'bpmn']);
    expect(catalogEntry('gen-group')?.alsoIn).toEqual(['bpmn']);
  });

  it('creates every free shape kind owned by the General family', () => {
    const created = new Set(GENERAL_ENTRIES.map((e) => e.create?.fields.kind));
    for (const kind of GENERAL_FREE_KINDS) expect(created.has(kind), kind).toBe(true);
    expect(GENERAL_ENTRIES.every((e) => e.family === 'general' || e.family === 'arrows')).toBe(true);
    expect(GENERAL_ENTRIES.filter((e) => e.id.startsWith('arr-')).every((e) => e.family === 'arrows')).toBe(true);
  });

  it('keeps must entries before should entries in each family', () => {
    for (const family of ['general', 'arrows'] as const) {
      const priorities = GENERAL_ENTRIES.filter((e) => e.family === family).map((e) => e.priority);
      const firstS = priorities.indexOf('S');
      expect(firstS === -1 || priorities.lastIndexOf('M') < firstS, family).toBe(true);
    }
  });

  it('matches the rectangle shape most specifically', () => {
    expect(catalogEntryOfShape({ kind: 'rect', radius: 0 })?.id).toBe('gen-rect');
    expect(catalogEntryOfShape({ kind: 'rect' })?.id).toBe('gen-rounded');
    expect(catalogEntryOfShape({ kind: 'rect', radius: 0, fixed: true })?.id).toBe('gen-square');
    expect(catalogEntryOfShape({ kind: 'arrow', end: 'none', line: 'dashed' })?.id).toBe('gen-line-dashed');
    expect(catalogEntryOfShape({ kind: 'brace', direction: 'right' })?.id).toBe('gen-brace-right');
  });

  it('builds free entries for any family through the shared helper', () => {
    const entry = freeEntry({
      id: 'test-free',
      label: 'Prueba',
      family: 'er',
      priority: 'S',
      geometry: 'rect',
      params: { radius: 0 },
      size: { w: 90, h: 40 },
      keywords: ['prueba'],
      base: 'prueba',
      fields: { kind: 'rect' },
      text: { wrapMax: 120 },
    });
    expect(entry).toMatchObject({
      id: 'test-free',
      kind: 'free',
      family: 'er',
      item: { type: 'shape', id: 'test-free' },
      aspect: 'free',
      match: { kind: 'rect' },
      create: { into: 'shape', base: 'prueba', fields: { kind: 'rect' } },
      text: { wrapMax: 120 },
    });
  });

  it('registers the five general edge presets', () => {
    expect(GENERAL_EDGE_PRESETS.map((p) => p.id)).toEqual(['edge-arrow', 'edge-open', 'edge-line', 'edge-dashed', 'edge-double']);
    for (const preset of GENERAL_EDGE_PRESETS) {
      expect(preset.family).toBe('general');
      expect(preset.label.length).toBeGreaterThan(0);
      expect(edgePreset(preset.id)).toBe(preset);
    }
    expect(edgePreset('edge-arrow')?.edge).toEqual({ end: 'arrow' });
    expect(edgePreset('edge-dashed')?.edge).toEqual({ line: 'dashed', end: 'open' });
    expect(edgePreset('edge-double')?.edge).toEqual({ start: 'arrow', end: 'arrow' });
  });
});
