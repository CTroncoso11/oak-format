import { describe, expect, test } from 'vitest';
import { FORMAT_MAX } from '../model/look/rules.js';
import { dslTexts } from '../i18n/dsl.js';
import { lookTexts } from '../i18n/look.js';
import { getAt } from '../model/path.js';
import { selectorKeys } from '../model/look/table.js';
import { readDiagram } from '../read-diagram.js';
import { StylesSchema } from '../specs/look.js';
import { DiagramSpecSchema } from '../types.js';
import { parseOak, toOak } from './index.js';
import type { JsonObject } from './values.js';

const read = (text: string): JsonObject => {
  const r = parseOak(text);
  expect(r.errors, text).toEqual([]);
  return r.data as JsonObject;
};
const errorLines = (text: string): number[] => parseOak(text).errors.map((e) => e.line);

const STYLED = `architecture right format 2

color marca "#c33c00"

style node [shadow: soft]
style .critico [fill: "#fde8e8", stroke: marca, weight: 2.5]

app "App" [class: critico]
api "API" [class: [critico, urgente], opacity: 0.5]

app -> api [travel: both, weight: 3]
`;

describe('format, colors and styles', () => {
  test.each([
    ['canonical', STYLED],
    ['without blank lines', STYLED.replace(/\n\n/g, '\n')],
  ])('read as data and written back: %s', (_name, text) => {
    const data = read(text);
    expect(data).toEqual({
      type: 'architecture',
      direction: 'right',
      format: 2,
      colors: { marca: '#c33c00' },
      styles: { node: { order: 1, shadow: 'soft' }, '.critico': { order: 2, fill: '#fde8e8', stroke: 'marca', weight: 2.5 } },
      nodes: [
        { id: 'app', title: 'App', class: 'critico' },
        { id: 'api', title: 'API', class: ['critico', 'urgente'], opacity: 0.5 },
      ],
      edges: [{ from: 'app', to: 'api', travel: 'both', weight: 3 }],
    });
    expect(toOak(data)).toBe(STYLED);
  });

  test('an order that is not the one of its line is written, and a tie goes by the name', () => {
    const data = { type: 'flow', format: 2, styles: { '.b': { order: 5, line: 'dashed' }, '.a': { order: 5 }, edge: { order: 1, color: 'red' } }, nodes: [], edges: [] };
    const text = toOak(data);
    expect(text).toContain('style edge [color: red]\nstyle .a [order: 5]\nstyle .b [order: 5, line: dashed]\n');
    expect(read(text)).toEqual(data);
  });

  test('colors are written by name', () => {
    expect(toOak({ type: 'flow', format: 2, colors: { b: '#000000', a: '#ffffff' }, edges: [] })).toContain('color a "#ffffff"\ncolor b "#000000"\n');
  });

  test('every property of a style, with words that look like a literal', () => {
    const look = {
      order: 1, class: 'x', fill: 'no', stroke: 'on', color: 'true', textColor: 'null', font: 'mono', fontSize: 14, align: 'left', valign: 'top', shadow: 'hard', line: 'dotted',
      weight: 'thick', opacity: 0, route: 'curved', start: 'none', end: 'open', motion: 'dot', speed: 'fast', travel: 'back',
      fillTo: 'null', fillAngle: 45, radius: 0, shadowColor: 'off', shadowX: -3, shadowY: 0, shadowBlur: 7.5, shadowOpacity: 0.4, dash: [8, 4, 0.5], headSize: 1.5, carry: 'true', every: 1200,
      figure: 'hexagon', iconColor: 'no', iconFill: 'off', subColor: 'on', titleFill: 'null', titleCase: 'plain', titlePlace: 'above', glow: 12, glowColor: 'true', rotate: -8, scale: 1.2, shiftX: 4, shiftY: -4, corner: 14, labelFill: 'no', labelStroke: 'yes',
      labelColor: 'si', labelFont: 'mono', labelSize: 11, pattern: 'grid', patternColor: 'on', patternSize: 24, patternMotion: 'drift', aura: 'no', auraTo: 'off', auraMotion: 'pulse', pad: 40, accent: 'true', surface: 'false', series: ['no', '#112233'],
    };
    expect(Object.keys(look).filter((key) => key !== 'order').sort()).toEqual([...selectorKeys('.', '')].sort());
    const data = { type: 'flow', format: 5, styles: { '.todo': look, shape: { order: 2, fill: true }, '.x': { order: 3, fill: false } }, nodes: [{ id: 'a' }], edges: [] };
    expect(StylesSchema.safeParse(data.styles).success).toBe(true);
    const text = toOak(data);
    expect(read(text)).toEqual(data);
    expect(toOak(read(text))).toBe(text);
  });

  test('definitions a line cannot hold are kept with set', () => {
    for (const data of [
      { type: 'flow', format: 2, colors: {}, styles: {}, nodes: [{ id: 'a' }], edges: [] },
      { type: 'flow', format: 2, colors: { Marca: '#000000' }, styles: { '.a': { fill: 'red' } }, nodes: [{ id: 'a' }], edges: [] },
      { type: 'flow', colors: { marca: '#000000' }, nodes: [{ id: 'a' }], edges: [] },
      { type: 'flow', format: 'dos', nodes: [{ id: 'a' }], edges: [] },
      { type: 'flow', format: 2, styles: JSON.parse('{"__proto__":{"order":1}}') as JsonObject, edges: [] },
    ]) {
      expect(read(toOak(data))).toEqual(data);
    }
  });

  test.each(['sequence', 'gantt', 'mindmap', 'gitgraph', 'chart', 'wireframe', 'er', 'class', 'state', 'flow'])('%s takes them too', (type) => {
    const text = `${type} format 2\ncolor marca "#c33c00"\nstyle shape [color: marca]\n`;
    expect(read(text)).toMatchObject({ type, format: 2, colors: { marca: '#c33c00' }, styles: { shape: { order: 1, color: 'marca' } } });
    expect(read(toOak(read(text)))).toEqual(read(text));
  });

  test('the chart kind and the direction keep their place in the first line', () => {
    expect(toOak(read('chart format 2 pie\nseries "a" 1\n'))).toMatch(/^chart pie format 2\n/);
    expect(toOak(read('flow format 2 right\na\n'))).toMatch(/^flow right format 2\n/);
  });
});

