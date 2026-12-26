import { describe, expect, it } from 'vitest';
import { PALETTE } from '../../specs/color.js';
import { expectBestTime } from '../../test-utils/best-time.js';
import { DiagramSpecSchema } from '../../types.js';
import { isObject, type Json, type JsonObject } from '../model.js';
import { getAt } from '../path.js';
import { definitionsFor, definitionsOf, NO_DEFINITIONS } from './definitions.js';
import { lookOrigins, resolveLook } from './resolve.js';

const COLORS: JsonObject = { marca: '#c33c00' };

const flow = (styles: JsonObject, node: JsonObject = {}, edge: JsonObject = {}, more: JsonObject = {}): JsonObject => ({
  type: 'flow',
  format: 2,
  colors: COLORS,
  styles,
  nodes: [{ id: 'a', ...node }, { id: 'b' }],
  edges: [{ from: 'a', to: 'b', ...edge }],
  ...more,
});
const shape = (styles: JsonObject, look: JsonObject): JsonObject => flow(styles, {}, {}, { shapes: [{ id: 's', kind: 'rect', x: 0, y: 0, ...look }] });
const relation = (styles: JsonObject, look: JsonObject): JsonObject => ({
  type: 'er',
  format: 2,
  styles,
  entities: [{ id: 'a' }, { id: 'b' }],
  relations: [{ from: 'a', to: 'b', ...look }],
});
const A: JsonObject = { order: 1, fill: '#aaaaaa' };
const B: JsonObject = { order: 2, fill: '#bbbbbb' };
const at = (doc: JsonObject, path: string): Json | undefined => getAt(resolveLook(doc), path);

describe('resolveLook: who wins', () => {
  it.each<[string, JsonObject, string, Json | undefined]>([
    ['the base style', flow({ node: { order: 9, fill: '#111111' } }), 'nodes.0.fill', '#111111'],
    ['a class over the base style, whatever their order', flow({ node: { order: 9, fill: '#111111' }, '.a': A }, { class: 'a' }), 'nodes.0.fill', '#aaaaaa'],
    ['the class defined last', flow({ '.a': A, '.b': B }, { class: ['a', 'b'] }), 'nodes.0.fill', '#bbbbbb'],
    ['the class defined last, written first in the box', flow({ '.a': A, '.b': B }, { class: ['b', 'a'] }), 'nodes.0.fill', '#bbbbbb'],
    ['the smaller name first when the order is the same', flow({ '.b': { ...B, order: 1 }, '.a': A }, { class: ['a', 'b'] }), 'nodes.0.fill', '#bbbbbb'],
    ['the own field over all of them', flow({ node: A, '.b': B }, { class: 'b', fill: '#cccccc' }), 'nodes.0.fill', '#cccccc'],
    ['the own field that says less than the class', flow({ '.a': { order: 1, opacity: 0.2 } }, { class: 'a', opacity: 1 }), 'nodes.0.opacity', 1],
    ['each property on its own', flow({ '.a': { ...A, shadow: 'soft' }, '.b': B }, { class: ['a', 'b'] }), 'nodes.0.shadow', 'soft'],
    ['nothing for a box without the class', flow({ '.a': A }, { class: 'a' }), 'nodes.1.fill', undefined],
    ['the style over the default of a free shape', shape({ '.a': { order: 1, fill: true } }, { class: 'a' }), 'shapes.0.fill', true],
    ['a free shape that says it has no fill', shape({ '.a': { order: 1, fill: true } }, { class: 'a', fill: false }), 'shapes.0.fill', false],
  ])('%s', (_, doc, path, value) => {
    expect(at(doc, path)).toEqual(value);
  });

  it('puts the style before the defaults of the schema', () => {
    const spec = DiagramSpecSchema.parse(resolveLook(shape({ shape: { order: 1, fill: true } }, {})));
    expect(spec.shapes?.[0]?.fill).toBe(true);
  });
});

