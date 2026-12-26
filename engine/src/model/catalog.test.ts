import { describe, expect, it } from 'vitest';
import {
  ARCH_KIND_LABEL,
  CATALOG,
  CLASS_KIND_LABEL,
  CLASS_RELATION_LOOK,
  EDGE_MARKER_LABEL,
  EDGE_PRESETS,
  ER_KIND_LABEL,
  FAMILY_DEFAULTS,
  FAMILY_LABEL,
  FAMILY_ORDER,
  FLOW_KIND_LABEL,
  PRIMARY_FAMILY,
  STATE_KIND_LABEL,
  ZONE_KIND_LABEL,
  catalogEntry,
  catalogEntryOf,
  catalogEntryOfShape,
  catalogFor,
  catalogOffered,
  catalogSections,
  createsContainer,
  edgePreset,
  edgePresetsFor,
  entryForItem,
  familiesOf,
  fallbackEntry,
  isFixedAspect,
  isPaletteItem,
  searchCatalog,
  type PaletteKind,
  type ShapeFamily,
} from './catalog.js';
import { checkEntries } from '../test-utils/catalog-conformance.js';
import { ARCH_KINDS, CLASS_KINDS, EDGE_MARKERS, FLOW_KINDS, SPEC_ZONE_KINDS, STATE_KINDS, ER_KINDS } from './kinds.js';
import { paletteItemKey, type JsonObject, type PaletteItem, type VisualKind } from './model.js';
import { GRAPHS, iconPlacement } from './graph.js';

const kinds: VisualKind[] = ['architecture', 'flow', 'er', 'class', 'state'];
const partKinds: PaletteKind[] = ['sequence', 'mindmap', 'gantt', 'gitgraph', 'chart', 'wireframe', 'sankey', 'topic'];

