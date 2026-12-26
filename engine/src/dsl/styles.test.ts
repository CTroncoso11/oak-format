import { describe, expect, test } from 'vitest';
import { DiagramSpecSchema, EdgeLineSchema, EdgeRouteSchema, EdgeWeightNameSchema, FlowSpecSchema } from '../types.js';
import { parseOak, toOak } from './index.js';
import { EDGE_LINES, EDGE_ROUTES, EDGE_WEIGHTS } from './vocab.js';

const parsed = (text: string): Record<string, unknown> => {
  const r = parseOak(text);
  expect(r.errors).toEqual([]);
  return r.data as Record<string, unknown>;
};

describe('connector style attributes', () => {
  test('read as key: value and as flags, and validate', () => {
    const data = parsed(`flow right
a "A"
b "B"
a -> b : sí [route: curved, line: dashed, weight: thick, color: red]
b -> a [straight, dotted, thin, blue, ret]
a -> a [color: "#7C3AED"]
`);
    expect(data.edges).toEqual([
      { from: 'a', to: 'b', label: 'sí', route: 'curved', line: 'dashed', weight: 'thick', color: 'red' },
      { from: 'b', to: 'a', route: 'straight', line: 'dotted', weight: 'thin', color: 'blue', kind: 'ret' },
      { from: 'a', to: 'a', color: '#7C3AED' },
    ]);
    expect(FlowSpecSchema.safeParse(data).success).toBe(true);
  });

  test('write canonically as key: value, quoting free colours', () => {
    const text = toOak({ type: 'flow', nodes: [{ id: 'a' }], edges: [{ from: 'a', to: 'a', route: 'curved', color: '#123abc', weight: 'normal' }] });
    expect(text).toContain('a -> a [route: curved, weight: normal, color: "#123abc"]');
  });

  test('state transitions take the same attributes', () => {
    const data = parsed(`state
state a
state b
a -> b : go [curved, color: green]
`);
    expect(data.transitions).toEqual([{ from: 'a', to: 'b', label: 'go', route: 'curved', color: 'green' }]);
  });
});