describe('resolveLook: colours', () => {
  it.each<[string, JsonObject, string, Json | undefined]>([
    ['a colour of the file in a box', flow({}, { fill: 'marca' }), 'nodes.0.fill', '#c33c00'],
    ['the palette in the fill of a box', flow({}, { fill: 'teal' }), 'nodes.0.fill', '#0b4f59'],
    ['the palette in the border of a style', flow({ node: { order: 1, stroke: 'red' } }), 'nodes.0.stroke', '#b23a48'],
    ['a colour of the file in a style', flow({ node: { order: 1, stroke: 'marca' } }), 'nodes.0.stroke', '#c33c00'],
    ['the palette name in the text of a box', flow({}, { textColor: 'teal' }), 'nodes.0.textColor', 'teal'],
    ['the palette name in a free shape', shape({}, { color: 'teal' }), 'shapes.0.color', 'teal'],
    ['the palette name in a connection', flow({}, {}, { color: 'red' }), 'edges.0.color', 'red'],
    ['a colour of the file in a connection', flow({}, {}, { color: 'marca' }), 'edges.0.color', '#c33c00'],
    ['a colour that does not exist', flow({}, { fill: 'nada' }), 'nodes.0.fill', undefined],
    ['the style under an own colour that does not exist', flow({ node: A }, { fill: 'nada' }), 'nodes.0.fill', '#aaaaaa'],
    ['the style under a class whose colour does not exist', flow({ node: A, '.x': { order: 2, fill: 'nada' } }, { class: 'x' }), 'nodes.0.fill', '#aaaaaa'],
    ['a colour called constructor', flow({}, { fill: 'constructor' }), 'nodes.0.fill', undefined],
    ['something that is not a colour, for the schema to refuse', flow({}, { fill: 'No es un color' }), 'nodes.0.fill', 'No es un color'],
  ])('%s', (_, doc, path, value) => {
    expect(at(doc, path)).toEqual(value);
  });
});

describe('resolveLook: what each element takes', () => {
  const mixed: JsonObject = { order: 1, fill: '#fde8e8', line: 'dashed', start: 'arrow', speed: 'fast', color: 'red', shadow: 'soft' };

  it('gives a connection only what is of a connection', () => {
    expect(at(flow({ '.x': { order: 1, fill: '#fde8e8', line: 'dashed' } }, {}, { class: 'x' }), 'edges.0')).toEqual({ from: 'a', to: 'b', line: 'dashed' });
  });

  it('gives the stronger of a line and a dash', () => {
    const dashed: JsonObject = { order: 1, dash: [6, 3] };
    expect(at(flow({ '.x': dashed }, { class: 'x', line: 'solid' }), 'nodes.0')).toEqual({ id: 'a', line: 'solid' });
    expect(at(flow({ '.x': dashed, '.y': { order: 2, line: 'dotted' } }, { class: ['x', 'y'] }), 'nodes.0')).toEqual({ id: 'a', line: 'dotted' });
    expect(at(flow({ '.x': { order: 1, line: 'dotted' } }, { class: 'x', dash: [6, 3] }), 'nodes.0')).toEqual({ id: 'a', line: 'dotted', dash: [6, 3] });
  });

  it('gives a box only what is of a box', () => {
    expect(at(flow({ '.x': mixed }, { class: 'x' }), 'nodes.0')).toEqual({ id: 'a', fill: '#fde8e8', line: 'dashed', shadow: 'soft' });
  });

  it('leaves the line and the ends of a relation of er and class alone', () => {
    expect(at(relation({ '.x': { ...mixed, end: 'none' } }, { class: 'x' }), 'relations.0')).toEqual({ from: 'a', to: 'b', color: 'red', speed: 'fast' });
    const cls: JsonObject = { type: 'class', format: 2, styles: { '.x': mixed }, classes: [{ id: 'a' }], relations: [{ from: 'a', to: 'a', class: 'x' }] };
    expect(at(cls, 'relations.0')).toEqual({ from: 'a', to: 'a', color: 'red', speed: 'fast' });
  });

  it('gives a free arrow its own part of a style of shapes', () => {
    const arrow = flow({ shape: { order: 1, shadow: 'soft', travel: 'both', fill: true, color: 'red' } }, {}, {}, { shapes: [{ id: 's', kind: 'arrow', x: 0, y: 0, x2: 9, y2: 9 }] });
    expect(at(arrow, 'shapes.0')).toEqual({ id: 's', kind: 'arrow', x: 0, y: 0, x2: 9, y2: 9, travel: 'both', color: 'red' });
  });

  it('gives a free shape no colour as its fill', () => {
    expect(at(shape({ '.x': mixed }, { class: 'x' }), 'shapes.0')).not.toHaveProperty('fill');
  });

  it('reaches nested zones, composite states and their children', () => {
    const arch: JsonObject = { type: 'architecture', format: 2, styles: { node: A }, zones: [{ id: 'z', title: 'Z', zones: [{ id: 'y', title: 'Y', nodes: [{ id: 'a', title: 'A' }] }] }], edges: [] };
    expect(at(arch, 'zones.0.zones.0.nodes.0.fill')).toBe('#aaaaaa');
    const state: JsonObject = { type: 'state', format: 2, styles: { '.a': A, '.b': B }, states: [{ id: 'p', class: 'a', states: [{ id: 'q', class: 'b' }] }, { id: 'r', states: [{ id: 't', class: 'b' }] }], transitions: [] };
    expect(at(state, 'states')).toEqual([
      { id: 'p', fill: '#aaaaaa', states: [{ id: 'q', fill: '#bbbbbb' }] },
      { id: 'r', states: [{ id: 't', fill: '#bbbbbb' }] },
    ]);
  });

  it('dresses the free shapes of a diagram without boxes', () => {
    const gantt: JsonObject = { type: 'gantt', format: 2, styles: { shape: { order: 1, opacity: 0.5 } }, sections: [], shapes: [{ id: 's', kind: 'rect', x: 0, y: 0 }] };
    expect(at(gantt, 'shapes.0.opacity')).toBe(0.5);
  });
});