describe('without format the lines mean what they always did', () => {
  test('color and style are boxes', () => {
    const text = 'flow right\ncolor marca "#c33c00"\nstyle .x\nmotion a\nicon\npacket\n';
    const data = read('flow right\ncolor "marca"\nstyle .x\nmotion a\nicon\npacket\n');
    expect(data.nodes).toEqual([{ id: 'color', label: 'marca' }, { id: 'style', label: '.x' }, { id: 'motion', label: 'a' }, { id: 'icon' }, { id: 'packet' }]);
    expect(parseOak(text).data).toMatchObject({ nodes: [{ id: 'color', label: 'marca "#c33c00"' }, { id: 'style', label: '.x' }, {}, {}, {}] });
    expect(toOak(data)).toBe('flow right\n\ncolor "marca"\nstyle ".x"\nmotion "a"\nicon\npacket\n');
  });

  test.each(['flow', 'architecture', 'sequence', 'er', 'class', 'state', 'gantt', 'gitgraph', 'chart pie', 'mindmap', 'wireframe'])('%s: a definition with an error says once that the file has no format', (type) => {
    const text = `${type}\ncolor marca "#c33c00"\nmotion latido 600ms\n  at 50% [scale: 1.1]\npacket pedido "Pedido" [color: amber]\n`;
    const { errors } = parseOak(text);
    expect(errors.filter(({ message }) => message === lookTexts().needsFormat(2))).toHaveLength(1);
    expect(errors.filter(({ line, message }) => line > 1 && message !== lookTexts().needsFormat(2))).toEqual([]);
  });

  test('also at the root of a file with pages, and in its pages', () => {
    const page = 'page a "A"\n  flow\n  a\n';
    expect(parseOak(`pages "X"\ncolor marca "#c33c00"\n${page}`).errors).toMatchObject([{ line: 2, message: lookTexts().needsFormat(2) }]);
    expect(parseOak(`pages "X"\n${page}  packet pedido [trail]\n`).errors).toMatchObject([{ line: 5, message: lookTexts().needsFormat(2) }]);
  });

  test('a line that is right as a box stays a box, with a notice', () => {
    const { data, errors } = parseOak('flow\ncolor marca "#c33c00"\nb\n');
    expect(errors).toEqual([]);
    expect(readDiagram(data).notices).toEqual([{ path: ['nodes', 0], message: lookTexts().needsFormat(2) }]);
    expect(readDiagram(read('flow\ncolor "marca"\npacket "pedido"\nmotion a\n')).notices).toEqual([]);
  });

  test('a point without its indent says where it goes', () => {
    expect(parseOak('flow format 2\nmotion latido 600ms\nat 50% [scale: 1.1]\n').errors.map(({ line, message }) => [line, message])).toContainEqual([3, dslTexts().look.loosePoint]);
    expect(read('flow format 2\nat 50%\n')).toMatchObject({ nodes: [{ id: 'at', label: '50%' }] });
  });

  test('with format the same boxes are written with node, at any depth', () => {
    const words = ['color', 'style', 'motion', 'packet', 'icon'];
    for (const data of [
      { type: 'flow', format: 2, nodes: words.map((id) => ({ id, label: 'L' })), edges: [{ from: 'color', to: 'style' }] },
      { type: 'architecture', format: 2, nodes: words.map((id) => ({ id })), zones: [{ id: 'z', title: 'Z', nodes: [{ id: 'color2' }] }], edges: [{ from: 'icon', to: 'color' }] },
    ]) {
      const text = toOak(data);
      for (const word of words) expect(text).toMatch(new RegExp(`^node ${word}\\b`, 'm'));
      expect(read(text)).toEqual(data);
      const { format: _, ...old } = data;
      expect(toOak(old)).not.toContain('node ');
      expect(read(toOak(old))).toEqual(old);
    }
  });
});

