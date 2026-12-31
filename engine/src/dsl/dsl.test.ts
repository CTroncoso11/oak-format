import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import {
  ArchKindSchema,
  ArchVariantSchema,
  CardinalitySchema,
  ChartKindSchema,
  ClassKindSchema,
  ClassRelationKindSchema,
  ColumnKeySchema,
  CommitKindSchema,
  DIAGRAM_TYPES as SCHEMA_TYPES,
  DiagramSpecSchema,
  DirectionSchema,
  EdgeKindSchema,
  FlowNodeKindSchema,
  GanttTaskStatusSchema,
  MessageKindSchema,
  MindmapLayoutSchema,
  ParticipantKindSchema,
  SeqBlockKindSchema,
  StateKindSchema,
  StatusSchema,
  WIRE_CONTROLS as SCHEMA_CONTROLS,
  WireDeviceSchema,
  WireVariantSchema,
  ZoneKindSchema,
  GanttSpecSchema,
  FontSchema,
  ShapeColorSchema,
  TextAlignSchema,
  TextVAlignSchema,
  ShapeKindSchema,
  ShadowSchema,
  ArrowMotionSchema,
  ArrowSpeedSchema,
} from '../types.js';
import { dslTexts } from '../i18n/dsl.js';
import { checkDiagram, inspect } from '../read-diagram.js';
import { parseOak, toOak, UnsupportedConversionError } from './index.js';
import * as vocab from './vocab.js';
import { jsonPath } from '../path-text.js';

const ROOT = join(import.meta.dirname, '..', '..');
const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));

