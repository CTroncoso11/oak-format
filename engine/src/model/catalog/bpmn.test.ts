import { describe, expect, it } from 'vitest';
import { catalogEntry, catalogEntryOf, catalogSections, edgePreset } from '../catalog.js';
import type { ShapeGeometry } from '../kinds.js';
import { BPMN_EDGE_PRESETS, BPMN_ENTRIES } from './bpmn.js';
import { checkEntries } from '../../test-utils/catalog-conformance.js';

interface ExpectedEntry {
  id: string;
  geometry: ShapeGeometry;
  params?: Record<string, string | number | boolean>;
  size: { w: number; h: number };
  priority: 'M' | 'S';
  match: Record<string, string>;
  fields: Record<string, string>;
}

const TASK = { w: 120, h: 80 };
const EVENT = { w: 40, h: 40 };
const GATEWAY = { w: 50, h: 50 };
const OBJECT = { w: 40, h: 60 };
const STORE = { w: 60, h: 60 };

const EXPECTED: readonly ExpectedEntry[] = [
  { id: 'bpmn-task', geometry: 'bpmn-task', size: TASK, priority: 'M', match: { kind: 'bpmn-task' }, fields: { kind: 'bpmn-task', label: 'Tarea' } },
  {
    id: 'bpmn-task-user',
    geometry: 'bpmn-task',
    params: { marker: 'user' },
    size: TASK,
    priority: 'M',
    match: { kind: 'bpmn-task', marker: 'user' },
    fields: { kind: 'bpmn-task', marker: 'user', label: 'Tarea de usuario' },
  },
  {
    id: 'bpmn-task-service',
    geometry: 'bpmn-task',
    params: { marker: 'service' },
    size: TASK,
    priority: 'M',
    match: { kind: 'bpmn-task', marker: 'service' },
    fields: { kind: 'bpmn-task', marker: 'service', label: 'Tarea de servicio' },
  },
  {
    id: 'bpmn-task-script',
    geometry: 'bpmn-task',
    params: { marker: 'script' },
    size: TASK,
    priority: 'S',
    match: { kind: 'bpmn-task', marker: 'script' },
    fields: { kind: 'bpmn-task', marker: 'script', label: 'Tarea de script' },
  },
  {
    id: 'bpmn-task-manual',
    geometry: 'bpmn-task',
    params: { marker: 'manual' },
    size: TASK,
    priority: 'S',
    match: { kind: 'bpmn-task', marker: 'manual' },
    fields: { kind: 'bpmn-task', marker: 'manual', label: 'Tarea manual' },
  },
  {
    id: 'bpmn-task-send',
    geometry: 'bpmn-task',
    params: { marker: 'send' },
    size: TASK,
    priority: 'S',
    match: { kind: 'bpmn-task', marker: 'send' },
    fields: { kind: 'bpmn-task', marker: 'send', label: 'Tarea de envío' },
  },
  {
    id: 'bpmn-task-receive',
    geometry: 'bpmn-task',
    params: { marker: 'receive' },
    size: TASK,
    priority: 'S',
    match: { kind: 'bpmn-task', marker: 'receive' },
    fields: { kind: 'bpmn-task', marker: 'receive', label: 'Tarea de recepción' },
  },
  {
    id: 'bpmn-task-rule',
    geometry: 'bpmn-task',
    params: { marker: 'rule' },
    size: TASK,
    priority: 'S',
    match: { kind: 'bpmn-task', marker: 'rule' },
    fields: { kind: 'bpmn-task', marker: 'rule', label: 'Regla de negocio' },
  },
  {
    id: 'bpmn-subprocess',
    geometry: 'bpmn-task',
    params: { expand: true },
    size: TASK,
    priority: 'M',
    match: { kind: 'bpmn-subprocess' },
    fields: { kind: 'bpmn-subprocess', label: 'Subproceso' },
  },
  {
    id: 'bpmn-call',
    geometry: 'bpmn-task',
    params: { thick: true },
    size: TASK,
    priority: 'S',
    match: { kind: 'bpmn-call' },
    fields: { kind: 'bpmn-call', label: 'Actividad de llamada' },
  },
  {
    id: 'bpmn-start',
    geometry: 'bpmn-event',
    params: { outline: 'start' },
    size: EVENT,
    priority: 'M',
    match: { kind: 'bpmn-event', marker: 'start' },
    fields: { kind: 'bpmn-event', marker: 'start', label: 'Inicio' },
  },
  {
    id: 'bpmn-start-message',
    geometry: 'bpmn-event',
    params: { outline: 'start', symbol: 'message' },
    size: EVENT,
    priority: 'M',
    match: { kind: 'bpmn-event', marker: 'start-message' },
    fields: { kind: 'bpmn-event', marker: 'start-message', label: 'Inicio de mensaje' },
  },
  {
    id: 'bpmn-start-timer',
    geometry: 'bpmn-event',
    params: { outline: 'start', symbol: 'timer' },
    size: EVENT,
    priority: 'M',
    match: { kind: 'bpmn-event', marker: 'start-timer' },
    fields: { kind: 'bpmn-event', marker: 'start-timer', label: 'Inicio de temporizador' },
  },
  {
    id: 'bpmn-start-signal',
    geometry: 'bpmn-event',
    params: { outline: 'start', symbol: 'signal' },
    size: EVENT,
    priority: 'S',
    match: { kind: 'bpmn-event', marker: 'start-signal' },
    fields: { kind: 'bpmn-event', marker: 'start-signal', label: 'Inicio de señal' },
  },
  {
    id: 'bpmn-start-conditional',
    geometry: 'bpmn-event',
    params: { outline: 'start', symbol: 'conditional' },
    size: EVENT,
    priority: 'S',
    match: { kind: 'bpmn-event', marker: 'start-conditional' },
    fields: { kind: 'bpmn-event', marker: 'start-conditional', label: 'Inicio condicional' },
  },
  {
    id: 'bpmn-intermediate',
    geometry: 'bpmn-event',
    params: { outline: 'catch' },
    size: EVENT,
    priority: 'M',
    match: { kind: 'bpmn-event', marker: 'intermediate' },
    fields: { kind: 'bpmn-event', marker: 'intermediate', label: 'Evento intermedio' },
  },
  {
    id: 'bpmn-catch-message',
    geometry: 'bpmn-event',
    params: { outline: 'catch', symbol: 'message' },
    size: EVENT,
    priority: 'M',
    match: { kind: 'bpmn-event', marker: 'catch-message' },
    fields: { kind: 'bpmn-event', marker: 'catch-message', label: 'Recibir mensaje' },
  },
  {
    id: 'bpmn-throw-message',
    geometry: 'bpmn-event',
    params: { outline: 'throw', symbol: 'message' },
    size: EVENT,
    priority: 'M',
    match: { kind: 'bpmn-event', marker: 'throw-message' },
    fields: { kind: 'bpmn-event', marker: 'throw-message', label: 'Enviar mensaje' },
  },
  {
    id: 'bpmn-catch-timer',
    geometry: 'bpmn-event',
    params: { outline: 'catch', symbol: 'timer' },
    size: EVENT,
    priority: 'M',
    match: { kind: 'bpmn-event', marker: 'catch-timer' },
    fields: { kind: 'bpmn-event', marker: 'catch-timer', label: 'Temporizador' },
  },
  {
    id: 'bpmn-catch-error',
    geometry: 'bpmn-event',
    params: { outline: 'catch', symbol: 'error' },
    size: EVENT,
    priority: 'S',
    match: { kind: 'bpmn-event', marker: 'catch-error' },
    fields: { kind: 'bpmn-event', marker: 'catch-error', label: 'Error' },
  },
  {
    id: 'bpmn-catch-signal',
    geometry: 'bpmn-event',
    params: { outline: 'catch', symbol: 'signal' },
    size: EVENT,
    priority: 'S',
    match: { kind: 'bpmn-event', marker: 'catch-signal' },
    fields: { kind: 'bpmn-event', marker: 'catch-signal', label: 'Recibir señal' },
  },
  {
    id: 'bpmn-throw-signal',
    geometry: 'bpmn-event',
    params: { outline: 'throw', symbol: 'signal' },
    size: EVENT,
    priority: 'S',
    match: { kind: 'bpmn-event', marker: 'throw-signal' },
    fields: { kind: 'bpmn-event', marker: 'throw-signal', label: 'Enviar señal' },
  },
  {
    id: 'bpmn-catch-link',
    geometry: 'bpmn-event',
    params: { outline: 'catch', symbol: 'link' },
    size: EVENT,
    priority: 'S',
    match: { kind: 'bpmn-event', marker: 'catch-link' },
    fields: { kind: 'bpmn-event', marker: 'catch-link', label: 'Recibir enlace' },
  },
  {
    id: 'bpmn-throw-link',
    geometry: 'bpmn-event',
    params: { outline: 'throw', symbol: 'link' },
    size: EVENT,
    priority: 'S',
    match: { kind: 'bpmn-event', marker: 'throw-link' },
    fields: { kind: 'bpmn-event', marker: 'throw-link', label: 'Enviar enlace' },
  },
  {
    id: 'bpmn-end',
    geometry: 'bpmn-event',
    params: { outline: 'end' },
    size: EVENT,
    priority: 'M',
    match: { kind: 'bpmn-event', marker: 'end' },
    fields: { kind: 'bpmn-event', marker: 'end', label: 'Fin' },
  },
  {
    id: 'bpmn-end-message',
    geometry: 'bpmn-event',
    params: { outline: 'end', symbol: 'message' },
    size: EVENT,
    priority: 'M',
    match: { kind: 'bpmn-event', marker: 'end-message' },
    fields: { kind: 'bpmn-event', marker: 'end-message', label: 'Fin de mensaje' },
  },
  {
    id: 'bpmn-end-error',
    geometry: 'bpmn-event',
    params: { outline: 'end', symbol: 'error' },
    size: EVENT,
    priority: 'M',
    match: { kind: 'bpmn-event', marker: 'end-error' },
    fields: { kind: 'bpmn-event', marker: 'end-error', label: 'Fin de error' },
  },
  {
    id: 'bpmn-end-terminate',
    geometry: 'bpmn-event',
    params: { outline: 'end', symbol: 'terminate' },
    size: EVENT,
    priority: 'M',
    match: { kind: 'bpmn-event', marker: 'end-terminate' },
    fields: { kind: 'bpmn-event', marker: 'end-terminate', label: 'Fin de terminación' },
  },
  {
    id: 'bpmn-end-signal',
    geometry: 'bpmn-event',
    params: { outline: 'end', symbol: 'signal' },
    size: EVENT,
    priority: 'S',
    match: { kind: 'bpmn-event', marker: 'end-signal' },
    fields: { kind: 'bpmn-event', marker: 'end-signal', label: 'Fin de señal' },
  },
  {
    id: 'bpmn-gw-exclusive',
    geometry: 'bpmn-gateway',
    params: { type: 'exclusive' },
    size: GATEWAY,
    priority: 'M',
    match: { kind: 'bpmn-gateway', marker: 'exclusive' },
    fields: { kind: 'bpmn-gateway', marker: 'exclusive', label: 'Compuerta exclusiva' },
  },
  {
    id: 'bpmn-gw-parallel',
    geometry: 'bpmn-gateway',
    params: { type: 'parallel' },
    size: GATEWAY,
    priority: 'M',
    match: { kind: 'bpmn-gateway', marker: 'parallel' },
    fields: { kind: 'bpmn-gateway', marker: 'parallel', label: 'Compuerta paralela' },
  },
  {
    id: 'bpmn-gw-inclusive',
    geometry: 'bpmn-gateway',
    params: { type: 'inclusive' },
    size: GATEWAY,
    priority: 'M',
    match: { kind: 'bpmn-gateway', marker: 'inclusive' },
    fields: { kind: 'bpmn-gateway', marker: 'inclusive', label: 'Compuerta inclusiva' },
  },
  {
    id: 'bpmn-gw-event',
    geometry: 'bpmn-gateway',
    params: { type: 'event-based' },
    size: GATEWAY,
    priority: 'M',
    match: { kind: 'bpmn-gateway', marker: 'event-based' },
    fields: { kind: 'bpmn-gateway', marker: 'event-based', label: 'Compuerta basada en eventos' },
  },
  {
    id: 'bpmn-gw-complex',
    geometry: 'bpmn-gateway',
    params: { type: 'complex' },
    size: GATEWAY,
    priority: 'S',
    match: { kind: 'bpmn-gateway', marker: 'complex' },
    fields: { kind: 'bpmn-gateway', marker: 'complex', label: 'Compuerta compleja' },
  },
  {
    id: 'bpmn-data-object',
    geometry: 'bpmn-data-object',
    size: OBJECT,
    priority: 'M',
    match: { kind: 'bpmn-data-object' },
    fields: { kind: 'bpmn-data-object', label: 'Objeto de datos' },
  },
  {
    id: 'bpmn-data-input',
    geometry: 'bpmn-data-object',
    params: { io: 'input' },
    size: OBJECT,
    priority: 'S',
    match: { kind: 'bpmn-data-object', marker: 'input' },
    fields: { kind: 'bpmn-data-object', marker: 'input', label: 'Entrada de datos' },
  },
  {
    id: 'bpmn-data-output',
    geometry: 'bpmn-data-object',
    params: { io: 'output' },
    size: OBJECT,
    priority: 'S',
    match: { kind: 'bpmn-data-object', marker: 'output' },
    fields: { kind: 'bpmn-data-object', marker: 'output', label: 'Salida de datos' },
  },
  {
    id: 'bpmn-data-store',
    geometry: 'bpmn-data-store',
    size: STORE,
    priority: 'M',
    match: { kind: 'bpmn-data-store' },
    fields: { kind: 'bpmn-data-store', label: 'Almacén de datos' },
  },
];