describe('a line that starts with a definition word', () => {
  test.each([
    ['style without its dot', 'style critico [fill: "#ffffff"]'],
    ['colour with five digits', 'style .critico [fill: "#fffff"]'],
    ['capital letter', 'color Marca "#c33c00"'],
    ['colour that is not hexadecimal', 'color marca rojo'],
    ['colour without quotes and one digit short', 'color marca #c33c0'],
    ['name of the palette', 'color teal "#c33c00"'],
    ['colour without a value', 'color marca'],
    ['only the word', 'color'],
    ['only the word style', 'style'],
    ['too much text', 'color marca "#c33c00" "#000000"'],
    ['text after the selector', 'style .a "Texto" [fill: red]'],
    ['a position', 'style .a @ 10,20'],
    ['a property that does not exist', 'style .a [rotate: 4]'],
    ['a property of another kind of element', 'style edge [fill: red]'],
    ['a value out of range', 'style .a [weight: 90]'],
    ['an order that is not a number', 'style .a [order: x]'],
    ['an inherited name as a property', 'style .a [constructor: 1]'],
    ['an inherited name as a style', 'style .__proto__ [fill: red]'],
    ['an inherited name as a colour', 'color __proto__ "#c33c00"'],
    ['a word of a later format', 'motion latido 600ms'],
  ])('%s: an error on its line, and never a box', (_name, line) => {
    for (const type of ['architecture', 'flow']) {
      const r = parseOak(`${type} format 2\n${line}\napi\n`);
      expect(r.errors.map((e) => e.line)).toEqual([2]);
      expect(r.data).toMatchObject({ nodes: [{ id: 'api' }] });
    }
  });

  test('a name defined twice is an error in the second line, and the first one stays', () => {
    const r = parseOak('flow format 2\ncolor a "#111111"\ncolor a "#222222"\nstyle .a [fill: red]\nstyle .a [line: dashed]\ncolor constructor "#333333"\n');
    expect(r.errors.map((e) => e.line)).toEqual([3, 5]);
    expect(r.data).toMatchObject({ colors: { a: '#111111', constructor: '#333333' }, styles: { '.a': { order: 1, fill: 'red' } } });
  });

  test('lines under a definition are an error', () => {
    const r = parseOak('flow format 2\nstyle .a [fill: red]\n  api\n');
    expect(r.errors.map((e) => e.line)).toEqual([3]);
    expect(r.data).not.toHaveProperty('nodes');
  });

  test('the error points at the value of the property', () => {
    const [error] = parseOak('flow format 2\nstyle .a [fill: red, weight: 90]\n').errors;
    expect(error).toMatchObject({ line: 2, col: 30 });
    expect(parseOak('flow format 2\nstyle .a [fil: red]\n').errors[0]?.message).toContain('«fill»');
  });

  test.each(['on', 'off', 'yes', 'no', 'si', 'sí', 'true', 'false', 'ON'])('style shape takes fill: %s like a free shape does', (value) => {
    const fill = getAt(read(`flow format 2\nshape s rect [fill: ${value}] @ 1,2\n`), 'shapes.0.fill');
    expect(typeof fill).toBe('boolean');
    expect(getAt(read(`flow format 2\nstyle shape [fill: ${value}]\n`), 'styles.shape.fill')).toBe(fill);
  });

  test('style shape takes the word fill alone, and no colour', () => {
    expect(read('flow format 2\nstyle shape [fill]\n')).toMatchObject({ styles: { shape: { fill: true } } });
    for (const value of ['red', '"on"', '1']) expect(parseOak(`flow format 2\nstyle shape [fill: ${value}]\n`).errors.map(({ path }) => path)).toEqual(['styles.shape.fill']);
  });

  test('in a style with a name, on is still the name of a colour', () => {
    expect(read('flow format 2\ncolor on "#111111"\nstyle .a [fill: on]\n')).toMatchObject({ styles: { '.a': { fill: 'on' } } });
  });

  test('followed by an arrow it is a connection', () => {
    for (const type of ['architecture', 'flow']) expect(read(`${type} format 2\ncolor -> api\n`)).toMatchObject({ edges: [{ from: 'color', to: 'api' }] });
    const relation = { type: 'class', format: 2, classes: [], relations: [{ from: 'color', to: 'B', kind: 'association', fromCard: '1', toCard: '*' }] };
    expect(read(toOak(relation))).toEqual(relation);
  });

  test('indented, quoted or after node it is a box', () => {
    expect(read('architecture format 2\nnode color "C"\n"style" "S"\nzone z "Z"\n  icon "I"\n')).toMatchObject({
      nodes: [{ id: 'color', title: 'C' }, { id: 'style', title: 'S' }],
      zones: [{ nodes: [{ id: 'icon', title: 'I' }] }],
    });
  });
});

