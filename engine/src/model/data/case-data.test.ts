import { describe, expect, it } from 'vitest';
import { parseOak } from '../../dsl/index.js';
import { readDiagram } from '../../read-diagram.js';
import { followGroups, retargetRefs } from '../follow.js';
import { neededFormat } from '../look/format.js';
import { isObject, type JsonObject } from '../model.js';
import { objects } from '../parts/common.js';
import { actionProblems } from '../scene/rules.js';
import { caseDataIn, dataIn } from './case-data.js';
import { scenarioProblems } from './scenario-rules.js';

const BASE = `architecture format 3
packet p "P"
api "API"
  endpoint crear POST /pedidos
base "Base"
api -> base
`;
function read(more: string): JsonObject {
  const { data, errors } = parseOak(BASE + more);
  expect(errors).toEqual([]);
  if (!isObject(data)) throw new Error('not an object');
  return data;
}
const noticesOf = (more: string): string[] => readDiagram(read(more)).notices.map(({ path, message }) => `${path.join('.')}: ${message}`);
const seenOf = (doc: JsonObject): unknown => objects(doc.scenarios)[0]?.seen;
const CASE = 'scenario s "S"\n  data stock: 3, reservas: 1 [on: base]\n  data total: 46 [travels: true]\n  data nota: x [on: api.crear]\n  data token: abc\n';

describe('the rules', () => {
  const problemsOf = (seen: unknown): string[] => scenarioProblems({ id: 's', data: { x: 1 }, seen, steps: [] }).map(({ path }) => path.join('.'));

  it('take one place for each datum', () => {
    expect(problemsOf({ x: { on: 'a' } })).toEqual([]);
    expect(problemsOf({ x: { travels: true } })).toEqual([]);
    expect(problemsOf({ x: { on: 'a', travels: true } })).toEqual(['seen.x.travels']);
    expect(problemsOf({ x: {} })).toEqual(['seen.x']);
    expect(problemsOf({ x: { travels: false } })).toEqual(['seen.x.travels']);
    expect(problemsOf({ x: { on: 3 } })).toEqual(['seen.x.on']);
    expect(problemsOf({ x: { on: 'a', color: 'red' } })).toEqual(['seen.x.color']);
    expect(problemsOf({ x: 'a' })).toEqual(['seen.x']);
    expect(problemsOf({})).toEqual(['seen']);
    expect(problemsOf([1])).toEqual(['seen']);
  });

  it('take an action with a datum and one cell', () => {
    expect(actionProblems({ do: 'value', data: 'x', to: null, overMs: 0 })).toEqual([]);
    expect(actionProblems({ do: 'value', data: 'x', to: { a: 1 } }).map(({ path }) => path)).toEqual([['to']]);
    expect(actionProblems({ do: 'value', to: 1 }).map(({ path }) => path)).toEqual([['data']]);
  });

  it('need format 3', () => {
    expect(neededFormat({ type: 'flow', nodes: [], animate: { steps: [{ actions: [{ do: 'value', data: 'x', to: 1 }] }] } })).toBe(3);
  });
});

describe('the names', () => {
  it('say nothing when they are right', () => {
    expect(noticesOf(`${CASE}  step\n    value stock 2\n      value token zz\non tap api\n  value total 1\n`)).toEqual([]);
  });

  it('say once the piece that a line cannot find, with the nearest one', () => {
    expect(noticesOf('scenario s\n  data x: 1, y: 2 [on: bse]\n')).toEqual(['scenarios.0.seen.x.on: no existe el elemento "bse". ¿Quisiste decir «base»?']);
  });

  it('say the data that the scenario has, and only its own ones', () => {
    expect(noticesOf(`${CASE}  step\n    value stok 2\nscenario t\n  data otro: 1\n  step\n    value stock 1\n`)).toEqual([
      'scenarios.0.steps.0.actions.0.data: el escenario no tiene el dato "stok". ¿Quisiste decir «stock»? Tiene: stock, reservas, total, nota, token.',
      'scenarios.1.steps.0.actions.0.data: el escenario no tiene el dato "stock". Tiene: otro.',
    ]);
  });

  it('say that nothing has data out of a scenario', () => {
    expect(noticesOf('animate scene\n  step\n    value stock 2\n')).toEqual(['animate.steps.0.actions.0.data: el escenario no tiene el dato "stock". No tiene datos.']);
  });

  it('say a place whose datum is not there', () => {
    const doc = read('scenario s\n  data x: 1\n');
    const [scenario = {}] = objects(doc.scenarios);
    const { notices } = readDiagram({ ...doc, scenarios: [{ ...scenario, seen: { y: { on: 'base' } } }] });
    expect(notices.map(({ path }) => path.join('.'))).toEqual(['scenarios.0.seen.y']);
  });
});

