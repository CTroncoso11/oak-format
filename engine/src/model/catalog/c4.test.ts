import { describe, expect, it } from 'vitest';
import { checkEntries } from '../../test-utils/catalog-conformance.js';
import { ARCH_KINDS } from '../kinds.js';
import { C4_ENTRIES } from './c4.js';
import type { CatalogEntry } from './types.js';

interface Row {
  id: string;
  label: string;
  size: { w: number; h: number };
  geometry: CatalogEntry['geometry'];
  params?: CatalogEntry['params'];
  priority: 'M' | 'S';
}

const ROWS: readonly Row[] = [
  { id: 'c4-person', label: 'Persona', size: { w: 200, h: 180 }, geometry: 'person', params: { c4Type: 'Person' }, priority: 'M' },
  { id: 'c4-external-person', label: 'Persona externa', size: { w: 200, h: 180 }, geometry: 'person', params: { c4Type: 'Person' }, priority: 'M' },
  { id: 'c4-system', label: 'Sistema de software', size: { w: 240, h: 120 }, geometry: 'rounded', params: { c4Type: 'Software System', arc: 0.1 }, priority: 'M' },
  { id: 'c4-external-system', label: 'Sistema externo', size: { w: 240, h: 120 }, geometry: 'rounded', params: { c4Type: 'Software System', arc: 0.1 }, priority: 'M' },
  { id: 'c4-container', label: 'Contenedor', size: { w: 240, h: 120 }, geometry: 'rounded', params: { c4Type: 'Container', arc: 0.1 }, priority: 'M' },
  { id: 'c4-database', label: 'Contenedor de base de datos', size: { w: 240, h: 120 }, geometry: 'c4-database', params: { c4Type: 'Container' }, priority: 'M' },
  { id: 'c4-queue', label: 'Contenedor: cola de mensajes', size: { w: 240, h: 120 }, geometry: 'c4-queue', params: { c4Type: 'Container' }, priority: 'M' },
  { id: 'c4-webapp', label: 'Contenedor: navegador web', size: { w: 240, h: 160 }, geometry: 'c4-webapp', params: { c4Type: 'Container' }, priority: 'M' },
  { id: 'c4-mobile', label: 'Contenedor: app móvil', size: { w: 140, h: 240 }, geometry: 'c4-mobile', params: { c4Type: 'Container' }, priority: 'M' },
  { id: 'c4-component', label: 'Componente', size: { w: 240, h: 120 }, geometry: 'c4-component', params: { c4Type: 'Component', arc: 0.06 }, priority: 'M' },
  { id: 'c4-boundary', label: 'Límite', size: { w: 0, h: 0 }, geometry: 'boundary', params: { labelAt: 'bottom-left' }, priority: 'M' },
  { id: 'c4-boundary-enterprise', label: 'Límite de empresa', size: { w: 0, h: 0 }, geometry: 'boundary', params: { typeLabel: 'Empresa', labelAt: 'bottom-left' }, priority: 'M' },
  { id: 'c4-boundary-system', label: 'Límite de sistema', size: { w: 0, h: 0 }, geometry: 'boundary', params: { typeLabel: 'Sistema de software', labelAt: 'bottom-left' }, priority: 'M' },
  { id: 'c4-boundary-container', label: 'Límite de contenedor', size: { w: 0, h: 0 }, geometry: 'boundary', params: { typeLabel: 'Contenedor', labelAt: 'bottom-left' }, priority: 'S' },
  { id: 'c4-deployment-node', label: 'Nodo de despliegue', size: { w: 0, h: 0 }, geometry: 'c4-deployment', priority: 'S' },
];

const NODE_KINDS = ARCH_KINDS.filter((kind) => kind !== 'box');
const NEW_ZONE_KINDS = ['enterprise-boundary', 'system-boundary', 'container-boundary', 'deployment-node'] as const;

