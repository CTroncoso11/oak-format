import { describe, expect, it } from 'vitest';
import { parseOak } from '../../dsl/index.js';
import { checkDiagram, readDiagram } from '../../read-diagram.js';
import { resolveLook } from '../look/resolve.js';
import { neededFormat } from '../look/format.js';
import { lookIssues } from '../look/names.js';
import { isObject, type JsonObject } from '../model.js';
import { pieceIndex } from '../scene/targets.js';

const BASE = `architecture format 3
dataset pedidos
  columns id number, estado text, total number
  row 1, nuevo, 10
  row 2, pagado, 20
body pedido json "{}"
packet p "P" [body: pedido]
api "API" [meter: cpu]
  endpoint crear POST /pedidos [body: pedido]
base "Base" [table: pedidos, show: [id, total]]
api -> base [latency: 20ms, body: pedido]
base -> api.crear
`;

function read(more: string, base = BASE): JsonObject {
  const { data, errors } = parseOak(base + more);
  expect(errors).toEqual([]);
  if (!isObject(data)) throw new Error('not an object');
  return data;
}
const noticesOf = (more: string, base?: string): string[] => readDiagram(read(more, base)).notices.map(({ path, message }) => `${path.join('.')}: ${message}`);
const steps = (...lines: string[]): string => `animate scene\n  step\n${lines.map((line) => `    ${line}\n`).join('')}`;

