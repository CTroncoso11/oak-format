import { describe, expect, it } from 'vitest';
import type { Size } from '../edit/placement.js';
import { FLOWCHART_ENTRIES } from './flowchart.js';
import type { CatalogEntry } from './types.js';
import { checkEntries } from '../../test-utils/catalog-conformance.js';

const TABLE: readonly (readonly [string, string, Size, string, boolean])[] = [
  ['flow-process', 'Proceso', { w: 120, h: 60 }, 'rounded', false],
  ['flow-decision', 'Decisión', { w: 120, h: 80 }, 'diamond', false],
  ['flow-terminator', 'Terminador (Inicio/Fin)', { w: 120, h: 60 }, 'stadium', false],
  ['flow-data', 'Datos (E/S)', { w: 120, h: 60 }, 'parallelogram', false],
  ['flow-document', 'Documento', { w: 120, h: 80 }, 'document', false],
  ['flow-multi-document', 'Multidocumento', { w: 120, h: 80 }, 'multi-document', false],
  ['flow-predefined', 'Proceso predefinido', { w: 120, h: 60 }, 'predefined', false],
  ['flow-database', 'Base de datos', { w: 120, h: 80 }, 'cylinder', false],
  ['flow-manual-input', 'Entrada manual', { w: 120, h: 60 }, 'manual-input', false],
  ['flow-manual-operation', 'Operación manual', { w: 120, h: 60 }, 'manual-operation', false],
  ['flow-preparation', 'Preparación', { w: 120, h: 60 }, 'hexagon', false],
  ['flow-connector', 'Conector', { w: 40, h: 40 }, 'circle', true],
  ['flow-off-page', 'Conector fuera de página', { w: 56, h: 60 }, 'off-page', false],
  ['flow-delay', 'Retraso', { w: 120, h: 60 }, 'delay', false],
  ['flow-display', 'Visualización', { w: 120, h: 60 }, 'display', false],
  ['flow-annotation', 'Nota / anotación', { w: 120, h: 60 }, 'annotation', false],
  ['flow-fork-join', 'Fork/Join', { w: 80, h: 8 }, 'bar', false],
  ['flow-loop-limit', 'Límite de bucle', { w: 120, h: 60 }, 'loop-limit', false],
  ['flow-internal-storage', 'Almacenamiento interno', { w: 100, h: 80 }, 'internal-storage', false],
  ['flow-stored-data', 'Datos almacenados', { w: 120, h: 60 }, 'stored-data', false],
  ['flow-direct-data', 'Acceso directo', { w: 120, h: 60 }, 'direct-data', false],
  ['flow-sequential-data', 'Acceso secuencial', { w: 80, h: 80 }, 'sequential-data', true],
  ['flow-sort', 'Ordenar', { w: 80, h: 80 }, 'sort', false],
  ['flow-collate', 'Intercalar', { w: 80, h: 80 }, 'collate', false],
  ['flow-merge', 'Fusionar', { w: 100, h: 80 }, 'merge', false],
  ['flow-extract', 'Extraer', { w: 100, h: 80 }, 'extract', false],
  ['flow-or', 'O', { w: 60, h: 60 }, 'or', true],
  ['flow-summing-junction', 'Unión sumadora', { w: 60, h: 60 }, 'summing-junction', true],
  ['flow-punched-card', 'Tarjeta perforada', { w: 120, h: 60 }, 'punched-card', false],
  ['flow-paper-tape', 'Cinta perforada', { w: 120, h: 60 }, 'paper-tape', false],
  ['flow-parallel-mode', 'Modo paralelo', { w: 120, h: 30 }, 'parallel-mode', false],
  ['dfd-process', 'Proceso (DFD)', { w: 100, h: 100 }, 'circle', true],
  ['dfd-external', 'Entidad externa', { w: 120, h: 60 }, 'rect', false],
  ['dfd-store', 'Almacén de datos', { w: 120, h: 50 }, 'data-store-open', false],
];