const EXAMPLES = readdirSync(join(ROOT, 'examples'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => [f, readJson(join(ROOT, 'examples', f))] as const);
const FIXTURES = readdirSync(join(import.meta.dirname, 'fixtures'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => [f, readJson(join(import.meta.dirname, 'fixtures', f))] as const);

function roundTrip(x: unknown): { text: string; data: unknown } {
  const text = toOak(x);
  const parsed = parseOak(text);
  expect(parsed.errors, text).toEqual([]);
  return { text, data: parsed.data };
}

describe('round-trip laws', () => {
  test.each([...EXAMPLES, ...FIXTURES])('%s: parseOak(toOak(x)).data deep-equals x', (_name, x) => {
    expect(roundTrip(x).data).toEqual(x);
  });

  test.each([...EXAMPLES, ...FIXTURES])('%s: canonical text is a fixed point', (_name, x) => {
    const { text, data } = roundTrip(x);
    expect(toOak(data)).toBe(text);
  });

  test('every diagram type has a fixture or example', () => {
    const types = new Set([...EXAMPLES, ...FIXTURES].map(([, x]) => (x as { type: string }).type).filter((t) => t !== 'pages'));
    expect([...types].sort()).toEqual([...vocab.DIAGRAM_TYPES].sort());
  });
});

describe('fixtures', () => {
  test.each(FIXTURES)('%s validates against DiagramSpecSchema', (_name, x) => {
    const r = DiagramSpecSchema.safeParse(x);
    expect(r.success ? [] : r.error.issues).toEqual([]);
  });
});

describe('hand-written text', () => {
  const samples: Record<string, string> = {
    flow: `flow right
title "Ingesta de pedidos"
lane ingest "Core ingest"
  start
  recv "Recibir mensaje" [sub: "payload JSON"]
  valid? "¿Válido?"          # decisión con ? final
  batch Acumular en lote
recv -> valid
valid -> batch : válido
valid --> recv : reintento [ret]
`,
    architecture: `architecture right
zone gcp "GCP · VPC" [gcp]
  api [tech: gcp.cloudrun, title: "Core API"] @ 10,20
  db  [tech: gcp.cloudsql, box3d]
api -> db : SQL [kind: sync]
`,
    sequence: `sequence
participant cli "Cliente" [actor]
participant api
cli -> api : POST /login
alt "credenciales ok"
  api --> cli : 200
else "error"
  api --> cli : 401
end
loop cada minuto
api ->> cli : ping
end
`,
    gantt: `gantt
workdays
holidays 2027-01-01
critical
workload
marker "Corte" [date: 2027-01-15, amber]
section Diseño [blue]
  a "Análisis" [start: 2027-01-04, duration: 1w, label: Fase]
  b "Aprobado" [after: a, milestone]
section Soporte [collapsed]
  c "Guardias" [after: [a, b], lag: 2d, duration: 3d]
baseline a [start: 2027-01-04, end: 2027-01-08]
`,
    er: `er
entity users
  id uuid [pk]
  email text [uk, nullable: false]
entity orders
users ||--o{ orders : hace
`,
    class: `class
class Order "Pedido"
  +id: UUID
  +total(): Money
class Base
Order --|> Base
Base <|-- Order
Order "1" *-- "many" Base : tiene
`,
    state: `state down
start
state idle "Inactivo" [entry: "limpiar"]
  state sub
end done
start -> idle
idle -> done : fin
`,
    mindmap: `mindmap
Producto
  - Crecimiento [prop]
    * SEO
  Retención
`,
    gitgraph: `gitgraph
commit Inicial [tag: v1]
branch feature/x
commit [highlight]
switch main
merge feature/x
`,
    chart: `chart line
categories Ene, Feb, Mar
series Ventas 1 2 3
series "Costos" 1, 1, 2 [prop]
`,
    wireframe: `wireframe
screen "Login" [phone]
  column [width: fill]
    input Email
    button Entrar [primary]
`,
  };

  test.each(Object.entries(samples))('%s parses cleanly, validates and reaches a canonical fixed point', (_type, text) => {
    const r = parseOak(text);
    expect(r.errors).toEqual([]);
    const valid = DiagramSpecSchema.safeParse(r.data);
    expect(valid.success ? [] : valid.error.issues).toEqual([]);
    const canonical = toOak(r.data);
    const again = parseOak(canonical);
    expect(again.errors).toEqual([]);
    expect(again.data).toEqual(r.data);
    expect(toOak(again.data)).toBe(canonical);
  });

  test('sugar maps to schema fields', () => {
    const flow = parseOak(samples.flow ?? '').data;
    expect(flow).toMatchObject({
      type: 'flow',
      direction: 'right',
      lanes: [{ id: 'ingest', title: 'Core ingest', nodes: ['start', 'recv', 'valid', 'batch'] }],
      nodes: [
        { id: 'start', kind: 'start' },
        { id: 'recv', label: 'Recibir mensaje', sub: 'payload JSON' },
        { id: 'valid', kind: 'decision', label: '¿Válido?' },
        { id: 'batch', label: 'Acumular en lote' },
      ],
      edges: [{ from: 'recv', to: 'valid' }, { from: 'valid', to: 'batch', label: 'válido' }, { from: 'valid', to: 'recv', label: 'reintento', kind: 'ret' }],
    });
    expect(parseOak(samples.class ?? '').data).toMatchObject({
      relations: [
        { from: 'Order', to: 'Base', kind: 'inheritance' },
        { from: 'Order', to: 'Base', kind: 'inheritance' },
        { from: 'Order', to: 'Base', kind: 'composition', fromCard: '1', toCard: 'many', label: 'tiene' },
      ],
    });
    expect(parseOak(samples.sequence ?? '').data).toMatchObject({
      steps: [
        { from: 'cli', to: 'api', label: 'POST /login' },
        { block: 'alt', label: 'credenciales ok', steps: [{ kind: 'reply', label: '200' }], else: [{ label: 'error', steps: [{ label: '401' }] }] },
        { block: 'loop', label: 'cada minuto', steps: [{ kind: 'async', label: 'ping' }] },
      ],
    });
    expect(parseOak(samples.er ?? '').data).toMatchObject({
      relations: [{ from: 'users', to: 'orders', fromCard: 'one', toCard: 'zero-many', identifying: true, label: 'hace' }],
    });
    expect(parseOak(samples.mindmap ?? '').data).toMatchObject({
      root: { label: 'Producto', children: [{ label: 'Crecimiento', status: 'prop', children: [{ label: 'SEO' }] }, { label: 'Retención' }] },
    });
    expect(parseOak(samples.chart ?? '').data).toMatchObject({ kind: 'line', categories: ['Ene', 'Feb', 'Mar'], series: [{ values: [1, 2, 3] }, { status: 'prop' }] });
    expect(parseOak(samples.gantt ?? '').data).toMatchObject({
      holidays: ['2027-01-01'],
      critical: true,
      markers: [{ label: 'Corte', date: '2027-01-15', color: 'amber' }],
      workload: true,
      sections: [
        { title: 'Diseño', color: 'blue', tasks: [{ id: 'a', label: 'Fase' }, { id: 'b', milestone: true }] },
        { title: 'Soporte', collapsed: true, tasks: [{ id: 'c', after: ['a', 'b'], lag: '2d' }] },
      ],
      baseline: { a: { start: '2027-01-04', end: '2027-01-08' } },
    });
    expect(parseOak(samples.gitgraph ?? '').data).toMatchObject({ actions: [{ do: 'commit', message: 'Inicial', tag: 'v1' }, {}, { kind: 'highlight' }, { do: 'checkout', name: 'main' }, {}] });
  });

  test('round-trips ER relations with key columns', () => {
    const text = `er
entity users
  id uuid [pk]
entity orders
  id uuid [pk]
  user_id uuid [fk]
users ||--o{ orders : hace [fromColumns: [id], toColumns: [user_id]]
`;
    const r = parseOak(text);
    expect(r.errors).toEqual([]);
    expect(DiagramSpecSchema.safeParse(r.data).success).toBe(true);
    expect(r.data).toMatchObject({
      relations: [
        {
          from: 'users',
          to: 'orders',
          fromCard: 'one',
          toCard: 'zero-many',
          identifying: true,
          label: 'hace',
          fromColumns: ['id'],
          toColumns: ['user_id'],
        },
      ],
    });
    expect(toOak(r.data)).toContain('fromColumns: [id], toColumns: [user_id]');
    expect(roundTrip(r.data).data).toEqual(r.data);
  });

  test('round-trips node sizes and the new kinds', () => {
    const flow = { type: 'flow', nodes: [{ id: 't', kind: 'terminator', label: 'Inicio', w: 120, h: 50 }, { id: 'a', w: 140 }], edges: [] };
    expect(roundTrip(flow).data).toEqual(flow);
    const arch = {
      type: 'architecture',
      nodes: [{ id: 'p', kind: 'person', title: 'Persona', w: 160, h: 150 }],
      zones: [{ id: 'z', title: 'Límite', kind: 'boundary' }],
      edges: [],
    };
    expect(roundTrip(arch).data).toEqual(arch);
    const cls = { type: 'class', classes: [{ id: 'o', kind: 'object', label: 'objeto: Clase', w: 140, h: 60, attributes: ['campo = valor'] }], relations: [] };
    expect(roundTrip(cls).data).toEqual(cls);
    const state = { type: 'state', states: [{ id: 's', label: 'Estado', w: 144, h: 48 }], transitions: [] };
    expect(roundTrip(state).data).toEqual(state);
    const er = { type: 'er', entities: [{ id: 'e', label: 'Entidad', w: 184, h: 96 }], relations: [] };
    expect(roundTrip(er).data).toEqual(er);
    const mind = { type: 'mindmap', root: { label: 'Raíz', w: 220, h: 80, children: [{ label: 'Hijo', w: 120, h: 44 }] } };
    expect(roundTrip(mind).data).toEqual(mind);
  });

  test('every new flow, architecture and class kind round-trips with sizes', () => {
    const flow = { type: 'flow', nodes: vocab.FLOW_KINDS.map((kind, i) => ({ id: `n${i}`, kind, label: 'Nodo', w: 100 + i, h: 40 + i })), edges: [] };
    expect(roundTrip(flow).data).toEqual(flow);
    const arch = { type: 'architecture', nodes: vocab.ARCH_KINDS.map((kind, i) => ({ id: `a${i}`, kind, title: 'Nodo', w: 160 + i, h: 90 + i })), edges: [] };
    expect(roundTrip(arch).data).toEqual(arch);
    const cls = { type: 'class', classes: vocab.CLASS_KINDS.map((kind, i) => ({ id: `c${i}`, kind, label: 'Clase', w: 140 + i, h: 60 + i })), relations: [] };
    expect(roundTrip(cls).data).toEqual(cls);
  });

  test('comments, blank lines and CRLF are ignored', () => {
    const r = parseOak('# cabecera\r\n\r\nflow   # tipo\r\n  a "A" # nodo\r\na -> b\r\n');
    expect(r.errors).toEqual([]);
    expect(r.data).toEqual({ type: 'flow', nodes: [{ id: 'a', label: 'A' }], edges: [{ from: 'a', to: 'b' }] });
  });
});

describe('diagnostics', () => {
  const first = (text: string): { line: number; col: number; endCol: number; message: string } => {
    const e = parseOak(text).errors[0];
    if (!e) throw new Error(`sin errores para:\n${text}`);
    return e;
  };

  test('empty text and unknown type', () => {
    expect(parseOak('').data).toBeUndefined();
    expect(first('  # nada\n').message).toMatch(/Documento vacío/);
    const e = first('flwo right\n');
    expect(e).toMatchObject({ line: 1, col: 1, endCol: 5 });
    expect(e.message).toMatch(/«flow»/);
  });

  test('exact positions for syntax problems', () => {
    expect(first('flow\na "sin cerrar\n')).toMatchObject({ line: 2, col: 3 });
    expect(first('flow\na -> b -> c\n')).toMatchObject({ line: 2, col: 8, endCol: 10 });
    expect(first('flow\na => b\n')).toMatchObject({ line: 2, col: 3, endCol: 5 });
    expect(first('flow\na "A" [stauts: prop]\n')).toMatchObject({ line: 2, col: 8, endCol: 14 });
    expect(first('flow\na "A" [stauts: prop]\n').message).toMatch(/«status»/);
    expect(first('architecture\na [prop]\n').message).toMatch(/ambiguo/);
    expect(first('architecture\na [box4d]\n').message).toMatch(/«box3d»/);
    expect(first('flow\na "A" @ x,1\n').message).toMatch(/Posición/);
    expect(first('sequence\nparticipant a\nalt x\na -> a\n')).toMatchObject({ line: 3, col: 1, endCol: 4 });
    expect(first('sequence\nparticipant a\nend\n').message).toMatch(/sin bloque/);
    expect(first('gantt\na "x"\n').message).toMatch(/fuera de una sección/);
    expect(first('gantt\nbaseline\n').message).toMatch(/baseline id/);
    expect(first('gantt\nsection S\n  a "A" [start: 2026-01-05, duration: 1d]\nbaseline a [start: 2026-01-05, end: 2026-01-05]\nbaseline a [start: 2026-01-05, end: 2026-01-06]\n')).toMatchObject({ line: 5, message: expect.stringMatching(/ya tiene línea base/) });
    expect(first('mindmap\nA\nB\n').message).toMatch(/Solo hay una raíz/);
    expect(first('chart\nseries a 1, x\n')).toMatchObject({ line: 2, col: 13 });
    expect(first('wireframe\nbutton\n').message).toMatch(/dentro de una pantalla/);
    expect(first('er\nusers\n').message).toMatch(/entity/);
    expect(first('flow\ntitle\n').message).toMatch(/Falta el valor/);
    expect(first('flow up\n').message).toMatch(/right, down/);
  });

  test('locate maps JSON paths to the text that produced them', () => {
    const text = 'architecture\nzone z "Z"\n  a "A"\n  b "B" [tech: nope.nope, box3d]\na -> b : x\n';
    const r = parseOak(text);
    expect(r.errors).toEqual([]);
    expect(r.locate(['zones', 0, 'nodes', 1, 'tech'])).toEqual({ line: 4, col: 16, endCol: 25 });
    expect(r.locate(['zones', 0, 'nodes', 1, 'lines'])).toMatchObject({ line: 4, col: 3 });
    expect(r.locate(['edges', 0, 'label'])).toEqual({ line: 5, col: 10, endCol: 11 });
    expect(r.locate(['type'])).toEqual({ line: 1, col: 1, endCol: 13 });
    const issue = DiagramSpecSchema.safeParse(r.data).error?.issues[0];
    expect(issue && r.locate(jsonPath(issue.path))).toMatchObject({ line: 4 });
  });

  test('parseOak never throws', () => {
    let seed = 7;
    const rnd = (): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const alphabet = 'abc ->[]{},:@#"\\\n  ?|o*.0123456789xyz';
    const heads = ['', ...vocab.DIAGRAM_TYPES.map((t) => `${t}\n`)];
    for (let i = 0; i < 400; i++) {
      let text = heads[i % heads.length] ?? '';
      const len = Math.floor(rnd() * 120);
      for (let k = 0; k < len; k++) text += alphabet[Math.floor(rnd() * alphabet.length)] ?? '';
      expect(() => parseOak(text)).not.toThrow();
      expect(parseOak(text).errors.every((e) => e.line >= 1 && e.col >= 1 && e.endCol > e.col)).toBe(true);
    }
  });
});

describe('fields outside the schema', () => {
  test('are kept on round-trip and reported', () => {
    const x = {
      type: 'flow',
      $schema: 'https://example/flow.json',
      nodes: [{ id: 'a', label: 'A', color: 'red', meta: { owner: 'core', tags: ['x', 'y'], n: 3, ok: true, none: null } }],
      edges: [{ from: 'a', to: 'a', blur: 2 }],
      lanes: [{ id: 'l', title: 'L', nodes: ['a'], extra: '5' }],
    };
    const text = toOak(x);
    expect(text).toContain('set $schema: https://example/flow.json');
    const r = parseOak(text);
    expect(r.data).toEqual(x);
    expect(r.errors.map((e) => e.message.split('.')[0])).toEqual([
      'Campo desconocido «extra» en el carril',
      'Campo desconocido «color» en el nodo',
      'Campo desconocido «meta» en el nodo',
      'Campo desconocido «blur» en la conexión',
    ]);
  });

  test('explicit empty lists and wrong-typed top-level values are kept', () => {
    const x = { type: 'architecture', nodes: [], zones: [], edges: [], title: 42, direction: 'left' };
    expect(parseOak(toOak(x)).data).toEqual(x);
  });

  test('what is not a diagram is refused', () => {
    expect(() => toOak({ title: 'X' })).toThrow(/sin type/);
    expect(() => toOak('flow')).toThrow();
  });
});

describe('vocabulary mirrors the schemas', () => {
  const pairs: [readonly string[], readonly string[]][] = [
    [vocab.DIAGRAM_TYPES, SCHEMA_TYPES],
    [vocab.DIRECTIONS, DirectionSchema.options],
    [vocab.STATUSES, StatusSchema.options],
    [vocab.EDGE_KINDS, EdgeKindSchema.options],
    [vocab.FLOW_NODE_KINDS, FlowNodeKindSchema.options],
    [vocab.FLOW_KINDS, FlowNodeKindSchema.options],
    [vocab.ARCH_KINDS, ArchKindSchema.options],
    [vocab.ARCH_VARIANTS, ArchVariantSchema.options],
    [vocab.CLASS_KINDS, ClassKindSchema.options],
    [vocab.ZONE_KINDS, ZoneKindSchema.options],
    [vocab.SPEC_ZONE_KINDS, ZoneKindSchema.options],
    [vocab.GANTT_STATUSES, GanttTaskStatusSchema.options],
    [vocab.GANTT_SCALES, GanttSpecSchema.shape.scale.removeDefault().options],
    [vocab.GANTT_BAR_TEXTS, GanttSpecSchema.shape.barText.removeDefault().options],
    [vocab.PARTICIPANT_KINDS, ParticipantKindSchema.options],
    [vocab.MESSAGE_KINDS, MessageKindSchema.options],
    [vocab.BLOCK_KINDS, SeqBlockKindSchema.options],
    [vocab.COLUMN_KEYS, ColumnKeySchema.options],
    [vocab.CARDINALITIES, CardinalitySchema.options],
    [vocab.CLASS_RELATION_KINDS, ClassRelationKindSchema.options],
    [vocab.STATE_KINDS, StateKindSchema.options],
    [vocab.MINDMAP_LAYOUTS, MindmapLayoutSchema.options],
    [vocab.COMMIT_KINDS, CommitKindSchema.options],
    [vocab.CHART_KINDS, ChartKindSchema.options],
    [vocab.WIRE_VARIANTS, WireVariantSchema.options],
    [vocab.WIRE_DEVICES, WireDeviceSchema.options],
    [vocab.WIRE_CONTROLS, SCHEMA_CONTROLS],
    [vocab.SHAPE_KINDS, ShapeKindSchema.options],
    [vocab.SHAPE_COLORS, ShapeColorSchema.options],
    [vocab.FONTS, FontSchema.options],
    [vocab.TEXT_ALIGNS, TextAlignSchema.options],
    [vocab.TEXT_VALIGNS, TextVAlignSchema.options],
    [vocab.SHADOWS, ShadowSchema.options],
    [vocab.ARROW_MOTIONS, ArrowMotionSchema.options],
    [vocab.ARROW_SPEEDS, ArrowSpeedSchema.options],
  ];
  test.each(pairs.map((p, i) => [i, ...p] as const))('list %i', (_i, mine, schema) => {
    expect([...mine]).toEqual([...schema]);
  });

  test('src/dsl stays browser-safe (no Node or schema runtime imports)', () => {
    const dir = import.meta.dirname;
    const files = [...readdirSync(dir), ...readdirSync(join(dir, 'families')).map((f) => `families/${f}`)].filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));
    for (const f of files) {
      const src = readFileSync(join(dir, f), 'utf8');
      const runtime = [...src.matchAll(/^import\s+(?!type\b)[^;]*?from\s+'([^']+)'/gm)].map((m) => m[1] ?? '');
      expect(runtime.filter((m) => m.startsWith('node:') || /^\.\.\/(\.\.\/)?(types|specs|tech|icons|source-map|theme)/.test(m) || !m.startsWith('.')), f).toEqual([]);
    }
  });
});

