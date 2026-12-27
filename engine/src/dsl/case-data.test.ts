import { describe, expect, test } from 'vitest';
import { isObject, type JsonObject } from '../model/model.js';
import { objects } from '../model/parts/common.js';
import { parseOak, toOak } from './index.js';

/* The data of a scenario with their places, and the action that changes them. */

const HEAD = 'flow format 3\n\na "A"\nb "B"\n\na -> b\n\nscenario s\n';
const scenarioOf = (data: unknown): JsonObject => (isObject(data) ? objects(data.scenarios)[0] : undefined) ?? {};

function same(lines: string): JsonObject {
  const text = `${HEAD}${lines}`;
  const { data, errors } = parseOak(text);
  expect(errors).toEqual([]);
  expect(toOak(data)).toBe(text);
  return scenarioOf(data);
}
const problemsOf = (lines: string): [number, string][] => parseOak(`${HEAD}${lines}`).errors.map(({ line, message }) => [line, message]);

describe('where a datum is seen', () => {
  test('each line gives its place to all its names, and the ones without it are not in `seen`', () => {
    expect(same('  data stock: 3, reservas: 1 [on: b]\n  data total: 46 [travels: true]\n  data moneda: CLP\n')).toMatchObject({
      data: { stock: 3, reservas: 1, total: 46, moneda: 'CLP' },
      seen: { stock: { on: 'b' }, reservas: { on: 'b' }, total: { travels: true } },
    });
  });

  test('the order of the data stays when their places alternate', () => {
    expect(Object.keys(same('  data x: 1 [on: b]\n  data y: 2\n  data z: 3 [on: b]\n').data ?? {})).toEqual(['x', 'y', 'z']);
  });

  test('a file of before stays as it was', () => {
    expect(same('  data stock: 3, base: normal, on: a, travels: true\n')).not.toHaveProperty('seen');
  });

  test('names that are difficult', () => {
    const scenario = same('  data __proto__: 1, constructor: 2, "a b": none, "x]": "[y" [on: a]\n');
    expect(Object.keys(scenario.seen ?? {})).toEqual(['__proto__', 'constructor', 'a b', 'x]']);
  });

  test('`[travels]` is the same as `[travels: true]`', () => {
    expect(scenarioOf(parseOak(`${HEAD}  data total: 1 [travels]\n`).data).seen).toEqual({ total: { travels: true } });
  });

  test('a place that is badly written says it on its line', () => {
    expect(problemsOf('  data x: 1 [on: b, travels: true]\n')).toEqual([[9, 'un dato se ve en un solo lugar: on o travels, no los dos']]);
    expect(problemsOf('  data x: 1 [travels: false]\n')).toEqual([[9, 'on: el id de una caja, o travels: true']]);
    expect(problemsOf('  data x: 1 [onn: b]\n')).toEqual([[9, 'Campo desconocido «onn» en los datos. ¿Quisiste decir «on»?']]);
    expect(problemsOf('  data [on: b]\n')).toHaveLength(1);
    expect(problemsOf('  data x: 1 [on: b]\n  data x: 2 [on: a]\n')).toEqual([[10, '«x» ya tiene un valor.']]);
  });

  test('a place without its datum is kept, although no line can hold it', () => {
    const data: JsonObject = { type: 'flow', format: 3, nodes: [{ id: 'a', label: 'A' }], edges: [], scenarios: [{ id: 's', data: { x: 1 }, seen: { y: { on: 'a' } }, steps: [] }] };
    expect(parseOak(toOak(data)).data).toMatchObject({ scenarios: data.scenarios ?? null });
  });
});

describe('value', () => {
  test('takes one cell, its options and what waits for it', () => {
    const scenario = same('  data stock: 3 [on: b]\n  step\n    value stock 2 [over: 1s, delay: 200ms]\n      value "mi dato" "a, b"\n        value stock none\n');
    expect(scenario.steps).toEqual([{ actions: [{ do: 'value', data: 'stock', to: 2, overMs: 1000, delayMs: 200, then: [{ do: 'value', data: 'mi dato', to: 'a, b', then: [{ do: 'value', data: 'stock', to: null }] }] }] }]);
  });

  test.each(['value', 'value stock', 'value stock 1, 2'])('`%s` is an error on its line', (line) => {
    expect(problemsOf(`  step\n    ${line}\n`).map(([at]) => at)).toEqual([10]);
  });

  test('needs format 3', () => {
    expect(parseOak('flow format 2\na "A"\nanimate\n  step\n    value x 1\n').errors).toHaveLength(1);
  });
});
