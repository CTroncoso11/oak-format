import { describe, expect, test } from 'vitest';
import { ZodError } from 'zod';
import { isObject, type JsonObject } from '../model/model.js';
import { readDiagram, readPages } from '../read-diagram.js';
import { parseOak, toOak } from './index.js';

function read(text: string): JsonObject {
  const { data, errors } = parseOak(text);
  expect(errors, text).toEqual([]);
  if (!isObject(data)) throw new Error('not an object');
  return data;
}

/** Reads a text, and checks that writing it and reading it again gives the same. */
function backAndForth(text: string): JsonObject {
  const data = read(text);
  const written = toOak(data);
  expect(read(written), written).toEqual(data);
  expect(toOak(read(written))).toBe(written);
  return data;
}

function fromJson(data: JsonObject): string {
  const text = toOak(data);
  expect(read(text), text).toEqual(data);
  return text;
}

const errorsOf = (text: string): [number, string][] => parseOak(text).errors.map(({ line, message }) => [line, message]);
const linesOf = (text: string): number[] => errorsOf(text).map(([line]) => line);

function catchIssues(data: unknown): (string | number)[][] {
  try {
    readDiagram(data);
    return [];
  } catch (error) {
    return error instanceof ZodError ? error.issues.map(({ path }) => path.map((key) => (typeof key === 'number' ? key : String(key)))) : [];
  }
}

const HEAD = 'architecture format 3\n';
const FENCE = '"""';

describe('dataset', () => {
  test('reads the types, none and quoted cells', () => {
    expect(backAndForth(`${HEAD}dataset pedidos "De prueba"\n  columns id number, "el nombre", pagado bool\n  row 1, "Polera, azul", true\n  row 2, none, none\n  row 3, "none", false\na "A"\n`).datasets).toEqual({
      pedidos: {
        title: 'De prueba',
        columns: [{ name: 'id', type: 'number' }, { name: 'el nombre', type: 'text' }, { name: 'pagado', type: 'bool' }],
        rows: [[1, 'Polera, azul', true], [2, null, null], [3, 'none', false]],
      },
    });
  });

  test('a text column keeps what looks like a number', () => {
    expect(backAndForth(`${HEAD}dataset d\n  columns rut, n number\n  row 007, 1e3\n  row 1.50, -0\n`)).toMatchObject({ datasets: { d: { rows: [['007', 1000], ['1.50', 0]] } } });
  });

  test.each([
    ['a row with fewer cells', 'columns a, b\n  row 1', 4],
    ['a row with more cells', 'columns a, b\n  row 1, 2, 3', 4],
    ['a word in a number', 'columns a, b number\n  row 1, dos', 4],
    ['a repeated column', 'columns a, a\n  row 1, 2', 3],
    ['a repeated key', 'columns a, b\n  row 1, 2\n  row 1, 3', 5],
    ['a row without its key', 'columns a, b\n  row none, 3', 4],
    ['an unknown type', 'columns a fecha\n  row 1', 3],
  ])('%s is an error in its line', (_, body, line) => {
    expect(linesOf(`${HEAD}dataset d\n  ${body}\nb "B"\n`)).toEqual([line]);
  });

  test('names like the ones of an object are data', () => {
    const rows = [['constructor', 1], ['toString', 2]];
    const text = `${HEAD}dataset __proto__\n  columns constructor, __proto__ number\n  row constructor, 1\n  row toString, 2\n`;
    const { errors, data } = parseOak(text);
    expect(errors).toEqual([]);
    const { datasets } = isObject(data) ? data : {};
    expect(isObject(datasets) && Object.getOwnPropertyDescriptor(datasets, '__proto__')?.value).toMatchObject({ rows });
  });
});

