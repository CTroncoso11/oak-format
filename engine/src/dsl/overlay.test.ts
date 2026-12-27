import { describe, expect, test } from 'vitest';
import { DIAGRAM_TYPES, DiagramSpecSchema, PagesSpecSchema } from '../types.js';
import { MINIMAL_SPECS } from '../test-utils.js';
import { parseOak, toOak } from './index.js';
import { jsonPath } from '../path-text.js';

const SHAPES = [
  { id: 'r1', kind: 'rect', x: 40, y: 20, width: 160, height: 60, text: 'Revisar', color: 'amber', fill: true, group: 'g1' },
  { id: 'n1', kind: 'text', x: 40, y: 100, text: 'Nota libre' },
  { id: 'a1', kind: 'arrow', x: 40, y: 140, x2: 220, y2: 140, color: 'red' },
];
const COMMENTS = [
  { id: 'c1', x: 300, y: 40, by: 'Ana', at: '2026-12-14T10:00:00Z', text: '¿Esto va en Cloud Run?', replies: [{ by: 'Luis', text: 'Sí, con min 1' }] },
  { id: 'c2', x: 10, y: 10, text: 'Listo', resolved: true, replies: [] },
];

const clean = (text: string): unknown => {
  const r = parseOak(text);
  expect(r.errors, text).toEqual([]);
  return r.data;
};

describe('shapes and comments in every family', () => {
  test.each(DIAGRAM_TYPES)('%s keeps them on round-trip and validates', (type) => {
    const x = { ...MINIMAL_SPECS[type], shapes: SHAPES, comments: COMMENTS };
    const text = toOak(x);
    expect(text).toContain('shape a1 arrow [color: red] @ 40,140 -> 220,140');
    expect(text).toContain('  reply "Sí, con min 1" [by: Luis]');
    const data = clean(text);
    expect(data).toEqual(x);
    expect(toOak(data)).toBe(text);
    const valid = DiagramSpecSchema.safeParse(data);
    expect(valid.success ? [] : valid.error.issues).toEqual([]);
  });

  test('hand-written lines map to the JSON fields', () => {
    const data = clean(`flow
api "API"
shape r1 rect "Revisar" @ 40,20 [width: 160, height: 60, amber, fill, group: g1]
shape a1 arrow @ 40,140 -> 220,140 [color: red]
comment c1 @ 300,40 [on: api, by: "Ana", at: "2026-12-14T10:00:00Z"] "¿Va?"
  reply [by: "Luis"] "Sí"
`);
    expect(data).toMatchObject({
      shapes: [
        { id: 'r1', kind: 'rect', text: 'Revisar', x: 40, y: 20, width: 160, height: 60, color: 'amber', fill: true, group: 'g1' },
        { id: 'a1', kind: 'arrow', x: 40, y: 140, x2: 220, y2: 140, color: 'red' },
      ],
      comments: [{ id: 'c1', x: 300, y: 40, on: 'api', by: 'Ana', text: '¿Va?', replies: [{ by: 'Luis', text: 'Sí' }] }],
    });
  });

  test('a node whose id is a keyword is written with the node prefix', () => {
    const x = { type: 'flow', nodes: [{ id: 'shape', label: 'S' }, { id: 'comment' }], edges: [{ from: 'shape', to: 'comment' }] };
    const text = toOak(x);
    expect(text).toContain('node shape "S"');
    expect(clean(text)).toEqual(x);
  });

  test('values the line syntax cannot hold fall back to set', () => {
    const x = { type: 'flow', nodes: [{ id: 'a' }], edges: [], shapes: [{ id: 's', kind: 'inventada', x: 1, y: 2 }], comments: [] };
    const text = toOak(x);
    expect(text).toContain('set shapes:');
    expect(text).toContain('set comments: []');
    expect(clean(text)).toEqual(x);
  });

  test('diagnostics point at the shape line', () => {
    const first = (text: string): { line: number; col: number; message: string } => {
      const e = parseOak(text).errors[0];
      if (!e) throw new Error(`sin errores para:\n${text}`);
      return e;
    };
    expect(first('flow\na\nshape r1\n')).toMatchObject({ line: 3, col: 7 });
    expect(first('flow\na\nshape r1 rectt @ 1,2\n').message).toMatch(/«rect»/);
    expect(first('flow\na\nshape a1 arrow @ 1,2 -> x,3\n').message).toMatch(/Punto final/);
    expect(first('flow\na\ncomment c1 "x" @ 1,2\n  hola\n')).toMatchObject({ line: 4 });
    expect(first('flow\na\nshape r1 rect @ 1,2\n  b\n').message).toMatch(/no lleva líneas/);
    const r = parseOak('flow\na\nshape r1 rect [width: -5] @ 1,2\n');
    const issue = DiagramSpecSchema.safeParse(r.data).error?.issues[0];
    expect(issue && r.locate(jsonPath(issue.path))).toMatchObject({ line: 3 });
  });
});

