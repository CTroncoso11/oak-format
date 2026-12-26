import { describe, expect, it } from 'vitest';
import { edgePreset } from '../catalog.js';
import { CLASS_KINDS, CLASS_RELATION_KINDS, type ClassRelationKind, type EdgeMarker, type EdgeLine } from '../kinds.js';
import { checkEntries } from '../../test-utils/catalog-conformance.js';
import { CLASS_RELATION_LOOK, UML_EDGE_PRESETS, UML_STRUCTURE_ENTRIES } from './uml-structure.js';

const TABLE: readonly (readonly [string, number, number])[] = [
  ['uml-class', 184, 104],
  ['uml-abstract', 184, 104],
  ['uml-interface', 184, 80],
  ['uml-enumeration', 184, 104],
  ['uml-datatype', 184, 80],
  ['uml-object', 160, 70],
  ['uml-provided-interface', 40, 40],
  ['uml-required-interface', 40, 40],
  ['uml-package', 160, 100],
  ['uml-component', 160, 80],
  ['uml-component-ports', 180, 80],
  ['uml-artifact', 140, 70],
  ['uml-node', 160, 100],
  ['uml-device', 160, 100],
  ['uml-exec-env', 160, 100],
  ['uml-actor', 40, 80],
  ['uml-use-case', 140, 70],
  ['uml-subject', 300, 360],
  ['uml-note', 140, 70],
];

const LOOK_TABLE: Readonly<Record<ClassRelationKind, { label: string; reversed: boolean; line: EdgeLine; start?: EdgeMarker; end?: EdgeMarker; text?: string }>> = {
  association: { label: 'Asociación', reversed: false, line: 'solid' },
  'directed-association': { label: 'Asociación dirigida', reversed: false, line: 'solid', end: 'open' },
  aggregation: { label: 'Agregación', reversed: false, line: 'solid', start: 'diamond' },
  composition: { label: 'Composición', reversed: false, line: 'solid', start: 'diamond-filled' },
  inheritance: { label: 'Generalización', reversed: true, line: 'solid', start: 'triangle' },
  implementation: { label: 'Realización', reversed: true, line: 'dashed', start: 'triangle' },
  dependency: { label: 'Dependencia', reversed: false, line: 'dashed', end: 'open' },
  usage: { label: 'Uso', reversed: false, line: 'dashed', end: 'open', text: '«use»' },
  include: { label: 'Include', reversed: false, line: 'dashed', end: 'open', text: '«include»' },
  extend: { label: 'Extend', reversed: false, line: 'dashed', end: 'open', text: '«extend»' },
  anchor: { label: 'Anclaje de nota', reversed: false, line: 'dashed' },
};