describe('catalog index', () => {
  it('merges unique ids and passes the entry conformance rules', () => {
    const ids = CATALOG.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(() => checkEntries(CATALOG, [])).not.toThrow();
  });

  it('keeps the family order and labels', () => {
    expect(FAMILY_ORDER).toEqual([
      'basic', 'general', 'arrows', 'advanced', 'flowchart', 'dfd', 'uml-structure', 'uml-activity', 'uml-state', 'uml-sequence', 'c4', 'er', 'bpmn',
    ]);
    for (const family of FAMILY_ORDER) expect(FAMILY_LABEL[family].length).toBeGreaterThan(0);
    expect(FAMILY_LABEL.basic).toBe('Esenciales');
    expect(FAMILY_LABEL.advanced).toBe('Tablas y contenedores');
    expect(FAMILY_LABEL['uml-structure']).toBe('UML · estructura');
  });

  it('offers strict entries plus free entries in every type and groups sections in family order', () => {
    for (const kind of [...kinds, ...partKinds]) {
      const offered = catalogOffered(kind);
      const free = CATALOG.filter((e) => e.kind === 'free');
      for (const e of free) expect(offered, kind).toContain(e);
      for (const e of offered) {
        if (e.kind !== 'free') expect(e.kind, kind).toBe(kind);
      }
      const sections = catalogSections(kind);
      expect(new Set(sections.map((s) => s.family)).size).toBe(sections.length);
      const order = sections.map((s) => FAMILY_ORDER.indexOf(s.family));
      expect(order, kind).toEqual([...order].sort((a, b) => a - b));
      for (const section of sections) {
        expect(section.count).toBe(section.entries.length);
        expect(section.entries.length).toBeGreaterThan(0);
        for (const entry of section.entries) {
          expect(familiesOf(entry), entry.id).toContain(section.family);
          expect(section.label).toBe(FAMILY_LABEL[section.family]);
        }
        const priorities = section.entries.map((e) => e.priority);
        expect(priorities.indexOf('S') === -1 || priorities.lastIndexOf('M') < priorities.indexOf('S'), `${kind}:${section.family} M before S`).toBe(true);
      }
    }
  });

  it('filters sections by enabled families and includes alsoIn entries in each enabled family', () => {
    const flowOnly = catalogSections('flow', new Set(['flowchart']));
    expect(flowOnly.map((s) => s.family)).toEqual(['flowchart']);
    const activity = catalogSections('flow', new Set(['basic', 'uml-activity']));
    expect(activity.map((s) => s.family)).toEqual(['basic', 'uml-activity']);
    expect(activity.find((s) => s.family === 'basic')?.entries.map((e) => e.id)).not.toContain('flow-start');
    expect(activity.find((s) => s.family === 'uml-activity')?.entries.map((e) => e.id)).toEqual(expect.arrayContaining(['flow-start', 'flow-end', 'flow-process', 'flow-decision', 'flow-fork-join']));
    const classSections = catalogSections('class', new Set(['uml-structure']));
    expect(classSections.find((s) => s.family === 'uml-structure')?.entries.map((e) => e.id)).toContain('uml-class');
  });

  it('searches all offered entries, including families hidden from the palette', () => {
    const ids = (kind: PaletteKind, query: string): string[] => searchCatalog(kind, query).map((e) => e.id);
    expect(ids('flow', 'ACCION')).toContain('flow-process');
    expect(ids('flow', 'decisión')).toContain('flow-decision');
    expect(ids('flow', 'decision')).toContain('flow-decision');
    expect(ids('flow', 'paralelogramo')).toContain('flow-data');
    expect(ids('flow', 'base de datos')).toContain('flow-database');
    expect(ids('flow', 'zzzz')).toEqual([]);
    expect(ids('architecture', 'limite')).toContain('c4-boundary');
    expect(ids('architecture', 'persona externa')).toContain('c4-external-person');
    expect(ids('class', 'caso de uso')).toContain('uml-use-case');
    expect(ids('flow', 'inicio')).toContain('flow-start');
    const hidden = catalogEntry('flow-start');
    expect(hidden?.alsoIn).toContain('uml-activity');
    expect(ids('flow', 'nota')).toContain('flow-note');
  });

  it('defines defaults and primary families for every palette kind', () => {
    const all: PaletteKind[] = [...kinds, ...partKinds];
    for (const kind of all) {
      expect(FAMILY_DEFAULTS[kind], kind).toBeDefined();
      for (const family of FAMILY_DEFAULTS[kind]) expect(FAMILY_ORDER).toContain(family);
    }
    expect(FAMILY_DEFAULTS.architecture).toEqual(['basic', 'general', 'arrows', 'advanced', 'c4']);
    expect(FAMILY_DEFAULTS.flow).toEqual(['basic', 'general', 'arrows', 'advanced', 'flowchart', 'uml-activity']);
    expect(FAMILY_DEFAULTS.er).toEqual(['basic', 'general', 'arrows', 'advanced', 'er']);
    expect(FAMILY_DEFAULTS.class).toEqual(['basic', 'general', 'arrows', 'uml-structure', 'uml-sequence']);
    expect(FAMILY_DEFAULTS.state).toEqual(['basic', 'general', 'arrows', 'uml-state']);
    expect(FAMILY_DEFAULTS.sequence).toEqual(['general', 'arrows', 'uml-sequence']);
    expect(FAMILY_DEFAULTS.mindmap).toEqual(['general', 'arrows']);
    expect(PRIMARY_FAMILY).toMatchObject({
      architecture: 'c4',
      flow: 'flowchart',
      er: 'er',
      class: 'uml-structure',
      state: 'uml-state',
      sequence: 'uml-sequence',
    });
  });

  it('round-trips entries through their item and node matches', () => {
    for (const entry of CATALOG) expect(entryForItem(entry.kind, entry.item), entry.id).toBe(entry);
    for (const entry of CATALOG) {
      if (entry.kind === 'free' || entry.create?.into !== 'node') continue;
      const node: JsonObject = { id: 'n', ...entry.create.fields };
      expect(catalogEntryOf(entry.kind, node), entry.id).toBe(entry);
    }
    const legacy: [VisualKind, JsonObject, string][] = [
      ['flow', { id: 'a', kind: 'start' }, 'flow-start'],
      ['flow', { id: 'a', kind: 'end' }, 'flow-end'],
      ['flow', { id: 'a', kind: 'action' }, 'flow-process'],
      ['flow', { id: 'a' }, 'flow-box'],
      ['flow', { id: 'a', kind: 'decision' }, 'flow-decision'],
      ['flow', { id: 'a', kind: 'fork' }, 'flow-fork-join'],
      ['flow', { id: 'a', kind: 'note' }, 'flow-note'],
      ['architecture', { id: 'a', title: 'A' }, 'arch-box'],
      ['class', { id: 'C' }, 'uml-class'],
      ['class', { id: 'I', stereotype: 'interface' }, 'uml-interface'],
      ['state', { id: 's', kind: 'start' }, 'state-start'],
      ['state', { id: 's' }, 'state-state'],
      ['er', { id: 'e' }, 'er-entity'],
    ];
    for (const [kind, node, id] of legacy) expect(catalogEntryOf(kind, node)?.id, id).toBe(id);
    expect(catalogEntryOf('flow', { id: 'a', kind: 'terminator' })?.id).toBe('flow-terminator');
  });

  it('finds free shapes by their most specific match when entries exist', () => {
    const free = CATALOG.filter((e) => e.kind === 'free');
    for (const entry of free) {
      if (entry.create?.into !== 'shape') continue;
      expect(catalogEntryOfShape({ id: 's', x: 0, y: 0, ...entry.create.fields }), entry.id).toBe(entry);
    }
  });

  it('builds kind label maps for every kind, with Spanish labels from entries', () => {
    expect(Object.keys(FLOW_KIND_LABEL).sort()).toEqual([...FLOW_KINDS].sort());
    expect(Object.keys(ARCH_KIND_LABEL).sort()).toEqual([...ARCH_KINDS].sort());
    expect(Object.keys(CLASS_KIND_LABEL).sort()).toEqual([...CLASS_KINDS].sort());
    expect(Object.keys(ZONE_KIND_LABEL).sort()).toEqual([...SPEC_ZONE_KINDS].sort());
    expect(Object.keys(STATE_KIND_LABEL).sort()).toEqual([...STATE_KINDS].sort());
    expect(Object.keys(ER_KIND_LABEL).sort()).toEqual([...ER_KINDS].sort());
    expect(FLOW_KIND_LABEL['multi-document']).toBe('Multidocumento');
    expect(ARCH_KIND_LABEL['external-system']).toBe('Sistema externo');
    expect(CLASS_KIND_LABEL.usecase).toBe('Caso de uso');
    expect(ZONE_KIND_LABEL.boundary).toBe('Límite');
    expect(STATE_KIND_LABEL.state).toBe('Estado');
    expect(ER_KIND_LABEL.entity).toBe('Entidad');
    for (const value of Object.values(FLOW_KIND_LABEL)) expect(value).not.toBe('');
  });

  it('falls back to a rect 120×60 entry for unknown kinds', () => {
    const flow = fallbackEntry('flow', 'inventado');
    expect(flow).toMatchObject({ kind: 'flow', geometry: 'rect', size: { w: 120, h: 60 }, match: { kind: 'inventado' }, label: 'inventado' });
    const ellipse = fallbackEntry('free', 'ellipse');
    expect(ellipse).toMatchObject({ kind: 'free', geometry: 'ellipse', size: { w: 120, h: 60 } });
    expect(fallbackEntry('free', 'desconocido').geometry).toBe('rect');
  });

  it('indexes edge presets, marker labels and relation looks', () => {
    expect(EDGE_PRESETS).toEqual(expect.any(Array));
    for (const preset of EDGE_PRESETS) expect(edgePreset(preset.id)).toBe(preset);
    expect(edgePreset('no-existe')).toBeUndefined();
    expect(Object.keys(EDGE_MARKER_LABEL).sort()).toEqual([...EDGE_MARKERS].sort());
    expect(EDGE_MARKER_LABEL.none).toBe('Ninguno');
    expect(EDGE_MARKER_LABEL['cf-one']).toBe('Uno (‖)');
    expect(EDGE_MARKER_LABEL['cf-zero-one']).toBe('Cero o uno (o|)');
    expect(EDGE_MARKER_LABEL['cf-many']).toBe('Uno o muchos (|<)');
    expect(EDGE_MARKER_LABEL['cf-zero-many']).toBe('Cero o muchos (o<)');
    for (const [kind, look] of Object.entries(CLASS_RELATION_LOOK)) {
      expect(look.label.length, kind).toBeGreaterThan(0);
    }
    for (const kind of kinds) expect(edgePresetsFor(kind), kind).toEqual(expect.any(Array));
  });

  it('detects fixed aspect nodes and free shapes', () => {
    const flow: JsonObject = { type: 'flow', nodes: [{ id: 's', kind: 'start' }, { id: 'c', kind: 'connector' }, { id: 'a', label: 'A' }], edges: [] };
    expect(isFixedAspect(flow, 's')).toBe(true);
    expect(isFixedAspect(flow, 'c')).toBe(true);
    expect(isFixedAspect(flow, 'a')).toBe(false);
    expect(isFixedAspect(flow, 'nope')).toBe(false);
    const state: JsonObject = { type: 'state', states: [{ id: 's', kind: 'state', states: [{ id: 'ini', kind: 'start' }] }], transitions: [] };
    expect(isFixedAspect(state, 'ini')).toBe(true);
    expect(isFixedAspect(state, 's')).toBe(false);
    expect(isFixedAspect({ type: 'gantt' }, 's')).toBe(false);
    const withShapes: JsonObject = {
      type: 'flow',
      nodes: [],
      edges: [],
      shapes: [
        { id: 'fixed', kind: 'rect', x: 0, y: 0, fixed: true },
        { id: 'free', kind: 'ellipse', x: 0, y: 0 },
      ],
    };
    expect(isFixedAspect(withShapes, 'fixed')).toBe(true);
    expect(isFixedAspect(withShapes, 'free')).toBe(CATALOG.some((e) => e.kind === 'free' && e.aspect === 'fixed' && e.match.kind === 'ellipse'));
  });

  it('accepts every catalog item and rejects invalid ones', () => {
    for (const entry of CATALOG) expect(isPaletteItem(entry.item), entry.id).toBe(true);
    const valid: PaletteItem[] = [
      { type: 'tech', key: 'cloud-run', title: 'Cloud Run' },
      { type: 'box', box3d: true, variant: 'ext' },
      { type: 'part', key: 'sequence' },
      { type: 'shape', id: 'flow-start' },
      { type: 'icon', ref: 'aws4:lambda', title: 'Lambda' },
      { type: 'icon', ref: 'cisco-safe:aci-controller', title: 'ACI', free: true },
    ];
    for (const item of valid) expect(isPaletteItem(item)).toBe(true);
    expect(paletteItemKey({ type: 'icon', ref: 'aws4:lambda', title: 'Lambda' })).toBe('icon:aws4:lambda');
    expect(paletteItemKey({ type: 'icon', ref: 'aws4:lambda', title: 'Lambda', free: true })).toBe('icon:aws4:lambda:free');
    const invalid: unknown[] = [
      null,
      'shape',
      {},
      { type: 'flow', shape: 'terminator' },
      { type: 'flow', shape: 'nope' },
      { type: 'zone', zoneKind: 'boundary' },
      { type: 'class', shape: 'object' },
      { type: 'state', shape: 'join' },
      { type: 'shape', id: 'nope' },
      { type: 'box', variant: 'other' },
      { type: 'tech', key: 1, title: 'x' },
      { type: 'part', key: 3 },
      { type: 'icon', ref: 'aws4--lambda', title: 'Lambda' },
      { type: 'icon', ref: 'nope:lambda', title: 'Lambda' },
      { type: 'icon', ref: 'aws4:lambda', title: 'Lambda', free: 'yes' },
      { type: 'icon', ref: 'aws4:lambda' },
    ];
    for (const item of invalid) expect(isPaletteItem(item), JSON.stringify(item)).toBe(false);
  });

  it('knows which items create containers', () => {
    expect(createsContainer({ type: 'zone', zoneKind: 'gcp' })).toBe(true);
    expect(createsContainer({ type: 'shape', id: 'c4-boundary' })).toBe(true);
    expect(createsContainer({ type: 'shape', id: 'c4-person' })).toBe(false);
    expect(createsContainer({ type: 'box' })).toBe(false);
    expect(createsContainer({ type: 'state', shape: 'composite' })).toBe(false);
  });

  it('places icon palette items as nodes or free shapes', () => {
    const item: PaletteItem = { type: 'icon', ref: 'aws4:lambda', title: 'Lambda' };
    expect(iconPlacement('architecture', item)).toBe('node');
    expect(iconPlacement('flow', item)).toBe('node');
    expect(iconPlacement('class', item)).toBe('shape');
    expect(iconPlacement(undefined, item)).toBe('shape');
    expect(iconPlacement('flow', { ...item, free: true })).toBe('shape');
    const arch = GRAPHS.architecture.place(item, new Set());
    expect(arch?.obj).toMatchObject({ title: 'Lambda', icon: 'aws4:lambda' });
    const flow = GRAPHS.flow.place(item, new Set());
    expect(flow?.obj).toMatchObject({ label: 'Lambda', icon: 'aws4:lambda' });
  });

  it('builds ordered non-empty sections for each visual kind', () => {
    for (const kind of kinds) {
      expect(catalogFor(kind).every((e) => e.kind === kind)).toBe(true);
      const sections = catalogSections(kind);
      expect(sections.every((s) => s.entries.length > 0)).toBe(true);
      for (const section of sections) {
        const ids = section.entries.map((e) => e.id);
        expect(new Set(ids).size, `${kind}:${section.family}`).toBe(ids.length);
      }
    }
  });
});
