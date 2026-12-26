import { describe, expect, it } from 'vitest';
import { catalogEntryOf, catalogEntryOfShape, type CatalogEntry } from '../catalog.js';
import { checkEntries } from '../../test-utils/catalog-conformance.js';
import { UML_BEHAVIOR_ENTRIES } from './uml-behavior.js';

const TABLE: readonly (readonly [string, number, number])[] = [
  ['act-call-behavior', 120, 60],
  ['act-object-node', 120, 50],
  ['act-pin', 14, 14],
  ['act-send-signal', 120, 50],
  ['act-accept-event', 120, 50],
  ['act-accept-time', 30, 40],
  ['act-flow-final', 24, 24],
  ['act-expansion', 260, 160],
  ['state-join', 80, 8],
  ['state-junction', 14, 14],
  ['state-history', 28, 28],
  ['state-deep-history', 28, 28],
  ['state-entry', 18, 18],
  ['state-exit', 18, 18],
  ['state-terminate', 20, 20],
  ['seq-lifeline', 100, 300],
  ['seq-activation', 12, 80],
  ['seq-destroy', 24, 24],
  ['seq-fragment', 320, 160],
  ['seq-frame', 360, 240],
  ['seq-gate', 10, 10],
  ['seq-msg-sync', 160, 0],
  ['seq-msg-async', 160, 0],
  ['seq-msg-reply', 160, 0],
];

const MOVED_STATE_IDS = ['state-state', 'state-start', 'state-end', 'state-choice', 'state-fork', 'state-composite'];
const NEW_FLOW_KINDS = ['call-behavior', 'object-node', 'pin', 'send-signal', 'accept-event', 'accept-time', 'flow-final'];
const STATE_KIND_IDS: readonly (readonly [string, string])[] = [
  ['join', 'state-join'],
  ['junction', 'state-junction'],
  ['history', 'state-history'],
  ['deep-history', 'state-deep-history'],
  ['entry-point', 'state-entry'],
  ['exit-point', 'state-exit'],
  ['terminate', 'state-terminate'],
];

const byId = (id: string): CatalogEntry | undefined => UML_BEHAVIOR_ENTRIES.find((e) => e.id === id);
const keywordsOf = (id: string): readonly string[] => byId(id)?.keywords ?? [];