const PRESETS = [
  { id: 'bpmn-sequence', label: 'Flujo de secuencia', edge: { kind: 'flow' } },
  { id: 'bpmn-message', label: 'Flujo de mensaje', edge: { kind: 'message' } },
  { id: 'bpmn-association', label: 'Asociación', edge: { kind: 'association' } },
  { id: 'bpmn-conditional', label: 'Flujo condicional', edge: { start: 'diamond', end: 'arrow' } },
  { id: 'bpmn-default', label: 'Flujo por defecto', edge: { start: 'slash', end: 'arrow' } },
] as const;

describe('bpmn catalog entries', () => {
  checkEntries(BPMN_ENTRIES, ['bpmn-']);

  it('lists the 38 entries of the table in order', () => {
    expect(BPMN_ENTRIES.map((e) => e.id)).toEqual(EXPECTED.map((e) => e.id));
    expect(BPMN_ENTRIES).toHaveLength(38);
  });

  it('matches every id, geometry, params, size, priority, match and create fields', () => {
    for (const spec of EXPECTED) {
      const entry = catalogEntry(spec.id);
      expect(entry, spec.id).toBeDefined();
      if (!entry) continue;
      expect(entry).toMatchObject({
        id: spec.id,
        kind: 'flow',
        family: 'bpmn',
        priority: spec.priority,
        item: { type: 'shape', id: spec.id },
        geometry: spec.geometry,
        size: spec.size,
        aspect: 'free',
        match: spec.match,
        create: { into: 'node', base: entry.label, fields: spec.fields },
      });
      if (spec.params === undefined) expect(entry.params, spec.id).toBeUndefined();
      else expect(entry.params, spec.id).toEqual(spec.params);
    }
  });

  it('has a unique match per entry, covering the seven BPMN kinds', () => {
    const keys = BPMN_ENTRIES.map((e) => JSON.stringify(e.match));
    expect(new Set(keys).size).toBe(BPMN_ENTRIES.length);
    const kinds = new Set(BPMN_ENTRIES.map((e) => e.match.kind));
    for (const kind of ['bpmn-task', 'bpmn-subprocess', 'bpmn-call', 'bpmn-event', 'bpmn-gateway', 'bpmn-data-object', 'bpmn-data-store']) {
      expect(kinds.has(kind), kind).toBe(true);
    }
  });

  it('picks the most specific entry for a node', () => {
    expect(catalogEntryOf('flow', { kind: 'bpmn-event', marker: 'end-error' })).toBe(catalogEntry('bpmn-end-error'));
    expect(catalogEntryOf('flow', { kind: 'bpmn-event', marker: 'end-error' })?.id).toBe('bpmn-end-error');
    expect(catalogEntryOf('flow', { kind: 'bpmn-task', marker: 'user' })?.id).toBe('bpmn-task-user');
    expect(catalogEntryOf('flow', { kind: 'bpmn-task' })?.id).toBe('bpmn-task');
  });

  it('sorts M before S in the BPMN section', () => {
    const section = catalogSections('flow', new Set(['bpmn'])).find((s) => s.family === 'bpmn');
    const entries = (section?.entries ?? []).filter((e) => e.id.startsWith('bpmn-'));
    expect(entries).toHaveLength(38);
    const firstS = entries.findIndex((e) => e.priority === 'S');
    expect(firstS).toBeGreaterThan(0);
    expect(entries.slice(firstS).every((e) => e.priority === 'S')).toBe(true);
    expect(entries.slice(0, firstS).every((e) => e.priority === 'M')).toBe(true);
    expect(section?.edges).toEqual(BPMN_EDGE_PRESETS);
  });

  it('resolves the five edge presets through edgePreset()', () => {
    expect(BPMN_EDGE_PRESETS.map((p) => p.id)).toEqual(PRESETS.map((p) => p.id));
    for (const expected of PRESETS) {
      const preset = edgePreset(expected.id);
      expect(preset, expected.id).toBeDefined();
      expect(preset).toMatchObject({ id: expected.id, label: expected.label, family: 'bpmn', edge: expected.edge });
      expect(preset).toBe(BPMN_EDGE_PRESETS.find((p) => p.id === expected.id));
      expect(preset?.relation).toBeUndefined();
    }
  });
});