describe('format in the first line', () => {
  test('a newer one gives only the error of the version', () => {
    for (const text of ['architecture sideways format 9\npacket pedido\n???\n', 'pages "Compra" [format: 9, foo: 1]\nscene x\n']) {
      const r = parseOak(text);
      expect(r.errors.map((e) => e.message)).toEqual([lookTexts().formatTooNew(9, FORMAT_MAX)]);
      expect(r.errors[0]?.line).toBe(1);
      expect(r.data).toBeUndefined();
    }
  });

  test.each(['flow format', 'flow format right', 'flow format dos', 'flow format 1', 'flow format 2.5', 'flow format "2"', 'pages "P" [format: dos]', 'pages "P" [format: 1]'])('%s is one error', (head) => {
    expect(errorLines(`${head}\ncolor marca "#c33c00"\n`)).toEqual([1]);
  });
});

describe('pages', () => {
  const PAGES = `pages "Compra" [format: 2]

color marca "#c33c00"

style node [shadow: soft]
style .critico [stroke: marca]

page a "A"
  architecture right

  color otro "#123456"

  style .critico [fill: otro]

  node style "S" [class: critico]

page b "B"
  flow

  x [class: critico]
`;

  test('shared definitions go before the first page, and each page has its own', () => {
    const data = read(PAGES);
    expect(data).toEqual({
      type: 'pages',
      title: 'Compra',
      format: 2,
      colors: { marca: '#c33c00' },
      styles: { node: { order: 1, shadow: 'soft' }, '.critico': { order: 2, stroke: 'marca' } },
      pages: [
        {
          id: 'a',
          name: 'A',
          diagram: {
            type: 'architecture', direction: 'right', colors: { otro: '#123456' }, styles: { '.critico': { order: 1, fill: 'otro' } },
            nodes: [{ id: 'style', title: 'S', class: 'critico' }], edges: [],
          },
        },
        { id: 'b', name: 'B', diagram: { type: 'flow', nodes: [{ id: 'x', class: 'critico' }], edges: [] } },
      ],
    });
    expect(toOak(data)).toBe(PAGES);
  });

  test('a definition after a page and a format inside one are errors', () => {
    expect(errorLines('pages [format: 2]\npage a\n  flow\ncolor marca "#c33c00"\nstyle .a [fill: red]\n')).toEqual([4, 5]);
    for (const root of ['pages', 'pages [format: 2]']) {
      const r = parseOak(`${root}\npage a\n  flow format 2\n  color marca "#c33c00"\n`);
      expect(r.errors.map((e) => e.line)).toEqual([3]);
      expect(r.data).not.toHaveProperty('pages.0.diagram.nodes');
    }
  });

  test('an error of a shared definition and of one of a page point at their line', () => {
    expect(errorLines('pages [format: 2]\ncolor Marca "#c33c00"\npage a\n  flow\n  style x\n')).toEqual([2, 5]);
  });

  test('without format a page reads and writes what it did', () => {
    const data = read('pages\npage a\n  flow\n  color "C"\n');
    expect(data).toEqual({ type: 'pages', pages: [{ id: 'a', diagram: { type: 'flow', nodes: [{ id: 'color', label: 'C' }], edges: [] } }] });
    expect(toOak(data)).toBe('pages\n\npage a\n  flow\n\n  color "C"\n');
    expect(errorLines('pages\ncolor marca "#c33c00"\npage a\n  flow\n')).toEqual([2]);
  });

  test('data that has no line is kept', () => {
    const data = { type: 'pages', format: 2, colors: {}, styles: { x: 1 }, pages: [{ id: 'a', diagram: { type: 'flow', format: 2, nodes: [{ id: 'color' }], edges: [] } }] };
    expect(read(toOak(data))).toEqual(data);
  });
});