describe('an edit', () => {
  it('that renames a box takes its data with it, also those of its rows', () => {
    const doc = read(CASE);
    const nodes = objects(doc.nodes).map((node) => (node.id === 'base' ? { ...node, id: 'bodega' } : node));
    expect(seenOf(retargetRefs({ ...doc, nodes }, 'base', 'bodega'))).toMatchObject({ stock: { on: 'bodega' }, reservas: { on: 'bodega' }, nota: { on: 'api.crear' } });
    const other = objects(doc.nodes).map((node) => (node.id === 'api' ? { ...node, id: 'web' } : node));
    expect(seenOf(retargetRefs({ ...doc, nodes: other }, 'api', 'web'))).toMatchObject({ stock: { on: 'base' }, nota: { on: 'web.crear' } });
  });

  it('that deletes a box leaves its data without a place, and the same object when it touches nothing', () => {
    const doc = read(CASE);
    const without = (gone: string): JsonObject => followGroups(doc, { steps: (steps) => steps, tap: (tap) => tap, trace: (trace) => trace, piece: (id) => (id === gone ? undefined : id) });
    const [scenario] = objects(without('base').scenarios);
    expect(scenario?.seen).toEqual({ total: { travels: true }, nota: { on: 'api.crear' } });
    expect(scenario?.data).toEqual({ stock: 3, reservas: 1, total: 46, nota: 'x', token: 'abc' });
    expect(without('nobody')).toBe(doc);
    const alone = followGroups(read('scenario s\n  data x: 1 [on: base]\n'), { steps: (steps) => steps, tap: (tap) => tap, trace: (trace) => trace, piece: () => undefined });
    expect(objects(alone.scenarios)[0]).not.toHaveProperty('seen');
  });
});

describe('dataIn', () => {
  it('gives each datum with its place and its changes', () => {
    const doc = read(`${CASE}  step\n    send p api -> base\n      value stock 2\n  step\n    value token zz\n    value stock 1\n`);
    expect(dataIn(doc, 's')).toEqual([
      { name: 'stock', value: 3, place: { on: 'base' }, isPrivate: false, changes: [{ step: 0, path: [0, 0], to: 2 }, { step: 1, path: [1], to: 1 }] },
      { name: 'reservas', value: 1, place: { on: 'base' }, isPrivate: false, changes: [] },
      { name: 'total', value: 46, place: { travels: true }, isPrivate: false, changes: [] },
      { name: 'nota', value: 'x', place: { on: 'api.crear' }, isPrivate: false, changes: [] },
      { name: 'token', value: 'abc', isPrivate: true, changes: [{ step: 1, path: [0], to: 'zz' }] },
    ]);
  });

  it('gives nothing for what is not there or is badly written', () => {
    expect(dataIn({}, 's')).toEqual([]);
    expect(dataIn({ scenarios: [null, { id: 't' }] }, 's')).toEqual([]);
    expect(dataIn({ scenarios: [{ id: 's', data: { x: {} } }] }, 's')).toEqual([]);
    expect(caseDataIn({ data: { x: 1 }, seen: { x: { on: 'a', travels: true }, y: { on: 'a' } } })).toEqual({ data: { x: 1 } });
  });
});