describe('body', () => {
  test('the text inside the quotes is raw', () => {
    const text = '{ "a": "#no" }\n\n  dentro // [x]\n\ty \\n';
    expect(backAndForth(`${HEAD}body b json [type: "application/json", title: "B"] ${FENCE}\n${text}\n${FENCE}\na "A"\n`)).toMatchObject({ bodies: { b: { format: 'json', type: 'application/json', title: 'B', text } }, nodes: [{ id: 'a' }] });
  });

  test('with the line ends of Windows it is the same text', () => {
    const text = `${HEAD}body b text ${FENCE}\nuno\n\ndos\n${FENCE}\na "A"\n`;
    expect(parseOak(text.replaceAll('\n', '\r\n'))).toMatchObject({ errors: [], data: { bodies: { b: { text: 'uno\n\ndos' } } } });
  });

  test('the errors after a block keep their line', () => {
    expect(linesOf(`${HEAD}body b text ${FENCE}\nuno\n???\n${FENCE}\na "A" [nada: 1]\n`)).toEqual([6]);
  });

  test('a block without an end is one error, in its first line', () => {
    expect(linesOf(`${HEAD}a "A"\nbody b text ${FENCE}\nuno\nb "B" [x\n`)).toEqual([3]);
  });

  test.each(['', '\n', 'a\n', '\na', `a\n${FENCE}\nb`, `  ${FENCE}`, '"', 'a\r\nb', '   sangría', '\\"""'])('%j comes back the same', (text) => {
    fromJson({ type: 'flow', format: 3, nodes: [{ id: 'a' }], edges: [], bodies: { b: { format: 'text', text } } });
  });

  test('inside a page its indentation is not part of the text', () => {
    const file: JsonObject = { type: 'pages', format: 3, pages: [{ id: 'p', name: 'P', diagram: { type: 'flow', nodes: [{ id: 'a' }], edges: [], bodies: { b: { format: 'yaml', text: 'a:\n  - 1\n\n  - 2' } } } }] };
    expect(fromJson(file)).toContain(`\n  body b yaml ${FENCE}\n`);
    const { errors } = parseOak(`${toOak(file)}  z "Z" [nada: 1]\n`);
    expect(errors.map(({ line }) => line)).toEqual([toOak(file).split('\n').length]);
  });

  test('in a file of before the quotes are only a text', () => {
    for (const head of ['flow', 'flow format 2']) expect(parseOak(`${head}\nbody b json ${FENCE}\nx "X"\n${FENCE}\n`).data).not.toHaveProperty('bodies');
  });
});