test.each<[string, Record<string, unknown>]>([
  ['flow', { type: 'flow', nodes: [{ id: 'a b', kind: 'database' }], edges: [] }],
  ['state', { type: 'state', states: [{ id: 'a b', kind: 'choice' }], transitions: [] }],
])('writes an id with quotes so that it is not read as a label: %s', (_type, doc) => {
  expect(parseOak(toOak(doc)).data).toEqual(doc);
});

test('writes the columns of a table that are not columns as they are', () => {
  const doc = { type: 'er', entities: [{ id: 'n', columns: ['y'] }] };
  expect(parseOak(toOak(doc)).data).toEqual(doc);
});

describe('a box whose id ends in a question mark', () => {
  const flow = (node: object): unknown => ({ type: 'flow', nodes: [{ id: 'pay?', ...node }], edges: [{ from: 'pay?', to: 'pay?' }] });

  test.each([{}, { label: 'Pay now' }, { kind: 'decision', label: 'Pay now' }, { kind: 'start', label: 'Go' }])('comes back the same: %j', (node) => {
    const back = parseOak(toOak(flow(node)));
    expect(back.errors).toEqual([]);
    expect(back.data).toEqual(flow(node));
  });

  test('is still a decision when a person writes it without quotes', () => {
    expect(parseOak('flow\n  node pay? "Pay"\n').data).toMatchObject({ nodes: [{ id: 'pay', kind: 'decision' }] });
  });
});

describe('a document that nests a lot', () => {
  /** A map whose data has this many objects and lists, one inside the other. */
  const mapOf = (levels: number): unknown => {
    let node: Record<string, unknown> = { label: 'last' };
    for (let i = 1; i < levels; i++) node = { label: `n${i}`, children: [node] };
    return { type: 'mindmap', root: node };
  };

  test('comes back the same as text when the drawing takes it', () => {
    const doc = mapOf(240);
    expect(inspect(doc).issues).toEqual([]);
    const back = parseOak(toOak(doc));
    expect(back.errors).toEqual([]);
    expect(back.data).toEqual(doc);
  });

  test('is not written when no reader would take it', () => {
    expect(inspect(mapOf(260)).issues).toHaveLength(1);
    expect(() => toOak(mapOf(260))).toThrow(UnsupportedConversionError);
    expect(() => toOak(mapOf(5000))).toThrow(dslTexts().source.tooDeep(500));
  });
});