describe('names of the data', () => {
  it('says nothing of a right file', () => {
    expect(
      noticesOf(
        `${steps('send p api -> base', 'send p base -> api.crear', 'camera follow p', 'insert pedidos 3, nuevo, 5', 'update pedidos 3 [estado: pagado]', 'delete pedidos 3', 'select pedidos [estado: pagado]', 'set api [cpu: 80]', 'count base 0 -> 9', 'play m on api.crear')}motion m 1s [burst: 9]\non tap api\n  camera base\nscenario s "S"\n  step\n    insert pedidos 3, x, 1\ntrace "t" [limit: 1s]\n  api -> base\nheat total [data: pedidos, on: estado, max: 9]\nshape c chart [chart: bar, data: pedidos, by: estado, sum: total] @ 0,0\n`,
      ),
    ).toEqual([]);
  });

  it.each<[string, string, string]>([
    ['x "X" [table: pedido]\n', 'nodes.2.table', 'no existe la tabla de datos "pedido". ¿Quisiste decir «pedidos»?'],
    ['x "X" [table: pedidos, show: [id, totl]]\n', 'nodes.2.show.1', 'no tiene la columna "totl". ¿Quisiste decir «total»?'],
    ['x "X"\n  endpoint a GET /a [body: pedid]\n', 'nodes.2.endpoints.0.body', '¿Quisiste decir «pedido»?'],
    ['api -> base [body: toString]\n', 'edges.2.body', 'no existe el cuerpo "toString"'],
    ['packet q "Q" [body: nada]\n', 'packets.q.body', 'no existe el cuerpo "nada"'],
    ['base -> api.creer\n', 'edges.2.to', '"api" no tiene el endpoint "creer". ¿Quisiste decir «crear»?'],
    ['heat estado [data: pedidos, on: estado]\n', 'heat.metric', 'no es de números'],
    ['heat total [data: pedidos, on: zona]\n', 'heat.on', 'no tiene la columna "zona"'],
    ['heat total [data: __proto__, on: zona]\n', 'heat.data', 'no existe la tabla de datos "__proto__"'],
    ['trace "t"\n  api -> base\n    base -> nadie\n', 'traces.0.calls.0.calls.0', 'no existe el elemento "nadie"'],
    ['shape c chart [chart: bar, data: pedidos, by: estadp, sum: total] @ 0,0\n', 'shapes.0.data.by', '¿Quisiste decir «estado»?'],
    ['shape c chart [chart: bar, data: pedidos, by: estado, sum: estado] @ 0,0\n', 'shapes.0.data.sum', 'no es de números'],
    ['shape c chart [chart: bar, data: pedidos] @ 0,0\n', 'shapes.0.data.by', 'falta by'],
    ['shape c chart [chart: heatmap, data: pedidos, x: estado, sum: total] @ 0,0\n', 'shapes.0.data.y', 'falta y'],
    ['shape c chart [chart: heatmap, data: pedidos, by: estado, split: id] @ 0,0\n', 'shapes.0.data.sum', 'falta sum'],
    ['shape c chart [chart: heatmap, data: pedidos, x: id, y: total, color: estado] @ 0,0\n', 'shapes.0.data.color', 'no es de números'],
    ['shape c chart [chart: scatter, data: pedidos, x: estado, y: total] @ 0,0\n', 'shapes.0.data.x', 'no es de números'],
    ['on tap nadie\n  camera api\n', 'taps.0.on', 'no existe el elemento "nadie"'],
    ['on tap api\n  camera base [over: 60s]\n    camera base [over: 60s]\n      camera base [over: 60s]\n', 'taps.0', 'una vuelta con acciones dura'],
    ['on tap api\n  play nada on api\n', 'taps.0.actions.0.motion', 'no existe la animación "nada"'],
    ['scenario s "S"\n  step\n    send q api -> base\n', 'scenarios.0.steps.0.actions.0.packet', 'no existe el paquete "q"'],
    [steps('count nadie 0 -> 1'), 'animate.steps.0.actions.0.on', 'no existe el elemento "nadie"'],
    [steps('write api.crear "x"'), 'animate.steps.0.actions.0.on', 'cambia el texto'],
    [steps('camera nadie'), 'animate.steps.0.actions.0.to', 'no existe el elemento'],
    [steps('camera follow p'), 'animate.steps.0.actions.0.follow', 'ningún send'],
    [steps('camera follow q'), 'animate.steps.0.actions.0.follow', 'no existe el paquete'],
    [steps('data q [a: 1]'), 'animate.steps.0.actions.0.packet', 'no existe el paquete'],
    [steps('set api [cpus: 3]'), 'animate.steps.0.actions.0.metrics.cpus', '¿Quisiste decir «cpu»?'],
    [steps('insert pedido 3, a, 1'), 'animate.steps.0.actions.0.data', '¿Quisiste decir «pedidos»?'],
    [steps('insert pedidos 3, a'), 'animate.steps.0.actions.0.row', '2 celdas'],
    [steps('insert pedidos 3, a, b'), 'animate.steps.0.actions.0.row.2', 'es number'],
    [steps('insert pedidos none, a, 1'), 'animate.steps.0.actions.0.row.0', 'no puede quedar vacía'],
    [steps('insert pedidos 2, a, 1'), 'animate.steps.0.actions.0.row.0', 'ya hay una fila con la clave "2"'],
    [steps('update pedidos 9 [total: 1]'), 'animate.steps.0.actions.0.key', 'no tiene una fila "9"'],
    [steps('update pedidos 1 [totl: 1]'), 'animate.steps.0.actions.0.cells.totl', '¿Quisiste decir «total»?'],
    [steps('update pedidos 1 [total: mucho]'), 'animate.steps.0.actions.0.cells.total', 'es number'],
    [steps('update pedidos 1 [id: 2]'), 'animate.steps.0.actions.0.cells.id', 'ya hay una fila'],
    [steps('delete pedidos 1', 'delete pedidos 1'), 'animate.steps.0.actions.1.key', 'no tiene una fila "1"'],
    [steps('select pedidos [zona: 1]'), 'animate.steps.0.actions.0.where.zona', 'no tiene la columna'],
  ])('%s', (more, path, message) => {
    const found = noticesOf(more);
    expect(found).toHaveLength(1);
    expect(found[0]).toContain(`${path}: `);
    expect(found[0]).toContain(message);
  });

  it('a scenario starts with the rows of the file, and a tap finds those of any moment', () => {
    const inserted = steps('insert pedidos 3, a, 1');
    expect(noticesOf(`${inserted}scenario s "S"\n  step\n    delete pedidos 3\n`)).toHaveLength(1);
    expect(noticesOf(`${inserted}on tap api\n  delete pedidos 3\n  insert pedidos 3, a, 1\n`)).toEqual([]);
  });

  it('heat and trace are for boxes with connections', () => {
    const er = 'er format 3\ndataset d\n  columns a, b number\n  row x, 1\ntabla T\n';
    const { data } = parseOak(`${er}heat b [data: d, on: a]\ntrace "t"\n  a -> b\n`);
    const paths = isObject(data) ? lookIssues(data).map(({ path }) => path.join('.')) : [];
    expect(paths).toEqual(expect.arrayContaining(['heat', 'traces.0']));
  });
});

describe('a sequence with format 3', () => {
  const SEQ = 'sequence format 3\npacket p "P"\nactor a "A"\nservice b "B"\nservice c "C"\nloop "x"\n  a -> b : hola\n';
  it('sends between participants with a message, and shows them', () => {
    expect(noticesOf(steps('send p a -> b', 'send p b -> a', 'hide c', 'set b [opacity: 0.5]'), SEQ)).toEqual([]);
    expect(noticesOf(steps('send p a -> c'), SEQ)).toEqual(['animate.steps.0.actions.0.path.1: no hay una conexión entre "a" y "c"']);
    expect(noticesOf(steps('send p a -> b'), SEQ.replace('format 3', 'format 2'))[0]).toContain('send necesita conexiones');
  });
});

