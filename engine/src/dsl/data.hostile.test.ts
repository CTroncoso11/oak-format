import { expect, test } from 'vitest';
import { ZodError } from 'zod';
import { checkDiagram } from '../read-diagram.js';
import { expectQuick, randomFrom } from '../test-utils/hostile.js';
import { parseOak, toOak } from './index.js';

const WORDS = [
  'dataset', 'columns', 'row', 'body', 'json', '"""', 'packet', 'motion', '900ms', 'scenario', 'step', 'on', 'tap', 'trace', 'heat', 'endpoint', 'POST', '/a/b', 'data', 'count', 'write', 'camera', 'all', 'follow', 'insert', 'update', 'delete', 'select', 'set', 'send', 'animate', 'scene', 'shape', 'chart', 'points',
  'a', 'b', 'a.b', '__proto__', 'constructor', 'toString', 'none', 'true', '1', '-0', '007', '1e999', '0 -> 9', '->', ':', ',', '@ 1,2', '"x"', '"a, b"', '"\\"', '#', '//', 'number', 'bool',
  '[', ']', '[a: 1]', '[open]', '[burst: 9]', '[expect: 503]', '[chart: bar, data: a, by: b]', '[data: a, on: b]', '[limit: 1s]', '[table: a, rows: 3]', '[latency: 2ms, body: b]', '[hint: ring]', '[over: 1s, zoom: 2, cut]', '[__proto__: 1]',
];
const HEADS = ['architecture', 'flow', 'sequence', 'chart scatter', 'state', 'er'];

test('texts made of random pieces are read, or refused in their place, and are the same after writing them', () => {
  const random = randomFrom(20261226);
  const pick = (list: readonly string[]): string => list[random(list.length)] ?? '';
  let right = 0;
  for (let i = 0; i < 6000; i++) {
    const lines = Array.from({ length: 1 + random(5) }, () => '  '.repeat(random(4)) + Array.from({ length: 1 + random(5) }, () => pick(WORDS)).join(' '));
    const text = `${pick(HEADS)} format 3\n${lines.join('\n')}\n`;
    const { data, errors } = parseOak(text);
    for (const { line, col, endCol, message } of errors) {
      expect(message, text).not.toMatch(/Error interno|internal/i);
      expect(line >= 1 && line <= lines.length + 1 && endCol > col, text).toBe(true);
    }
    if (errors.length > 0) continue;
    right++;
    const written = toOak(data);
    const again = parseOak(written);
    expect(again.errors, `${text}\n${written}`).toEqual([]);
    expect(again.data, `${text}\n${written}`).toEqual(data);
    expect(toOak(again.data)).toBe(written);
    try {
      checkDiagram(data);
    } catch (error) {
      expect(error, text).toBeInstanceOf(ZodError);
    }
  }
  expect(right).toBeGreaterThan(200);
});

const repeat = (count: number, line: (i: number) => string): string => Array.from({ length: count }, (_, i) => line(i)).join('\n');

test.each([
  ['20,000 rows', `dataset d\n  columns a number, b\n${repeat(20_000, (i) => `  row ${i}, x`)}`],
  ['20,000 rows with the same key', `dataset d\n  columns a, b\n${repeat(20_000, () => '  row 1, x')}`],
  ['20,000 changes of a row', `dataset d\n  columns a, b\n  row 1, x\nanimate\n  step\n${repeat(20_000, (i) => `    insert d ${i}, x`)}`],
  ['20,000 calls', `trace "t"\n${repeat(20_000, () => '  a -> b')}`],
  ['20,000 taps', repeat(20_000, () => 'on tap a\n  hide a')],
  ['5,000 taps on as many boxes', repeat(5000, (i) => `b${i} "B"\non tap b${i}\n  insert d ${i}, x`)],
  ['20,000 scenarios', repeat(20_000, () => 'scenario s\n  step\n    hide a')],
  ['20,000 endpoints', repeat(20_000, (i) => `  endpoint e${i} GET /a`)],
  ['a body of a megabyte', `body b text """\n${repeat(100_000, () => 'una línea')}\n"""`],
  ['a million quotes', `body b text ${'"'.repeat(1_000_000)}`],
])('answers %s without a freeze', async (_, lines) => {
  await expectQuick(() => {
    const { data, errors } = parseOak(`architecture format 3\na "A"\n${lines}\n`);
    if (errors.length > 0) return;
    expect(() => checkDiagram(data)).toThrow(ZodError);
  }, 4000);
});
