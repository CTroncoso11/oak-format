import { describe, expect, it } from 'vitest';
import { expectBestTime } from '../test-utils/best-time.js';
import { exampleTexts } from '../test-utils/examples.js';
import { HOSTILE_TEXTS, ODD_TEXTS, PROTOTYPE_NAMES } from '../test-utils/hostile.js';
import { tonesOf } from './tones.js';
import type { Tone } from './types.js';

/** The words of a line with their tones. */
const wordsOf = (text: string, no: number): [word: string, tone: Tone][] => {
  const raw = text.split('\n')[no] ?? '';
  return (tonesOf(text)[no] ?? []).map(({ from, to, tone }) => [raw.slice(from, to), tone]);
};
const toneOf = (text: string, no: number, word: string): Tone | undefined => wordsOf(text, no).find(([own]) => own === word)?.[1];
const colorsOf = (text: string, no: number): (string | undefined)[] => (tonesOf(text)[no] ?? []).flatMap(({ color }) => (color === undefined ? [] : [color]));

const BIG = `flow right\n${Array.from({ length: 1000 }, (_, i) => `caja${i} "Caja ${i}" [status: risk, width: 200]\ncaja${i} -> caja${i + 1} : pide [color: teal]\n`).join('')}`;

describe('tonesOf', () => {
  it('tells what each word of a line is', () => {
    const text = 'flow right format 2\napi "API" [icon: server, width: 200, fixed] @ 10,20\napi -> db : guarda el pedido [color: teal] # y sigue';
    expect(wordsOf(text, 0)).toEqual([['flow', 'keyword'], ['right', 'value'], ['format', 'keyword'], ['2', 'number']]);
    expect(wordsOf(text, 1)).toEqual([
      ['api', 'id'],
      ['"API"', 'string'],
      ['[', 'punct'],
      ['icon', 'key'],
      [':', 'punct'],
      ['server', 'value'],
      [',', 'punct'],
      ['width', 'key'],
      [':', 'punct'],
      ['200', 'number'],
      [',', 'punct'],
      ['fixed', 'key'],
      [']', 'punct'],
      ['@', 'punct'],
      ['10', 'number'],
      [',', 'punct'],
      ['20', 'number'],
    ]);
    expect(wordsOf(text, 2)).toEqual([
      ['api', 'id'],
      ['->', 'arrow'],
      ['db', 'id'],
      [':', 'punct'],
      ['guarda el pedido', 'label'],
      ['[', 'punct'],
      ['color', 'key'],
      [':', 'punct'],
      ['teal', 'value'],
      [']', 'punct'],
      ['# y sigue', 'comment'],
    ]);
  });

  it('paints a word of the language only where it is one', () => {
    const text = 'flow right format 2\nstep "Paso"\ncolor -> step\ncolor marca "#c33c00"\nstep -> color\nanimate scene\n  step step : "Uno" hold 2s';
    expect(toneOf(text, 1, 'step')).toBe('id');
    expect(toneOf(text, 2, 'color')).toBe('id');
    expect(toneOf(text, 3, 'color')).toBe('keyword');
    expect(wordsOf(text, 4)).toEqual([['step', 'id'], ['->', 'arrow'], ['color', 'id']]);
    expect(wordsOf(text, 6)).toEqual([['step', 'keyword'], ['step', 'id'], [':', 'punct'], ['"Uno"', 'string'], ['hold', 'keyword'], ['2s', 'number']]);
  });

  it('does not know in a file without format the words that came with it', () => {
    expect(toneOf('flow right\nmotion "Motor"', 1, 'motion')).toBe('id');
    expect(toneOf('flow right\ncolor "Color"', 1, 'color')).toBe('id');
    expect(toneOf('flow right format 2\nmotion latido 600ms', 1, 'motion')).toBe('keyword');
  });

  it('gives the colour that a name or a number says', () => {
    const text = 'flow right format 2\ncolor marca "#c33c00"\na "A" [fill: marca, stroke: teal, color: "#112233", icon: teal]';
    expect(colorsOf(text, 1)).toEqual(['#c33c00']);
    expect(colorsOf(text, 2)).toEqual(['#c33c00', '#0b4f59', '#112233']);
  });

  it('gives each page its own colours', () => {
    const page = (id: string, hex: string): string => `page ${id} "P"\n  flow right\n  color marca "${hex}"\n  x "X" [fill: marca]\n`;
    const text = `pages "P" [format: 2]\n${page('a', '#111111')}${page('b', '#222222')}`;
    expect([colorsOf(text, 4), colorsOf(text, 8)]).toEqual([['#111111'], ['#222222']]);
  });

  it('knows the lines of the data and the text of a body', () => {
    const text = 'architecture right format 3\ndataset pedidos "Pedidos"\n  columns id number, producto text\n  row 1, Zapatillas\nbody pedido json """\n{ "a": 1 } # no\n"""\napi "API"';
    expect(wordsOf(text, 2)).toEqual([['columns', 'keyword'], ['id', 'id'], ['number', 'keyword'], [',', 'punct'], ['producto', 'id'], ['text', 'keyword']]);
    expect(wordsOf(text, 3)).toEqual([['row', 'keyword'], ['1', 'number'], [',', 'punct'], ['Zapatillas', 'value']]);
    expect(wordsOf(text, 5)).toEqual([['{ "a": 1 } # no', 'raw']]);
    expect(toneOf(text, 7, 'api')).toBe('id');
  });

  it('gives one list for each line, in order and without one word over another', () => {
    for (const [name, text] of exampleTexts()) {
      const raws = text.split('\n');
      const tones = tonesOf(text);
      expect(tones.length, name).toBe(raws.length);
      tones.forEach((line, i) => {
        let at = 0;
        for (const { from, to } of line) {
          expect(from >= at && to > from && to <= (raws[i]?.length ?? 0), `${name}:${i + 1}`).toBe(true);
          expect((raws[i] ?? '').slice(at, from).trim(), `${name}:${i + 1}`).toBe('');
          at = to;
        }
        expect((raws[i] ?? '').slice(at).trim(), `${name}:${i + 1}`).toBe('');
      });
    }
  });

  it('never throws while a file is being written', () => {
    for (const [, text] of exampleTexts()) for (let end = 0; end <= text.length; end += 41) expect(() => tonesOf(text.slice(0, end))).not.toThrow();
    for (const text of ['', '\n', '"', '[[[', 'flow\n  "', '"""\nx', 'flow right\r\na "A"\r\n']) expect(tonesOf(text)).toHaveLength(text.split('\n').length);
    for (const word of [...HOSTILE_TEXTS, ...ODD_TEXTS, ...PROTOTYPE_NAMES]) for (const text of [word, `flow right format 3\n${word} "${word}" [${word}: ${word}, fill: ${word}]\n${word} -> ${word}`]) expect(() => tonesOf(text)).not.toThrow();
  });

  it('keeps the list of a line that did not change', () => {
    const before = tonesOf('flow right\na "A"\nb "B"\n');
    const after = tonesOf('flow right\na "A2"\nb "B"\n');
    expect(after[2]).toBe(before[2]);
    expect(after[1]).not.toEqual(before[1]);
  });

  it('paints 2,000 lines in less than 15 ms', () => {
    let n = 0;
    expectBestTime(15, () => {
      const text = `${BIG}x${n++} "X"`;
      const start = performance.now();
      tonesOf(text);
      return performance.now() - start;
    });
  });
});