describe('the drawing', () => {
  it('leaves out the names that do not exist and gives the cells their type', () => {
    const doc = resolveLook(read(`x "X" [table: nada]\n  endpoint a GET /a [body: nada]\nx -> api.nope [body: nada]\n${steps('insert pedidos "3", 7, "5"')}`));
    expect(doc).toMatchObject({ format: 3, datasets: { pedidos: {} }, bodies: { pedido: {} }, edges: [{ body: 'pedido' }, { to: 'api.crear' }, { from: 'x', to: 'api' }] });
    expect(doc).not.toHaveProperty('nodes.2.table');
    expect(doc).not.toHaveProperty('nodes.2.endpoints.0.body');
    expect(doc).not.toHaveProperty('edges.2.body');
    expect(doc).toMatchObject({ nodes: [{}, {}, { endpoints: [{ id: 'a', path: '/a' }] }], animate: { steps: [{ actions: [{ row: [3, '7', 5] }] }] } });
  });

  it('gives final colours to the scenarios and the taps, and does not change the file', () => {
    const raw = read('color marca "#112233"\non tap api\n  set api [fill: marca]\nscenario s "S"\n  step\n    set api [fill: marca]\n');
    const before = JSON.stringify(raw);
    expect(resolveLook(raw)).toMatchObject({ taps: [{ actions: [{ look: { fill: '#112233' } }] }], scenarios: [{ steps: [{ actions: [{ look: { fill: '#112233' } }] }] }] });
    expect(JSON.stringify(raw)).toBe(before);
  });

  it('without anything of format 3 the document of format 2 has no format', () => {
    expect(resolveLook({ type: 'flow', format: 2, nodes: [], edges: [] })).toEqual({ type: 'flow', nodes: [], edges: [] });
  });
});

describe('the format that a file needs', () => {
  const flow = (more: JsonObject): JsonObject => ({ type: 'flow', nodes: [{ id: 'a' }], edges: [{ from: 'a', to: 'a' }], ...more });
  const arch = (node: JsonObject): JsonObject => ({ type: 'architecture', nodes: [{ id: 'a', title: 'A', ...node }], edges: [] });
  it.each<[JsonObject, string]>([
    [flow({ datasets: {} }), 'datasets'],
    [flow({ taps: [{ on: 'a', actions: [] }] }), 'taps'],
    [flow({ heat: {} }), 'heat'],
    [flow({ edges: [{ from: 'a', to: 'a', latencyMs: 3 }] }), 'edges.0.latencyMs'],
    [flow({ packets: { p: { open: 'always' } } }), 'packets.p.open'],
    [flow({ motions: { m: { durationMs: 100, frames: [{ at: 0, scaleX: 1 }] } } }), 'motions.m.frames.0.scaleX'],
    [flow({ animate: { steps: [{ actions: [{ do: 'show', on: ['a'], then: [{ do: 'camera' }] }] }] } }), 'animate.steps.0.actions.0.then.0.do'],
    [flow({ shapes: [{ id: 's', kind: 'chart' }] }), 'shapes.0.kind'],
    [arch({ meter: 'cpu' }), 'nodes.0.meter'],
    [arch({ endpoints: [] }), 'nodes.0.endpoints'],
    [{ type: 'chart', kind: 'radar', categories: [], series: [] }, 'kind'],
    [{ type: 'sequence', participants: [], steps: [{ block: 'alt', steps: [], else: [{ steps: [{ from: 'a', to: 'b', body: 'x' }] }] }] }, 'steps.0.else.0.steps.0.body'],
  ])('%j', (doc, path) => {
    expect(neededFormat(doc)).toBe(3);
    for (const format of [undefined, 2]) {
      const issues = lookIssues(format === undefined ? doc : { ...doc, format });
      expect(issues[0]).toMatchObject({ path: path.split('.').map((key) => (/^\d+$/.test(key) ? Number(key) : key)), message: expect.stringContaining('format 3') });
    }
  });

  it('a page needs it in the root of its file', () => {
    const file: JsonObject = { type: 'pages', format: 2, pages: [{ id: 'a', name: 'A', diagram: flow({ taps: [{ on: 'a', actions: [{ do: 'show', on: ['a'] }] }] }) }] };
    expect(neededFormat(file)).toBe(3);
    expect(() => checkDiagram(file)).toThrow('format 3');
    expect(() => checkDiagram({ ...file, format: 3 })).not.toThrow();
  });
});

describe('the pieces', () => {
  it('has the endpoints only with format 3, after the boxes', () => {
    const doc: JsonObject = { type: 'architecture', nodes: [{ id: 'a', title: 'A', endpoints: [{ id: 'b' }, { id: 'c' }] }, { id: 'a.b', title: 'Caja' }], edges: [{ from: 'a.c', to: 'a' }] };
    expect(pieceIndex(doc).ids).toEqual(['a', 'a.b']);
    const pieces = pieceIndex({ ...doc, format: 3 });
    expect(pieces.ids).toEqual(['a', 'a.b', 'a.c']);
    expect(pieceIndex(doc, 3).ids).toEqual(pieces.ids);
    expect(pieces.piece('a.b')?.path).toEqual(['nodes', 1]);
    expect(pieces.piece('a.c')?.path).toEqual(['nodes', 0, 'endpoints', 1]);
    expect(pieces.edge('a', 'a.c')).toMatchObject({ reversed: true });
  });
});