describe('free node colours', () => {
  test('fill and stroke round-trip on flow, architecture and state nodes', () => {
    for (const x of [
      { type: 'flow', nodes: [{ id: 'a', fill: '#fde68a', stroke: '#b07d00' }], edges: [] },
      { type: 'architecture', nodes: [{ id: 'a', title: 'A', fill: '#0b4f59' }], edges: [] },
      { type: 'state', states: [{ id: 'a', stroke: '#123456' }], transitions: [] },
    ]) {
      const text = toOak(x);
      expect(text).toMatch(/(fill|stroke): "#/);
      expect(parseOak(text).data).toEqual(x);
    }
  });
});

describe('text style attributes', () => {
  const text = { textColor: '#112233', font: 'serif', fontSize: 14, align: 'right', valign: 'bottom' };

  test('round-trip on every box kind and on free shapes', () => {
    for (const x of [
      { type: 'flow', nodes: [{ id: 'a', fill: '#fde68a', ...text }], edges: [] },
      { type: 'architecture', nodes: [{ id: 'a', title: 'A', textColor: 'red', font: 'mono' }], edges: [] },
      { type: 'state', states: [{ id: 'a', ...text }], transitions: [] },
      { type: 'er', entities: [{ id: 'a', fill: '#0b4f59', stroke: '#123456', ...text, columns: [] }], relations: [] },
      { type: 'class', classes: [{ id: 'a', fill: '#0b4f59', ...text, attributes: [], methods: [] }], relations: [] },
      { type: 'flow', nodes: [], edges: [], shapes: [{ id: 's1', kind: 'rect', x: 1, y: 2, text: 'Hola', ...text, fill: true }] },
    ]) {
      const oak = toOak(x);
      expect(oak).toMatch(/textColor: /);
      const back = parseOak(oak);
      expect(back.errors).toEqual([]);
      expect(back.data).toMatchObject(x);
    }
  });

  test('reads attributes; the schema rejects unknown values', () => {
    const data = parsed('class\nclass A "A" [font: hand, fontSize: 20, align: center, valign: top, textColor: amber]\n');
    expect(data.classes).toMatchObject([{ id: 'A', font: 'hand', fontSize: 20, align: 'center', valign: 'top', textColor: 'amber' }]);
    expect(FlowSpecSchema.safeParse(parsed('flow\na "A" [align: middle]\n')).success).toBe(false);
  });
});

describe('z (stacking order)', () => {
  test('round-trips on every box kind and on free shapes, negative included', () => {
    for (const x of [
      { type: 'flow', nodes: [{ id: 'a', z: 2 }], edges: [] },
      { type: 'architecture', nodes: [{ id: 'a', title: 'A', z: -3 }], edges: [] },
      { type: 'state', states: [{ id: 'a', z: 7 }], transitions: [] },
      { type: 'er', entities: [{ id: 'a', z: -1, columns: [] }], relations: [] },
      { type: 'class', classes: [{ id: 'a', z: 4, attributes: [], methods: [] }], relations: [] },
      { type: 'flow', nodes: [], edges: [], shapes: [{ id: 's1', kind: 'rect', x: 1, y: 2, text: 'Hola', z: -5 }] },
    ]) {
      const oak = toOak(x);
      expect(oak).toMatch(/z: -?\d/);
      const back = parseOak(oak);
      expect(back.errors).toEqual([]);
      expect(back.data).toMatchObject(x);
    }
  });

  test('is omitted when unset or 0', () => {
    expect(toOak({ type: 'flow', nodes: [{ id: 'a', z: 0 }], edges: [] })).not.toContain('z:');
    expect(toOak({ type: 'flow', nodes: [{ id: 'a' }], edges: [] })).not.toContain('z:');
  });

  test('invalid values fail the schema', () => {
    expect(FlowSpecSchema.safeParse(parsed('flow\na "A" [z: alto]\n')).success).toBe(false);
    expect(FlowSpecSchema.safeParse(parsed('flow\na "A" [z: 1.5]\n')).success).toBe(false);
    expect(FlowSpecSchema.safeParse(parsed('flow\na "A" [z: 2000000]\n')).success).toBe(false);
  });
});

describe('shadow, rotate, motion and speed', () => {
  const effects = { shadow: 'hard', rotate: -30.5 };
  const move = { motion: 'dot', speed: 'fast' };
  const free = [{ id: 's1', kind: 'rect', x: 1, y: 2, ...effects }, { id: 's2', kind: 'arrow', x: 1, y: 2, x2: 9, y2: 9, ...move }];

  test.each([
    { type: 'flow', nodes: [{ id: 'a', ...effects }], edges: [{ from: 'a', to: 'a', ...move }], shapes: free },
    { type: 'architecture', nodes: [{ id: 'a', title: 'A', ...effects }], edges: [{ from: 'a', to: 'a', ...move }], shapes: free },
    { type: 'state', states: [{ id: 'a', ...effects }], transitions: [{ from: 'a', to: 'a', ...move }], shapes: free },
    { type: 'er', entities: [{ id: 'a', ...effects, columns: [] }], relations: [{ from: 'a', to: 'a', ...move }], shapes: free },
    { type: 'class', classes: [{ id: 'a', ...effects, attributes: [], methods: [] }], relations: [{ from: 'a', to: 'a', ...move }], shapes: free },
  ])('round-trip on $type and its free shapes', (x) => {
    const oak = toOak(x);
    expect(oak).toContain('shadow: hard, rotate: -30.5');
    expect(oak).toContain('motion: dot, speed: fast');
    const back = parseOak(oak);
    expect(back.errors).toEqual([]);
    expect(back.data).toEqual(x);
    expect(DiagramSpecSchema.safeParse(back.data).success).toBe(true);
  });

  test('a bare word goes to them only when no older field takes it', () => {
    expect(parsed('flow\na [deep]\na -> a [glow, slow]\n')).toMatchObject({ nodes: [{ shadow: 'deep' }], edges: [{ motion: 'glow', speed: 'slow' }] });
    expect(parsed('architecture\na "A" [soft]\na -> a [normal]\n')).toMatchObject({ nodes: [{ variant: 'soft' }], edges: [{ weight: 'normal' }] });
    expect(parseOak('flow\na\na -> a [none]\n').errors.map((e) => e.message)).toEqual([expect.stringMatching(/start: none.*end: none/)]);
  });
});

describe('locked positions', () => {
  test('@ x,y locked on a declaration', () => {
    const data = parsed(`flow right
a "A" @ 10,20 locked
b "B" @ 30,40
`);
    expect(data.positions).toEqual({ a: { x: 10, y: 20, locked: true }, b: { x: 30, y: 40 } });
  });

  test('canonical text writes locked after the position and in the positions block', () => {
    const x = { type: 'flow', nodes: [{ id: 'a' }], edges: [], positions: { a: { x: 1, y: 2, locked: true }, ghost: { x: 3, y: 4, locked: true } } };
    const text = toOak(x);
    expect(text).toContain('a @ 1,2 locked');
    expect(text).toContain('  ghost 3, 4 locked');
    expect(parseOak(text).data).toEqual(x);
  });

  test('a node whose label is the word locked is still a label', () => {
    expect(parsed('flow right\na locked\n').nodes).toEqual([{ id: 'a', label: 'locked' }]);
  });

  test('locked on a free shape is reported', () => {
    const r = parseOak('flow right\na\nshape s1 rect "x" @ 1,2 locked\n');
    expect(r.errors.map((e) => e.message)).toEqual([expect.stringContaining('«locked» solo aplica a nodos')]);
  });
});

describe('vocabulary mirrors the connector style schemas', () => {
  test.each([
    [EDGE_ROUTES, EdgeRouteSchema.options],
    [EDGE_LINES, EdgeLineSchema.options],
    [EDGE_WEIGHTS, EdgeWeightNameSchema.options],
  ])('%j', (mine, schema) => {
    expect([...mine]).toEqual([...schema]);
  });
});