describe('new shape, edge and model fields', () => {
  test('validate and round-trip free shape fields and new kinds in the line syntax', () => {
    const x = {
      ...MINIMAL_SPECS.flow,
      shapes: [
        {
          id: 's1',
          kind: 'cloud',
          x: 10,
          y: 20,
          width: 120,
          height: 80,
          text: 'Nube',
          color: 'blue',
          radius: 12,
          line: 'dashed',
          weight: 'thick',
          start: 'circle',
          end: 'arrow',
          direction: 'down',
          fixed: true,
        },
        { id: 'a1', kind: 'arrow', x: 0, y: 0, x2: 100, y2: 0, line: 'dotted', start: 'diamond', end: 'none', weight: 'thin' },
      ],
    };
    const text = toOak(x);
    expect(text).toContain('shape s1 cloud "Nube"');
    expect(text).toContain('radius: 12');
    expect(text).toContain('direction: down');
    const data = clean(text);
    expect(data).toEqual(x);
    expect(toOak(data)).toBe(text);
    const valid = DiagramSpecSchema.safeParse(data);
    expect(valid.success ? [] : valid.error.issues).toEqual([]);
    expect(toOak({ ...x, shapes: [{ ...x.shapes[0], kind: 'inventada' }] })).toContain('set shapes:');
  });

  test('reject invalid shape field values', () => {
    const bad = (shape: Record<string, unknown>): string[] => {
      const r = DiagramSpecSchema.safeParse({ ...MINIMAL_SPECS.flow, shapes: [{ id: 's', kind: 'rect', x: 0, y: 0, ...shape }] });
      return r.success ? [] : r.error.issues.map((i) => String(i.path[2]));
    };
    expect(bad({ radius: 1000 })).toContain('radius');
    expect(bad({ line: 'wavy' })).toContain('line');
    expect(bad({ weight: 'fat' })).toContain('weight');
    expect(bad({ start: 'nope' })).toContain('start');
    expect(bad({ end: 'nope' })).toContain('end');
    expect(bad({ direction: 'sideways' })).toContain('direction');
  });

  test('round-trip edge markers, ends, class ports and relations, ER kinds and flow markers', () => {
    const flow = {
      type: 'flow',
      nodes: [{ id: 't', kind: 'bpmn-task', marker: 'service', label: 'Tarea' }],
      edges: [
        {
          from: 't',
          to: 't',
          kind: 'message',
          start: 'circle',
          end: 'open',
          line: 'dashed',
          fromCard: '1',
          toCard: '*',
          fromRole: 'origen',
          toRole: 'destino',
          label: 'pide',
        },
      ],
    };
    const flowText = toOak(flow);
    expect(clean(flowText)).toEqual(flow);
    expect(toOak(clean(flowText))).toBe(flowText);
    expect(DiagramSpecSchema.safeParse(flow).success).toBe(true);

    const cls = {
      type: 'class',
      classes: [{ id: 'C', kind: 'component', ports: 'both', label: 'Comp' }],
      relations: [
        { from: 'C', to: 'C', kind: 'usage', fromRole: 'a', toRole: 'b' },
        { from: 'C', to: 'C', kind: 'anchor', fromCard: '1', toCard: '0..1' },
      ],
    };
    expect(clean(toOak(cls))).toEqual(cls);
    expect(DiagramSpecSchema.safeParse(cls).success).toBe(true);

    const er = {
      type: 'er',
      entities: [{ id: 'e', kind: 'weak-entity', label: 'Débil', columns: [] }],
      relations: [
        { from: 'e', to: 'e', fromCard: 'none', toCard: 'none' },
        { from: 'e', to: 'e', fromCard: 'one', toCard: 'zero-many', identifying: true },
      ],
    };
    const erText = toOak(er);
    expect(erText).toMatch(/^e -> e \[fromCard: none, toCard: none\]$/m);
    expect(erText).toContain('e ||--o{ e');
    expect(clean(erText)).toEqual(er);
    expect(DiagramSpecSchema.safeParse(er).success).toBe(true);

    const st = {
      type: 'state',
      states: [{ id: 's', kind: 'entry-point', label: 'Entrada', states: [] }],
      transitions: [{ from: 's', to: 's', start: 'arrow', end: 'none', line: 'dotted', fromCard: '1', toRole: 'r' }],
    };
    expect(clean(toOak(st))).toEqual(st);
    expect(DiagramSpecSchema.safeParse(st).success).toBe(true);
  });
});