describe('new fields', () => {
  const node = { class: ['a', 'b'], fill: '#fde68a', line: 'dashed', weight: 2.5, opacity: 0.5 };
  const edge = { class: 'a', route: 'curved', color: '#123456', weight: 0.5, opacity: 0, motion: 'dot', travel: 'both' };
  const shapes = [
    { id: 's1', kind: 'rect', x: 1, y: 2, class: 'true', weight: 24, opacity: 1 },
    { id: 's2', kind: 'arrow', x: 1, y: 2, x2: 9, y2: 9, class: ['a'], weight: 3, opacity: 0.25, motion: 'dashes', travel: 'back' },
  ];
  const kinds = [
    { type: 'flow', nodes: [{ id: 'a', ...node }], edges: [{ from: 'a', to: 'a', ...edge }], shapes },
    { type: 'architecture', nodes: [{ id: 'a', title: 'A', ...node }], edges: [{ from: 'a', to: 'a', ...edge }], shapes },
    { type: 'state', states: [{ id: 'a', ...node }], transitions: [{ from: 'a', to: 'a', ...edge }], shapes },
    { type: 'er', entities: [{ id: 'a', ...node, columns: [] }], relations: [{ from: 'a', to: 'a', ...edge }], shapes },
    { type: 'class', classes: [{ id: 'a', ...node, attributes: [], methods: [] }], relations: [{ from: 'a', to: 'a', ...edge }], shapes },
  ];

  test.each(kinds)('round-trip in $type, its connections and its free shapes', (body) => {
    const data = { ...body, format: 2 };
    const text = toOak(data);
    expect(read(text)).toEqual(data);
    expect(toOak(read(text))).toBe(text);
    expect(DiagramSpecSchema.safeParse(body).error?.issues ?? []).toEqual([]);
  });

  test('round-trip inside pages', () => {
    const data = { type: 'pages', format: 2, pages: kinds.map((diagram) => ({ id: diagram.type, diagram })) };
    expect(read(toOak(data))).toEqual(data);
  });

  test('a bare number is a number, a quoted one is a text', () => {
    const data = read('flow\na [weight: 2]\nb [weight: "2"]\na -> b [weight: 0.5]\n');
    expect(data).toMatchObject({ nodes: [{ weight: 2 }, { weight: '2' }], edges: [{ weight: 0.5 }] });
    expect(read(toOak(data))).toEqual(data);
  });

  test('the route of a relation keeps the place it had in the text', () => {
    expect(toOak({ type: 'er', entities: [], relations: [{ from: 'a', to: 'b', labelAt: 0.5, route: 'curved' }] })).toContain('a -> b [labelAt: 0.5, route: curved]');
  });
});