describe('packets, animations and actions', () => {
  test('the fields of a packet', () => {
    expect(backAndForth(`${HEAD}packet p "POST" [open, headers, body: b]\n  producto: "Zapatillas"\n  total: 45990\n  codigo: "007"\n  "a b": none\n  token: "tok" [private]\nbody b text "x"\n`).packets).toEqual({
      p: {
        label: 'POST', open: 'always', headers: true, body: 'b',
        fields: [{ name: 'producto', value: 'Zapatillas' }, { name: 'total', value: 45990 }, { name: 'codigo', value: '007' }, { name: 'a b', value: null }, { name: 'token', value: 'tok', private: true }],
      },
    });
  });

  test('an empty list of fields is kept', () => {
    fromJson({ type: 'flow', format: 3, nodes: [{ id: 'a' }], edges: [], packets: { p: { fields: [] }, q: { label: 'Q' } } });
  });

  test('keeps 0, false and empty values in their lines', () => {
    const data = backAndForth(`${HEAD}dataset d\n  columns id number, estado bool, nota text\n  row 0, false, ""\npacket p\n  x: false\n  y: 0\n  z: ""\n  t: none [private: false]\napi "API" [table: d, show: [id], rows: 3, meter: cpu, value: 0, warn: 0, crit: 0, max: 1, unit: "%", opacity: 0]\na "A"\na -> api : "" [latency: 0s]\nanimate\n  step : ""\n    count api 0 -> 0 [before: "", after: "", over: 0s, delay: 0s]\n    write api ""\n    camera api [zoom: 1, cut: false, over: 0s]\n    select d [estado: false, nota: ""]\n    data p "" [x: false, y: 0, z: ""]\n    set api [cpu: 0, over: 0s]\nscenario s [expect: 0]\n  data estado: false, nota: ""\n  step api : ""\nheat latency [data: d, on: id, time: nota, max: 1]\n`);
    expect(data).toMatchObject({
      datasets: { d: { rows: [[0, false, '']] } },
      packets: { p: { fields: [{ name: 'x', value: false }, { name: 'y', value: 0 }, { name: 'z', value: '' }, { name: 't', value: null, private: false }] } },
      edges: [{ from: 'a', to: 'api', label: '', latencyMs: 0 }],
      scenarios: [{ id: 's', expect: 0, data: { estado: false, nota: '' }, steps: [{ ids: ['api'], label: '' }] }],
    });
  });

  test('burst and the scale of one side', () => {
    expect(backAndForth(`${HEAD}motion e 900ms [burst: 14]\n  at 0% [scaleX: -1, scaleY: 0.5]\n`)).toMatchObject({ motions: { e: { burst: 14, frames: [{ at: 0, scaleX: -1, scaleY: 0.5 }] } } });
    expect(backAndForth(`${HEAD}motion e 900ms [burst: 4]\n`)).toMatchObject({ motions: { e: { burst: 4, frames: [] } } });
    expect(linesOf(`${HEAD}motion e 900ms [burst: 3]\n`)).toEqual([2]);
    expect(linesOf('flow format 2\nmotion e 900ms [burst: 14]\n  at 0% [scale: 1]\n')).toEqual([2]);
  });

  const inStep = (line: string): string => `${HEAD}a "A" [meter: cpu]\nanimate scene\n  step\n    ${line}\n`;
  const actionOf = (line: string): unknown => {
    const { animate } = backAndForth(inStep(line));
    const [step] = isObject(animate) && Array.isArray(animate.steps) ? animate.steps : [];
    return isObject(step) && Array.isArray(step.actions) ? step.actions[0] : undefined;
  };

  test.each<[string, JsonObject]>([
    ['count a 0 -> 1000 [before: "$", after: " CLP", with: wheel, over: 2s]', { do: 'count', on: 'a', from: 0, to: 1000, before: '$', after: ' CLP', with: 'wheel', overMs: 2000 }],
    ['count a -3.5 -> 0', { do: 'count', on: 'a', from: -3.5, to: 0 }],
    ['write a "Pagado, ok" [on: title, with: type]', { do: 'write', on: 'a', text: 'Pagado, ok', part: 'title', with: 'type' }],
    ['write a ""', { do: 'write', on: 'a', text: '' }],
    ['camera a [zoom: 1.6, cut]', { do: 'camera', to: 'a', zoom: 1.6, cut: true }],
    ['camera all', { do: 'camera' }],
    ['camera follow p [zoom: 2]', { do: 'camera', follow: 'p', zoom: 2 }],
    ['insert d 1013, "Polera, azul", none, "none", true', { do: 'insert', data: 'd', row: [1013, 'Polera, azul', null, 'none', true] }],
    ['update "mis datos" 1012 [estado: pagado, "el total": 3, over: 1s, delay: 200ms]', { do: 'update', data: 'mis datos', key: 1012, cells: { estado: 'pagado', 'el total': 3 }, overMs: 1000, delayMs: 200 }],
    ['delete d "7"', { do: 'delete', data: 'd', key: '7' }],
    ['select d [estado: pagado, vivo: false]', { do: 'select', data: 'd', where: { estado: 'pagado', vivo: false } }],
    ['data p "POST /cobros" [id: 1042, token: none]', { do: 'data', packet: 'p', title: 'POST /cobros', fields: { id: 1042, token: null } }],
    ['set a [cpu: 80, over: 3s]', { do: 'set', on: 'a', look: {}, metrics: { cpu: 80 }, overMs: 3000 }],
    ['set a [fill: red, cpu: 80]', { do: 'set', on: 'a', look: { fill: 'red' }, metrics: { cpu: 80 } }],
  ])('%s', (line, action) => {
    expect(actionOf(line)).toEqual(action);
  });

  test('what has the name of an option comes back too', () => {
    fromJson({
      type: 'flow', format: 3, nodes: [{ id: 'all' }, { id: 'follow' }], edges: [],
      animate: { steps: [{ actions: [
        { do: 'update', data: 'd', key: 'x', cells: { over: 'a', delay: 1, ease: null, __x: true } },
        { do: 'data', packet: 'p', fields: { over: '3s', a: 'b, c' } },
        { do: 'camera', to: 'all' },
        { do: 'camera', to: 'follow' },
        { do: 'select', data: 'd', where: { constructor: 1, toString: 'none' } },
      ] }] },
    });
  });

  test.each(['count a 0 1000', 'count a uno -> 2', 'write a', 'camera', 'insert d', 'update d [a: 1]', 'delete d'])('%s is one error in its line', (line) => {
    expect(linesOf(inStep(line))).toEqual([5]);
  });

  test.each(['update d 1', 'select d', 'camera a [zoom: 9]', 'write a "x" [with: humo]'])('the check finds the place of %s', (line) => {
    const { data, locate } = parseOak(inStep(line));
    const problems = catchIssues(data);
    expect(problems).toHaveLength(1);
    expect(locate(problems[0] ?? [])?.line).toBe(5);
  });

  test('with format 2 they are not actions', () => {
    for (const line of ['count a 0 -> 1', 'camera all', 'insert d 1']) expect(linesOf(`flow format 2\na "A"\nanimate scene\n  step\n    ${line}\n`)).toEqual([5]);
  });
});