describe('resolveLook: the look of format 2 that is not one value alone', () => {
  const edgeOf = (styles: JsonObject, own: JsonObject): unknown => at(flow(styles, {}, own), 'edges.0');

  it('joins the details of a shadow, a gradient and a radius of each level, property by property', () => {
    const doc = flow(
      { node: { order: 1, shadow: 'deep', shadowColor: 'marca', radius: 4, fillTo: 'marca' }, '.x': { order: 2, shadowX: 6, radius: 20 } },
      { class: 'x', shadowX: 0, shadowColor: 'red', fillAngle: 45 },
    );
    expect(at(doc, 'nodes.0')).toEqual({ id: 'a', shadow: 'deep', shadowColor: PALETTE.red, shadowX: 0, radius: 20, fillTo: '#c33c00', fillAngle: 45 });
  });

  it.each<[string, JsonObject, JsonObject, JsonObject]>([
    ['the packet of the connection over the dot of a style', { edge: { order: 1, motion: 'dot', speed: 'fast' } }, { carry: 'pedido' }, { carry: 'pedido', speed: 'fast' }],
    ['the dot of the connection over the packet of a style', { edge: { order: 1, carry: 'pedido' } }, { motion: 'dot' }, { motion: 'dot' }],
    ['the packet of the stronger style', { edge: { order: 1, motion: 'dot' }, '.x': { order: 2, carry: 'pedido' } }, { class: 'x' }, { carry: 'pedido' }],
    ['the dot of the stronger style', { edge: { order: 1, carry: 'pedido' }, '.x': { order: 2, motion: 'dot' } }, { class: 'x' }, { motion: 'dot' }],
    ['the movement of one style that says both', { edge: { order: 1, carry: 'pedido', motion: 'dot' } }, {}, { motion: 'dot' }],
    ['a packet and dashes together', { edge: { order: 1, motion: 'dashes' } }, { carry: 'pedido' }, { motion: 'dashes', carry: 'pedido' }],
    ['the animation of the connection over the speed of a style', { edge: { order: 1, speed: 'fast' } }, { motion: 'latido' }, { motion: 'latido' }],
    ['the speed of the connection over the animation of a style', { edge: { order: 1, motion: 'latido' } }, { speed: 'fast' }, { speed: 'fast' }],
    ['the speed of the packet next to the animation of a style', { edge: { order: 1, motion: 'latido', carry: 'pedido' } }, { speed: 'fast' }, { motion: 'latido', carry: 'pedido', speed: 'fast' }],
    ['the three of one style', { edge: { order: 1, motion: 'latido', carry: 'pedido', speed: 'slow' } }, {}, { motion: 'latido', carry: 'pedido', speed: 'slow' }],
  ])('keeps %s', (_, styles, own, look) => {
    expect(edgeOf(styles, own)).toEqual({ from: 'a', to: 'b', ...look });
  });

  it('leaves what is written together on one connection, for its own error', () => {
    expect(edgeOf({ edge: { order: 1, color: 'red' } }, { carry: 'pedido', motion: 'dot' })).toMatchObject({ carry: 'pedido', motion: 'dot' });
  });

  it('says who gives only what is drawn', () => {
    const doc = flow({ edge: { order: 1, motion: 'dot', color: 'red' } });
    expect(lookOrigins(doc, { from: 'a', to: 'b', carry: 'pedido' }, 'edge')).toEqual({ color: { from: 'style', selector: 'edge', value: 'red' }, carry: { from: 'own', value: 'pedido' } });
  });
});