describe('uml-behavior catalog entries', () => {
  checkEntries(UML_BEHAVIOR_ENTRIES, ['act-', 'state-', 'seq-']);

  it('has every row of the table with its exact size', () => {
    for (const [id, w, h] of TABLE) {
      const entry = byId(id);
      expect(entry, id).toBeDefined();
      expect(entry?.size, id).toEqual({ w, h });
    }
    expect(UML_BEHAVIOR_ENTRIES).toHaveLength(MOVED_STATE_IDS.length + TABLE.length);
  });

  it('keeps the moved state entries with their ids, items and geometry', () => {
    expect(UML_BEHAVIOR_ENTRIES.slice(0, MOVED_STATE_IDS.length).map((e) => e.id)).toEqual(MOVED_STATE_IDS);
    expect(byId('state-state')).toMatchObject({
      kind: 'state',
      family: 'uml-state',
      item: { type: 'state', shape: 'state' },
      geometry: 'rounded',
      match: {},
    });
    expect(byId('state-start')).toMatchObject({ item: { type: 'state', shape: 'start' }, geometry: 'circle-solid', match: { kind: 'start' } });
    expect(byId('state-end')).toMatchObject({ item: { type: 'state', shape: 'end' }, geometry: 'circle-end', match: { kind: 'end' } });
    expect(byId('state-choice')).toMatchObject({ item: { type: 'state', shape: 'choice' }, geometry: 'diamond', match: { kind: 'choice' } });
    expect(byId('state-fork')).toMatchObject({ item: { type: 'state', shape: 'fork' }, geometry: 'bar', match: { kind: 'fork' } });
    expect(byId('state-composite')).toMatchObject({
      item: { type: 'state', shape: 'composite' },
      geometry: 'composite',
      match: {},
    });
    for (const id of MOVED_STATE_IDS) expect(byId(id)?.family).toBe('uml-state');
  });

  it('has exactly one match {kind} entry for every new flow and state kind', () => {
    for (const kind of NEW_FLOW_KINDS) {
      const exact = UML_BEHAVIOR_ENTRIES.filter(
        (e) => e.kind === 'flow' && Object.keys(e.match).length === 1 && e.match.kind === kind,
      );
      expect(exact, kind).toHaveLength(1);
      expect(exact[0]?.family).toBe('uml-activity');
      const rebuilt = catalogEntryOf('flow', { id: 'n', ...(exact[0]?.create?.fields ?? {}) });
      expect(rebuilt?.id, kind).toBe(exact[0]?.id);
    }
    for (const [kind, id] of STATE_KIND_IDS) {
      const exact = UML_BEHAVIOR_ENTRIES.filter(
        (e) => e.kind === 'state' && Object.keys(e.match).length === 1 && e.match.kind === kind,
      );
      expect(exact, kind).toHaveLength(1);
      expect(exact[0]?.id, kind).toBe(id);
      expect(exact[0]?.family).toBe('uml-state');
      const rebuilt = catalogEntryOf('state', { id: 'n', ...(exact[0]?.create?.fields ?? {}) });
      expect(rebuilt?.id, kind).toBe(id);
    }
  });

  it('creates activity nodes, state nodes and free shapes from the right entry', () => {
    for (const id of ['act-call-behavior', 'act-object-node', 'act-pin', 'act-send-signal', 'act-accept-event', 'act-accept-time', 'act-flow-final']) {
      const entry = byId(id);
      expect(entry?.kind, id).toBe('flow');
      expect(entry?.family, id).toBe('uml-activity');
      expect(entry?.create?.into, id).toBe('node');
      expect(typeof entry?.create?.fields.label, id).toBe('string');
    }
    for (const [, id] of STATE_KIND_IDS) {
      const entry = byId(id);
      expect(entry?.create, id).toMatchObject({ into: 'node', fields: { kind: entry?.match.kind } });
    }
    expect(byId('act-expansion')).toMatchObject({
      kind: 'free',
      family: 'uml-activity',
      geometry: 'expansion-region',
      create: { into: 'shape', base: 'region', fields: { kind: 'expansion-region', z: -1 } },
    });
    expect(catalogEntryOfShape({ id: 's', x: 0, y: 0, ...(byId('act-expansion')?.create?.fields ?? {}) })).toBe(byId('act-expansion'));
    for (const id of ['seq-lifeline', 'seq-activation', 'seq-destroy', 'seq-fragment', 'seq-frame', 'seq-gate', 'seq-msg-sync', 'seq-msg-async', 'seq-msg-reply']) {
      const entry = byId(id);
      expect(entry?.kind, id).toBe('free');
      expect(entry?.family, id).toBe('uml-sequence');
      expect(entry?.create?.into, id).toBe('shape');
      expect(catalogEntryOfShape({ id: 's', x: 0, y: 0, ...(entry?.create?.fields ?? {}) }), id).toBe(entry);
    }
    expect(byId('seq-fragment')?.create?.fields).toMatchObject({ kind: 'fragment', text: 'alt [condición]' });
    expect(byId('seq-frame')?.create?.fields).toMatchObject({ kind: 'interaction-frame', text: 'sd Interacción' });
  });

  it('defines the message presets as arrow shapes with the right end markers', () => {
    const sync = byId('seq-msg-sync');
    expect(sync).toMatchObject({
      geometry: 'line',
      params: { end: 'arrow' },
      match: { kind: 'arrow', end: 'arrow' },
      create: { into: 'shape', fields: { kind: 'arrow', end: 'arrow' } },
    });
    const async = byId('seq-msg-async');
    expect(async).toMatchObject({
      geometry: 'line',
      params: { end: 'open' },
      match: { kind: 'arrow', end: 'open' },
      create: { into: 'shape', fields: { kind: 'arrow', end: 'open' } },
    });
    const reply = byId('seq-msg-reply');
    expect(reply).toMatchObject({
      geometry: 'line',
      params: { line: 'dashed', end: 'open' },
      match: { kind: 'arrow', line: 'dashed', end: 'open' },
      create: { into: 'shape', fields: { kind: 'arrow', line: 'dashed', end: 'open' } },
    });
    for (const id of ['seq-msg-sync', 'seq-msg-async', 'seq-msg-reply']) {
      expect(byId(id)?.params?.start, id).toBe('none');
      expect(byId(id)?.size).toEqual({ w: 160, h: 0 });
    }
  });

  it('orders must entries before should entries in every family of the file', () => {
    for (const family of ['uml-activity', 'uml-state', 'uml-sequence'] as const) {
      const priorities = UML_BEHAVIOR_ENTRIES.filter((e) => e.family === family).map((e) => e.priority);
      expect(priorities.indexOf('S') === -1 || priorities.lastIndexOf('M') < priorities.indexOf('S'), family).toBe(true);
    }
    expect(byId('seq-gate')?.priority).toBe('S');
    for (const entry of UML_BEHAVIOR_ENTRIES) {
      if (entry.id !== 'seq-gate') expect(entry.priority, entry.id).toBe('M');
    }
  });

  it('carries Spanish and English keywords for the new shapes', () => {
    expect(keywordsOf('act-send-signal')).toEqual(expect.arrayContaining(['senal', 'signal', 'enviar', 'send']));
    expect(keywordsOf('act-accept-event')).toEqual(expect.arrayContaining(['evento', 'accept event']));
    expect(keywordsOf('act-accept-time')).toEqual(expect.arrayContaining(['tiempo', 'reloj de arena']));
    expect(keywordsOf('act-flow-final')).toEqual(expect.arrayContaining(['final de flujo', 'flow final']));
    expect(keywordsOf('state-history')).toEqual(expect.arrayContaining(['historia', 'history', 'h']));
    expect(keywordsOf('state-deep-history')).toEqual(expect.arrayContaining(['historia profunda', 'deep history']));
    expect(keywordsOf('state-entry')).toEqual(expect.arrayContaining(['punto de entrada', 'entry point']));
    expect(keywordsOf('state-exit')).toEqual(expect.arrayContaining(['punto de salida', 'exit point']));
    expect(keywordsOf('state-terminate')).toEqual(expect.arrayContaining(['terminar', 'terminate']));
    expect(keywordsOf('seq-lifeline')).toEqual(expect.arrayContaining(['linea de vida', 'lifeline']));
    expect(keywordsOf('seq-activation')).toEqual(expect.arrayContaining(['activacion', 'activation']));
    expect(keywordsOf('seq-destroy')).toEqual(expect.arrayContaining(['destruccion', 'destroy']));
    expect(keywordsOf('seq-fragment')).toEqual(expect.arrayContaining(['fragmento combinado', 'alt', 'opt', 'loop', 'par']));
    expect(keywordsOf('seq-frame')).toEqual(expect.arrayContaining(['marco de interaccion', 'interaction frame', 'sd']));
    expect(keywordsOf('seq-gate')).toEqual(expect.arrayContaining(['puerta', 'gate']));
    expect(keywordsOf('seq-msg-sync')).toEqual(expect.arrayContaining(['mensaje', 'message', 'sincrono', 'sync']));
    expect(keywordsOf('seq-msg-async')).toEqual(expect.arrayContaining(['mensaje', 'message', 'asincrono', 'async']));
    expect(keywordsOf('seq-msg-reply')).toEqual(expect.arrayContaining(['respuesta', 'reply', 'mensaje', 'message']));
  });
});