describe('blocks after the drawing', () => {
  const BODY = `${HEAD}packet p "P"\na "A"\nb "B"\na -> b [latency: 20ms, body: x]\nbody x text "x"\n`;

  test('on tap, scenario, trace and heat', () => {
    const data = backAndForth(
      `${BODY}on tap a [hint: hand]\n  send p a -> b\n    camera b\nscenario caida "Base caída" [expect: 503]\n  data tarjeta: buena, stock: 3\n  step : "Compra"\n    send p a -> b\nscenario vacio\ntrace "GET /inicio" [limit: 250ms]\n  a -> b\n    b -> a\n  a -> b\nheat latency [data: d, on: servicio, time: hora, max: 900]\n`,
    );
    expect(data).toMatchObject({
      edges: [{ from: 'a', to: 'b', latencyMs: 20, body: 'x' }],
      taps: [{ on: 'a', hint: 'hand', actions: [{ do: 'send', then: [{ do: 'camera', to: 'b' }] }] }],
      scenarios: [
        { id: 'caida', title: 'Base caída', expect: 503, data: { tarjeta: 'buena', stock: 3 }, steps: [{ label: 'Compra', actions: [{ do: 'send', packet: 'p', path: ['a', 'b'] }] }] },
        { id: 'vacio', steps: [] },
      ],
      traces: [{ title: 'GET /inicio', limitMs: 250, calls: [{ from: 'a', to: 'b', calls: [{ from: 'b', to: 'a' }] }, { from: 'a', to: 'b' }] }],
      heat: { metric: 'latency', data: 'd', on: 'servicio', time: 'hora', max: 900 },
    });
  });

  test('a box can have the name of a new word, and a connection starts in it', () => {
    const data: JsonObject = { type: 'architecture', format: 3, nodes: ['dataset', 'body', 'scenario', 'on', 'trace', 'heat', 'endpoint', 'data'].map((id) => ({ id, title: id })), edges: [{ from: 'heat', to: 'trace' }, { from: 'on', to: 'endpoint' }], zones: [{ id: 'z', title: 'Z', nodes: [{ id: 'row', title: 'R' }] }] };
    fromJson(data);
    for (const head of ['architecture', 'architecture format 2']) expect(parseOak(`${head}\ndataset "D"\nheat "H"\non "O"\n`)).toMatchObject({ errors: [], data: { nodes: [{ id: 'dataset' }, { id: 'heat' }, { id: 'on' }] } });
  });

  test('what a line cannot say goes in a set, and comes back', () => {
    fromJson({
      type: 'flow', format: 3, nodes: [{ id: 'a' }], edges: [],
      scenarios: [{ id: 'Con Mayúsculas', steps: 3 }], taps: [{ on: 'a' }], traces: [], heat: { data: 1 }, datasets: { d: { columns: [], rows: [] } }, bodies: { b: { format: 'pdf', text: 'x' } },
    });
  });

  test('a tap and a scenario without what they need are errors', () => {
    expect(linesOf(`${BODY}on tap\n`)).toEqual([7]);
    expect(linesOf(`${BODY}on tap a\n`)).toEqual([7]);
    expect(linesOf(`${BODY}scenario c "C"\n  nada x\n`)).toEqual([8]);
    expect(linesOf(`${BODY}trace "t"\n  a b\n`)).toEqual([8]);
  });
});