describe('resolveLook: the document', () => {
  it('leaves no name of a look in the result and does not touch its input', () => {
    const doc = flow({ '.a': A }, { class: 'a', stroke: 'marca' }, { class: ['a'] }, { shapes: [{ id: 's', kind: 'rect', x: 0, y: 0, class: 'a' }] });
    const before = structuredClone(doc);
    const text = JSON.stringify(resolveLook(doc));
    for (const word of ['class', 'format', 'colors', 'styles', 'marca']) expect(text).not.toContain(`"${word}"`);
    expect(doc).toEqual(before);
  });

  it('is the same object without a format, whatever it holds', () => {
    const { format: _, ...doc } = flow({ node: A }, { class: 'a', fill: 'teal' });
    expect(resolveLook(doc)).toBe(doc);
    expect(resolveLook(doc, NO_DEFINITIONS)).toBe(doc);
  });

  it('keeps the elements that no style touches', () => {
    const doc = flow({ '.a': A }, { class: 'a' });
    const nodes = doc.nodes;
    expect(at(doc, 'nodes.1')).toBe(Array.isArray(nodes) ? nodes[1] : undefined);
  });

  it('is remembered for a document and its shared definitions', () => {
    const doc = flow({ node: A });
    expect(resolveLook(doc)).toBe(resolveLook(doc));
    const file: JsonObject = { type: 'pages', format: 2, styles: { node: A }, pages: [{ id: 'p', name: 'P', diagram: { type: 'flow', nodes: [{ id: 'a' }], edges: [] } }] };
    expect(definitionsFor(file, 'p')).toBe(definitionsFor(file, 'p'));
  });

  it.each(['constructor', '__proto__', 'toString', 'hasOwnProperty'])('takes a class called %s as a name that does not exist', (name) => {
    expect(at(flow({ '.a': A }, { class: name }), 'nodes.0')).toEqual({ id: 'a' });
  });

  it('gives no inherited value to an element with a key called __proto__', () => {
    const node: unknown = JSON.parse('{"id":"a","class":"a","__proto__":{"stroke":"#000000"}}');
    if (!isObject(node)) throw new Error('not an object');
    const out = resolveLook({ ...flow({ '.a': A }), nodes: [node] });
    const [first] = Array.isArray(out.nodes) ? out.nodes : [];
    expect(isObject(first) && first.stroke).toBeUndefined();
    expect(isObject(first) && first.fill).toBe('#aaaaaa');
  });

  it('does not break with definitions and lists that are not what they should be', () => {
    const parts: JsonObject[] = [{ colors: 3 }, { styles: [] }, { styles: { node: 1, '.a': { fill: 'x y' }, malo: A } }, { nodes: 'x' }, { nodes: [null, 3] }, { nodes: [{ id: 'a', class: [1, null, 'a'] }] }];
    for (const broken of parts) {
      expect(() => resolveLook({ ...flow({}), ...broken })).not.toThrow();
    }
  });
});