describe('multi-page documents', () => {
  const TEXT = `pages "Plataforma"

page ctx "Contexto"
  architecture right
  api "Core API" [tech: gcp.cloudrun]
  db [tech: nope.nope]
  api -> db
page ext "Externo" [file: "flow.oak"]
page plan "Plan"
  chart bar
  categories A, B
  series S 1, 2
  shape m text "Meta" @ 10,10
`;

  test('parses pages with inline and file diagrams', () => {
    const data = clean(TEXT);
    expect(data).toMatchObject({
      type: 'pages',
      title: 'Plataforma',
      pages: [
        { id: 'ctx', name: 'Contexto', diagram: { type: 'architecture', direction: 'right', nodes: [{ id: 'api' }, { id: 'db' }] } },
        { id: 'ext', name: 'Externo', diagram: { file: 'flow.oak' } },
        { id: 'plan', name: 'Plan', diagram: { type: 'chart', shapes: [{ id: 'm', kind: 'text', x: 10, y: 10 }] } },
      ],
    });
    const text = toOak(data);
    expect(clean(text)).toEqual(data);
    expect(toOak(clean(text))).toBe(text);
  });

  test('schema errors inside a page land on the line of that page', () => {
    const r = parseOak(TEXT);
    const issue = PagesSpecSchema.safeParse(r.data).error?.issues[0];
    expect(issue?.path).toEqual(['pages', 0, 'diagram', 'nodes', 1, 'tech']);
    expect(issue && r.locate(jsonPath(issue.path))).toMatchObject({ line: 6, col: 13 });
    expect(r.locate(['pages', 1, 'name'])).toMatchObject({ line: 8 });
  });

  test('reports pages without a diagram, with two diagrams, and stray lines', () => {
    const errors = parseOak('pages\npage a "A"\npage b "B" [file: x.oak]\n  flow\n  n\nfoo\npage\n').errors;
    expect(errors.map((e) => [e.line, e.message.split(':')[0]])).toEqual([
      [2, 'Falta el diagrama de la página'],
      [3, 'La página lleva [file'],
      [6, 'Se esperaba una página'],
      [7, 'Falta el id de la página'],
    ]);
  });

  test('a pages document without title round-trips', () => {
    const x = { type: 'pages', pages: [{ id: 'p', name: 'P', diagram: { type: 'flow', nodes: [{ id: 'a' }], edges: [] } }] };
    expect(toOak(x).split('\n', 1)[0]).toBe('pages');
    expect(clean(toOak(x))).toEqual(x);
  });
});