describe('flags', () => {
  const NODES = 'a\nb\n';
  test.each([
    ['flow', `${NODES}a -> b [both]`, 'edges', { kind: 'both' }],
    ['flow', `${NODES}a -> b [thick, dashed]`, 'edges', { weight: 'thick', line: 'dashed' }],
    ['flow', `${NODES}a -> b [normal, slow]`, 'edges', { weight: 'normal', speed: 'slow' }],
    ['er', 'a ||--o{ b [normal, dot]', 'relations', { speed: 'normal', motion: 'dot' }],
    ['class', 'a --> b [normal, none]', 'relations', { speed: 'normal', motion: 'none' }],
    ['flow', 'a [none]', 'nodes', { shadow: 'none' }],
    ['architecture', 'a "A" [soft, risk: x, box3d]', 'nodes', { variant: 'soft', box3d: true }],
    ['flow', 'shape s rect [dashed, thick, fill, deep]', 'shapes', { line: 'dashed', weight: 'thick', fill: true, shadow: 'deep' }],
  ])('%s: %s', (type, body, key, expected) => {
    expect(parseOak(`${type}\n${body}\n`).data).toMatchObject({ [key]: [expected] });
  });

  test('a border takes the words of a line', () => {
    expect(read('flow\na [dashed, thick]\n')).toMatchObject({ nodes: [{ line: 'dashed', weight: 'thick' }] });
  });

  test('travel and opacity have none', () => {
    for (const flag of ['forward', 'back', 'opacity', 'travel']) expect(errorLines(`flow\na -> b [${flag}]\n`)).toEqual([2]);
  });
});

describe('a colour without quotes', () => {
  const nodeOf = (attrs: string): unknown => {
    const r = parseOak(`flow format 2\na "A" [${attrs}]\n`);
    expect(r.errors).toEqual([]);
    return r.data;
  };

  test.each([
    ['fill: #c33c00', { fill: '#c33c00' }],
    ['fill: #C30, stroke: teal', { fill: '#C30', stroke: 'teal' }],
    ['stroke: teal, fill:#c30', { fill: '#c30', stroke: 'teal' }],
    ['fill: "#c30", stroke: #112233 ', { fill: '#c30', stroke: '#112233' }],
  ])('[%s] is read', (attrs, look) => {
    expect(nodeOf(attrs)).toMatchObject({ nodes: [{ id: 'a', ...look }] });
  });

  test('names a colour, with a comment after it', () => {
    const r = parseOak('flow format 2\ncolor marca #c30 # la de la marca\na "A" [fill: marca] #abc\n');
    expect(r).toMatchObject({ errors: [], data: { colors: { marca: '#c30' }, nodes: [{ id: 'a', fill: 'marca' }] } });
  });

  test('is the same file as with quotes, and it is written with them', () => {
    expect(toOak(nodeOf('fill: #c30'))).toContain('[fill: "#c30"]');
  });

  test.each(['a "A" #abc', 'a "A" [fill: red] #c33c00', 'a: #abc', 'a "A" # fill: #abc', '#c33c00'])('%j still has a comment', (line) => {
    const r = parseOak(`flow format 2\na\n${line.replace(/^a/, 'b')}\n`);
    expect(JSON.stringify(r)).not.toMatch(/#(abc|c33c00)/);
  });
});