describe('c4 catalog', () => {
  checkEntries(C4_ENTRIES, ['c4-']);

  it('lists every C4 table row with its id, label, size, geometry, params and priority', () => {
    expect(C4_ENTRIES.map((e) => e.id).sort()).toEqual(ROWS.map((r) => r.id).sort());
    for (const row of ROWS) {
      const entry = C4_ENTRIES.find((e) => e.id === row.id);
      expect(entry, row.id).toBeDefined();
      if (!entry) continue;
      expect(entry.label, row.id).toBe(row.label);
      expect(entry.size, row.id).toEqual(row.size);
      expect(entry.geometry, row.id).toBe(row.geometry);
      expect(entry.params, row.id).toEqual(row.params);
      expect(entry.priority, row.id).toBe(row.priority);
      expect(entry.kind, row.id).toBe('architecture');
      expect(entry.family, row.id).toBe('c4');
      expect(entry.item, row.id).toEqual({ type: 'shape', id: row.id });
    }
  });

  it('keeps M entries before S entries', () => {
    const priorities = C4_ENTRIES.map((e) => e.priority);
    expect(priorities.indexOf('S') === -1 || priorities.lastIndexOf('M') < priorities.indexOf('S')).toBe(true);
  });

  it('gives every architecture node kind except box exactly one entry with a c4Type', () => {
    const nodes = C4_ENTRIES.filter((e) => e.create?.into === 'node');
    expect(nodes).toHaveLength(NODE_KINDS.length);
    for (const kind of NODE_KINDS) {
      const hits = nodes.filter((e) => e.match.kind === kind);
      expect(hits, kind).toHaveLength(1);
      const entry = hits[0];
      if (!entry) continue;
      expect(Object.keys(entry.match), kind).toEqual(['kind']);
      expect(entry.create?.fields.kind, kind).toBe(kind);
      expect(typeof entry.create?.fields.title, kind).toBe('string');
      expect(['Person', 'Software System', 'Container', 'Component'], kind).toContain(entry.params?.c4Type);
    }
  });

  it('gives every new zone kind one zone entry with a bottom-left labelled boundary or deployment geometry', () => {
    const zones = C4_ENTRIES.filter((e) => e.create?.into === 'zone');
    for (const kind of NEW_ZONE_KINDS) {
      const hits = zones.filter((e) => e.match.kind === kind);
      expect(hits, kind).toHaveLength(1);
      const entry = hits[0];
      if (!entry) continue;
      expect(Object.keys(entry.match), kind).toEqual(['kind']);
      expect(entry.create?.fields).toMatchObject({ kind, title: expect.any(String), nodes: [] });
      if (kind === 'deployment-node') {
        expect(entry.geometry).toBe('c4-deployment');
      } else {
        expect(entry.geometry).toBe('boundary');
        expect(entry.params?.labelAt).toBe('bottom-left');
        expect(typeof entry.params?.typeLabel).toBe('string');
      }
    }
  });

  it('includes the Spanish and English search keywords for the new shapes', () => {
    const keywords = (id: string): readonly string[] => C4_ENTRIES.find((e) => e.id === id)?.keywords ?? [];
    for (const k of ['cola', 'queue', 'mensajes', 'kafka', 'rabbitmq', 'bus']) expect(keywords('c4-queue'), k).toContain(k);
    for (const k of ['navegador', 'web', 'browser', 'spa']) expect(keywords('c4-webapp'), k).toContain(k);
    for (const k of ['movil', 'mobile', 'app']) expect(keywords('c4-mobile'), k).toContain(k);
    for (const k of ['limite de empresa', 'enterprise boundary', 'empresa', 'enterprise', 'boundary']) {
      expect(keywords('c4-boundary-enterprise'), k).toContain(k);
    }
    for (const k of ['nodo de despliegue', 'deployment node', 'despliegue', 'deployment']) {
      expect(keywords('c4-deployment-node'), k).toContain(k);
    }
  });
});