describe('boxes with data', () => {
  test('endpoints, a live table and a meter', () => {
    const data = backAndForth(
      `${HEAD}api "API" [table: d, show: [id, "el total"], rows: 6, meter: cpu, meterAs: bar, value: 40, warn: 70, crit: 85, max: 100, unit: "%"]\n  endpoint crear POST /pedidos/{id}?a=1&b=2 [status: 201, body: pedido, note: "Una nota"]\n  endpoint raro GET "/a [b] # c"\nz "Z"\nz -> api.crear : pide\n`,
    );
    expect(data).toMatchObject({
      nodes: [{
        table: 'd', show: ['id', 'el total'], rows: 6, meter: 'cpu', meterAs: 'bar', value: 40, warn: 70, crit: 85, max: 100, unit: '%',
        endpoints: [{ id: 'crear', method: 'POST', path: '/pedidos/{id}?a=1&b=2', status: 201, body: 'pedido', note: 'Una nota' }, { id: 'raro', method: 'GET', path: '/a [b] # c' }],
      }, { id: 'z' }],
      edges: [{ from: 'z', to: 'api.crear', label: 'pide' }],
    });
  });

  test('an endpoint in a zone, and a wrong one', () => {
    backAndForth(`${HEAD}zone z "Z"\n  api "API"\n    endpoint crear POST /a\n`);
    expect(linesOf(`${HEAD}endpoint crear POST /a\n`)).toEqual([2]);
    expect(linesOf(`${HEAD}api "API"\n  endpoint crear /a\n`)).toEqual([3]);
    expect(linesOf(`${HEAD}api "API"\n  endpoint crear POST\n`)).toEqual([3]);
    fromJson({ type: 'architecture', format: 3, nodes: [{ id: 'a', title: 'A', endpoints: [{ id: 'X Y', method: 'NADA', path: '' }] }], edges: [] });
    fromJson({ type: 'architecture', format: 3, nodes: [{ id: 'a', title: 'A', endpoints: [{ id: 'x', method: 'WS', path: ' /con  espacios ' }, { id: 'y', method: 'GRPC', path: 'a\nb' }] }], edges: [] });
  });

  test('a chart and a table next to a drawing', () => {
    expect(backAndForth(`${HEAD}a "A"\nshape v chart "Ventas" [chart: stacked, data: d, by: x, sum: total, split: estado, sort: value, top: 5, width: 420, height: 260, opacity: 0.5] @ 400,-10\nshape n chart [chart: heatmap, data: "mis datos", x: hora, y: s, color: c, max: 9] @ 0,0\nshape t rect "T" [table: d, show: [id], rows: 3] @ 1,2\n`).shapes).toEqual([
      { id: 'v', kind: 'chart', text: 'Ventas', chart: 'stacked', data: { from: 'd', by: 'x', sum: 'total', split: 'estado', sort: 'value', top: 5 }, width: 420, height: 260, opacity: 0.5, x: 400, y: -10 },
      { id: 'n', kind: 'chart', chart: 'heatmap', data: { from: 'mis datos', x: 'hora', y: 's', color: 'c', max: 9 }, x: 0, y: 0 },
      { id: 't', kind: 'rect', text: 'T', table: 'd', show: ['id'], tableRows: 3, x: 1, y: 2 },
    ]);
    fromJson({ type: 'flow', format: 3, nodes: [{ id: 'a' }], edges: [], shapes: [{ id: 'v', kind: 'chart', chart: 'bar', data: { from: 'd', by: 'x', count: true }, color: 'red', x: 1, y: 2 }] });
    expect(errorsOf('flow format 2\na "A"\nshape v chart "V" @ 1,2\n')).toEqual([[3, expect.stringContaining('format 3')]]);
  });

  test('the data of a chart, or its points', () => {
    expect(backAndForth('chart combo format 3\ndata d [by: x, count, sort: name]\n')).toEqual({ type: 'chart', format: 3, kind: 'combo', data: { from: 'd', by: 'x', count: true, sort: 'name' } });
    expect(backAndForth('chart scatter format 3\npoints 9, 45990, "muy pagado" [size: 3, label: L]\npoints -1.5, 0\n')).toMatchObject({ points: [{ x: 9, y: 45990, group: 'muy pagado', size: 3, label: 'L' }, { x: -1.5, y: 0 }] });
    expect(linesOf('chart bar format 3\ndata d [by: x]\ndata e [by: x]\n')).toEqual([3]);
    expect(linesOf('chart scatter format 3\npoints 9\npoints a, 2\n')).toEqual([2, 3]);
    expect(errorsOf('chart radar\ncategories a, b\nseries s 1, 2\n')).toEqual([[1, expect.stringContaining('format 3')]]);
    fromJson({ type: 'chart', format: 3, kind: 'scatter', points: [{ x: 'a', y: 1 }], data: { by: 1 } });
  });

  test('the body of a message', () => {
    expect(backAndForth('sequence format 3\nactor a "A"\nservice b "B"\nloop "x"\n  a -> b : hola [body: x]\nbody x text "y"\n')).toMatchObject({ steps: [{ steps: [{ body: 'x' }] }] });
  });
});

describe('a file of before', () => {
  test('its JSON with the new keys is read as always', () => {
    const old: JsonObject = { type: 'architecture', nodes: [{ id: 'a', title: 'A', value: 'x', unit: 3 }], edges: [{ from: 'a', to: 'a', body: 7 }] };
    const { spec, notices } = readDiagram(old);
    expect(spec).not.toHaveProperty('nodes.0.value');
    expect(notices.map(({ path }) => path.join('.'))).toEqual(['edges.0.body']);
  });

  test('a definition of the file reaches its pages', () => {
    const file = read(`pages "P" [format: 3]\ndataset d\n  columns id number, n text\n  row 1, uno\npage a "A"\n  architecture\n  t "T" [table: d]\n  animate scene\n    step\n      update d 1 [n: 7]\n`);
    expect(read(toOak(file))).toEqual(file);
    const { doc, notices } = readPages(file);
    expect(notices).toEqual([]);
    expect(doc).toMatchObject({ pages: [{ diagram: { datasets: { d: { rows: [[1, 'uno']] } }, animate: { steps: [{ actions: [{ cells: { n: '7' } }] }] } } }] });
  });
});