const OWNED_KINDS = [
  'action', 'decision', 'terminator', 'data', 'document', 'multi-document', 'predefined', 'database',
  'manual-input', 'manual-operation', 'preparation', 'connector', 'off-page', 'delay', 'display', 'annotation', 'fork',
  'loop-limit', 'internal-storage', 'stored-data', 'direct-data', 'sequential-data', 'sort', 'collate', 'merge',
  'extract', 'or', 'summing-junction', 'punched-card', 'paper-tape', 'parallel-mode',
  'dfd-process', 'dfd-external', 'dfd-store',
] as const;

const byId = new Map<string, CatalogEntry>(FLOWCHART_ENTRIES.map((entry) => [entry.id, entry]));

describe('flowchart and dfd catalog entries', () => {
  checkEntries(FLOWCHART_ENTRIES, ['flow-', 'dfd-']);

  it('matches every row of the specification table in id, label, size, geometry and aspect', () => {
    expect(FLOWCHART_ENTRIES.map((entry) => entry.id)).toEqual(TABLE.map(([id]) => id));
    for (const [id, label, size, geometry, fixed] of TABLE) {
      const entry = byId.get(id);
      expect(entry, id).toBeDefined();
      expect(entry, id).toMatchObject({
        label,
        size,
        geometry,
        aspect: fixed ? 'fixed' : 'free',
        kind: 'flow',
        priority: id.startsWith('dfd-') ? 'M' : ['flow-internal-storage', 'flow-stored-data', 'flow-direct-data', 'flow-sequential-data', 'flow-sort', 'flow-collate', 'flow-merge', 'flow-extract', 'flow-or', 'flow-summing-junction', 'flow-punched-card', 'flow-paper-tape', 'flow-parallel-mode'].includes(id) ? 'S' : 'M',
      });
    }
  });

  it('gives every owned flow kind exactly one entry whose match is {kind}', () => {
    for (const kind of OWNED_KINDS) {
      const hits = FLOWCHART_ENTRIES.filter((entry) => JSON.stringify(entry.match) === JSON.stringify({ kind }));
      expect(hits.filter((entry) => entry.match.kind === kind), kind).toHaveLength(1);
    }
    const kinds = FLOWCHART_ENTRIES.map((entry) => entry.match.kind);
    expect(new Set(kinds).size).toBe(FLOWCHART_ENTRIES.length);
  });

  it('keeps the extra families and connector text options', () => {
    expect(byId.get('flow-process')?.alsoIn).toEqual(['uml-activity']);
    expect(byId.get('flow-decision')?.alsoIn).toEqual(['uml-activity']);
    expect(byId.get('flow-fork-join')?.alsoIn).toEqual(['uml-activity']);
    expect(byId.get('flow-annotation')?.alsoIn).toEqual(['bpmn']);
    for (const entry of FLOWCHART_ENTRIES) {
      if (!['flow-process', 'flow-decision', 'flow-fork-join', 'flow-annotation'].includes(entry.id)) {
        expect(entry.alsoIn, entry.id).toBeUndefined();
      }
    }
    expect(byId.get('flow-connector')?.text).toEqual({ maxLines: 2 });
  });

  it('uses flowchart and dfd families and orders M before S per family', () => {
    for (const entry of FLOWCHART_ENTRIES) {
      expect(entry.family).toBe(entry.id.startsWith('dfd-') ? 'dfd' : 'flowchart');
    }
    for (const family of ['flowchart', 'dfd']) {
      const priorities = FLOWCHART_ENTRIES.filter((entry) => entry.family === family).map((entry) => entry.priority);
      expect(priorities.indexOf('S') === -1 || priorities.lastIndexOf('M') < priorities.indexOf('S'), family).toBe(true);
    }
  });

  it('provides create defaults for every node entry', () => {
    for (const entry of FLOWCHART_ENTRIES) {
      if (entry.id === 'flow-process' || entry.id === 'flow-decision' || entry.id === 'flow-fork-join') continue;
      expect(entry.create, entry.id).toMatchObject({ into: 'node', base: entry.label, fields: { kind: entry.match.kind } });
      expect(typeof entry.create?.fields.label, entry.id).toBe('string');
    }
  });
});
