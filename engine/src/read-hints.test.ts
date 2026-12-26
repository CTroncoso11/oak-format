import { describe, expect, it } from 'vitest';
import { parseOak, toOak } from './dsl/index.js';
import { isObject, type JsonObject } from './model/model.js';
import { checkDiagram, readDiagram } from './read-diagram.js';

const read = (text: string): JsonObject => {
  const { data, errors } = parseOak(text);
  expect(errors).toEqual([]);
  if (!isObject(data)) throw new Error('not an object');
  return data;
};

describe('a file from before format 3', () => {
  it.each(['on "tap water"', 'on tap water', 'dataset "sales \\"2024\\""', 'scenario "x \\"y\\""', 'scenario a "B"', 'trace "a \\" [limit"'])('is right with the box %s, and at most says something', (line) => {
    for (const head of ['architecture', 'architecture format 2', 'flow', 'flow format 2']) {
      const data = read(`${head}\n${line}\n`);
      expect(() => checkDiagram(data)).not.toThrow();
      expect(readDiagram(data).notices.length).toBeLessThanOrEqual(1);
    }
  });

  it('is still refused when it uses something new', () => {
    expect(() => checkDiagram(read('architecture\napi "API" [table: x]\n'))).toThrow();
  });
});

it('a table can be called as something that every object has', () => {
  for (const name of ['__proto__', 'constructor', 'toString']) {
    const data = read(`architecture format 3\ndataset ${name}\n  columns id number\n  row 1\nbase "Base" [table: ${name}]\n`);
    expect(() => checkDiagram(data)).not.toThrow();
    expect(parseOak(toOak(data)).data).toEqual(data);
  }
  expect(() => checkDiagram(JSON.parse('{"type":"architecture","format":3,"nodes":[],"edges":[],"datasets":{"__proto__":{"columns":[],"rows":[]}}}'))).toThrow();
  expect(() => checkDiagram({ type: 'architecture', format: 3, nodes: [], edges: [], datasets: [] })).toThrow();
});