describe('uml-structure catalog entries', () => {
  checkEntries(UML_STRUCTURE_ENTRIES, ['uml-']);

  it('has every row of the table with its exact size', () => {
    expect(UML_STRUCTURE_ENTRIES.map((e) => e.id)).toEqual(TABLE.map(([id]) => id));
    for (const [id, w, h] of TABLE) {
      const entry = UML_STRUCTURE_ENTRIES.find((e) => e.id === id);
      expect(entry?.size, id).toEqual({ w, h });
    }
  });

  it('keeps the legacy items and add_node targets', () => {
    const byId = (id: string) => UML_STRUCTURE_ENTRIES.find((e) => e.id === id);
    expect(byId('uml-class')?.item).toEqual({ type: 'class', shape: 'class' });
    expect(byId('uml-interface')?.item).toEqual({ type: 'class', shape: 'interface' });
    expect(byId('uml-enumeration')?.geometry).toBe('class-box');
    expect(byId('uml-object')?.match).toEqual({ kind: 'object' });
    expect(byId('uml-abstract')?.match).toEqual({ stereotype: 'abstract' });
    expect(byId('uml-datatype')?.match).toEqual({ stereotype: 'dataType' });
    expect(byId('uml-component-ports')).toMatchObject({
      geometry: 'component',
      params: { ports: 'both' },
      match: { kind: 'component', ports: 'both' },
    });
    expect(byId('uml-artifact')).toMatchObject({ geometry: 'artifact', text: { stereotype: 'artifact' } });
    expect(byId('uml-device')).toMatchObject({ geometry: 'cube', text: { stereotype: 'device' } });
    expect(byId('uml-exec-env')).toMatchObject({ geometry: 'cube', text: { stereotype: 'executionEnvironment' } });
    expect(byId('uml-subject')).toMatchObject({
      kind: 'free',
      item: { type: 'shape', id: 'uml-subject' },
      create: { into: 'shape', base: 'sujeto', fields: { kind: 'subject', z: -1 } },
    });
  });

  it('has exactly one entry with match {kind} for every class kind except class', () => {
    for (const kind of CLASS_KINDS) {
      if (kind === 'class') continue;
      const exact = UML_STRUCTURE_ENTRIES.filter(
        (e) => e.kind === 'class' && Object.keys(e.match).length === 1 && e.match.kind === kind,
      );
      expect(exact, kind).toHaveLength(1);
    }
  });

  it('carries Spanish and English keywords for the new shapes', () => {
    const keywords = (id: string): readonly string[] => UML_STRUCTURE_ENTRIES.find((e) => e.id === id)?.keywords ?? [];
    expect(keywords('uml-abstract')).toEqual(expect.arrayContaining(['clase abstracta', 'abstract class']));
    expect(keywords('uml-provided-interface')).toEqual(expect.arrayContaining(['piruleta', 'lollipop', 'interfaz provista', 'provided interface']));
    expect(keywords('uml-required-interface')).toEqual(expect.arrayContaining(['socket', 'interfaz requerida', 'required interface']));
    expect(keywords('uml-subject')).toEqual(expect.arrayContaining(['limite del sistema', 'system boundary', 'subject']));
    expect(keywords('uml-device')).toEqual(expect.arrayContaining(['dispositivo', 'device']));
    expect(keywords('uml-exec-env')).toEqual(expect.arrayContaining(['entorno de ejecucion', 'execution environment']));
    expect(keywords('uml-artifact')).toEqual(expect.arrayContaining(['artefacto', 'artifact']));
  });
});

describe('uml relationship looks and edge presets', () => {
  it('defines all 11 relation kinds with the exact table look', () => {
    expect(Object.keys(CLASS_RELATION_LOOK).sort()).toEqual([...CLASS_RELATION_KINDS].sort());
    for (const kind of CLASS_RELATION_KINDS) {
      expect(CLASS_RELATION_LOOK[kind], kind).toEqual(LOOK_TABLE[kind]);
    }
  });

  it('creates one preset per kind with the same edge look and resolves it through edgePreset()', () => {
    expect(UML_EDGE_PRESETS.map((p) => p.id)).toEqual(CLASS_RELATION_KINDS.map((k) => `rel-${k}`));
    for (const kind of CLASS_RELATION_KINDS) {
      const look = CLASS_RELATION_LOOK[kind];
      const preset = UML_EDGE_PRESETS.find((p) => p.id === `rel-${kind}`);
      expect(preset, kind).toBeDefined();
      if (!preset) continue;
      expect(edgePreset(preset.id)).toBe(preset);
      expect(preset).toMatchObject({
        id: `rel-${kind}`,
        label: look.label,
        family: 'uml-structure',
        relation: kind,
      });
      expect(preset.edge, kind).toEqual({
        start: look.start ?? 'none',
        end: look.end ?? 'none',
        line: look.line,
        ...(look.text !== undefined ? { label: look.text } : {}),
      });
      expect(preset.keywords.length).toBeGreaterThan(0);
      for (const keyword of preset.keywords) expect(keyword).toBe(keyword.toLowerCase());
    }
  });

  it('searches relation presets with Spanish and English keywords', () => {
    const keywords = (id: string): readonly string[] => UML_EDGE_PRESETS.find((p) => p.id === id)?.keywords ?? [];
    expect(keywords('rel-composition')).toEqual(expect.arrayContaining(['composicion', 'composition', 'rombo relleno']));
    expect(keywords('rel-inheritance')).toEqual(expect.arrayContaining(['generalizacion', 'herencia', 'inheritance']));
    expect(keywords('rel-implementation')).toEqual(expect.arrayContaining(['realizacion', 'implementacion', 'realization']));
    expect(keywords('rel-include')).toEqual(expect.arrayContaining(['incluir', 'include']));
    expect(keywords('rel-extend')).toEqual(expect.arrayContaining(['extender', 'extend']));
    expect(keywords('rel-anchor')).toEqual(expect.arrayContaining(['ancla', 'nota', 'anchor']));
  });
});