describe('resolveLook: pages', () => {
  const page: JsonObject = { type: 'flow', styles: { '.a': { order: 1, stroke: '#111111' }, '.own': { order: 1, fill: '#222222' } }, nodes: [{ id: 'a', class: ['a', 'late', 'own'], textColor: 'marca' }], edges: [] };
  const file: JsonObject = {
    type: 'pages',
    format: 2,
    colors: COLORS,
    styles: { '.a': A, '.late': { order: 50, fill: '#333333', shadow: 'soft' } },
    pages: [{ id: 'p', name: 'P', diagram: page }, { id: 'q', name: 'Q', diagram: { file: 'otro.oak' } }],
  };

  it('replaces a shared rule whole, and puts the shared ones before those of the page', () => {
    for (const shared of [definitionsOf(file), definitionsFor(file, 'p')]) {
      expect(getAt(resolveLook(page, shared), 'nodes.0')).toEqual({ id: 'a', stroke: '#111111', fill: '#222222', shadow: 'soft', textColor: '#c33c00' });
    }
  });

  it('joins both levels with the shared ones first', () => {
    const { colors, styles } = definitionsFor(file, 'p');
    expect(colors).toEqual(COLORS);
    expect(Object.entries(styles).map(([name, { order }]) => [name, order])).toEqual([['.late', 1], ['.a', 2], ['.own', 3]]);
    expect(styles['.a']).toEqual({ order: 2, stroke: '#111111' });
  });

  it('shows the first page without a name, as the rest of the editor does', () => {
    expect(definitionsFor(file)).toEqual(definitionsFor(file, 'p'));
  });

  it('gives a page in another file nothing of this one', () => {
    expect(definitionsFor(file, 'q')).toBe(NO_DEFINITIONS);
  });

  it('is nothing without a format', () => {
    const { format: _, ...old } = file;
    expect(definitionsOf(old)).toBe(NO_DEFINITIONS);
    expect(definitionsFor(old, 'p')).toBe(NO_DEFINITIONS);
    expect(resolveLook(page, definitionsFor(old, 'p'))).toBe(page);
  });

  it('reads the palette in a page of a file that has a format and no definitions', () => {
    const plain: JsonObject = { type: 'flow', nodes: [{ id: 'a', fill: 'teal' }], edges: [] };
    const bare: JsonObject = { type: 'pages', format: 2, pages: [{ id: 'p', name: 'P', diagram: plain }] };
    expect(getAt(resolveLook(plain, definitionsFor(bare, 'p')), 'nodes.0.fill')).toBe('#0b4f59');
  });
});

describe('lookOrigins', () => {
  const styles: JsonObject = { node: { order: 1, shadow: 'soft', stroke: 'red' }, '.a': { order: 2, fill: 'marca', opacity: 0.5 } };

  it('says where each value comes from, and the value that is drawn', () => {
    const node: JsonObject = { id: 'a', class: 'a', opacity: 1 };
    const doc = { ...flow(styles), nodes: [node] };
    expect(lookOrigins(doc, node, 'node')).toEqual({
      shadow: { from: 'style', selector: 'node', value: 'soft' },
      stroke: { from: 'style', selector: 'node', value: '#b23a48' },
      fill: { from: 'style', selector: '.a', value: '#c33c00' },
      opacity: { from: 'own', value: 1 },
    });
  });

  it('gives only the own values without a format', () => {
    const node: JsonObject = { id: 'a', class: 'a', opacity: 1 };
    expect(lookOrigins({ type: 'flow', styles, nodes: [node], edges: [] }, node, 'node')).toEqual({ opacity: { from: 'own', value: 1 } });
  });
});

describe('resolveLook: time', () => {
  it('takes less than 10 ms for 200 boxes, 200 connections and 20 styles', () => {
    const styles: JsonObject = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i === 0 ? 'node' : `.s${i}`, { order: i, fill: 'marca', shadow: 'soft', weight: 2 }]));
    const make = (): JsonObject => ({
      type: 'flow',
      format: 2,
      colors: COLORS,
      styles,
      nodes: Array.from({ length: 200 }, (_, i) => ({ id: `n${i}`, class: [`s${(i % 19) + 1}`, `s${(i % 7) + 1}`] })),
      edges: Array.from({ length: 200 }, (_, i) => ({ from: `n${i}`, to: `n${(i + 1) % 200}`, class: `s${(i % 19) + 1}`, color: 'marca' })),
    });
    expectBestTime(10, () => {
      const doc = make();
      const start = performance.now();
      resolveLook(doc);
      return performance.now() - start;
    });
  });
});
