import { describe, expect, test } from 'vitest';
import { parse, stringify } from '../src/index.ts';
import { engineExamples } from './engine-examples.ts';
import { EFFECTS, FLOW, PAGES, STEPS } from './texts.ts';

describe('parse', () => {
  test('gives the diagram as a plain object', () => {
    expect(parse(FLOW)).toEqual({
      data: {
        type: 'flow',
        direction: 'right',
        title: 'Orders',
        nodes: [{ id: 'take', label: 'Take the order' }, { id: 'pay', label: 'Charge the card' }],
        edges: [{ from: 'take', to: 'pay', label: 'next' }],
      },
      errors: [],
    });
  });

  test('says where each error is, in the language asked for', () => {
    const text = 'flow right\na "Open\n  b "B" [stauts: prop]\n';
    const en = parse(text, { lang: 'en' }).errors;
    const es = parse(text, { lang: 'es' }).errors;
    expect(en.length).toBeGreaterThan(1);
    expect(en[0]).toEqual({ line: 2, column: 3, endColumn: 8, message: expect.stringMatching(/quote/i) });
    expect(es.map(({ line, column }) => [line, column])).toEqual(en.map(({ line, column }) => [line, column]));
    expect(es[0]?.message).not.toBe(en[0]?.message);
  });

  test.each([['en-US', 'en'], ['EN', 'en'], ['es-CL', 'es'], ['fr', 'es']] as const)('a language like %s is %s', (tag, lang) => {
    const asked = { lang: tag };
    // @ts-expect-error a page without types can ask for any language
    expect(parse('floww', asked).errors).toEqual(parse('floww', { lang }).errors);
  });

  test.each([['nothing', ''], ['only spaces', '  \n\t\n'], ['noise', '\u0000[[[{"}}->->::@@'], ['another format', '{"type":"flow"}'], ['a very deep tree', `mindmap\n${Array.from({ length: 3000 }, (_, n) => `${' '.repeat(n)}x`).join('\n')}`]])(
    'never throws: %s',
    (_name, text) => {
      expect(() => parse(text)).not.toThrow();
    },
  );

  test('ignores a byte order mark', () => {
    expect(parse(`\uFEFF${FLOW}`).errors).toEqual([]);
  });
});

describe('stringify', () => {
  test.each([...engineExamples(stringify), ['pages', PAGES] as const])('writes %s so that it reads the same', (_name, text) => {
    const { data, errors } = parse(text);
    expect(errors).toEqual([]);
    expect(parse(stringify(data)).data).toEqual(data);
    expect(stringify(parse(stringify(data)).data)).toBe(stringify(data));
  });

  test.each(EFFECTS)('%s: keeps the shadow, the turn and the movement', (_type, text) => {
    const { data, errors } = parse(text);
    const written = stringify(data);
    expect(errors).toEqual([]);
    for (const fields of ['shadow: hard, rotate: -30.5', 'motion: dot, speed: fast', 'shadow: deep, rotate: 45', 'motion: glow, speed: slow']) expect(written).toContain(fields);
    expect(parse(written)).toEqual({ data, errors: [] });
  });

  test('keeps the steps, in order, with their texts and their times', () => {
    const { data } = parse(STEPS);
    expect(data).toMatchObject({
      animate: {
        preset: 'build',
        steps: [
          { ids: ['take'], label: 'The order arrives', holdMs: 2000 },
          { ids: ['take', 'pay'], edges: [{ from: 'take', to: 'pay' }], label: 'The bank answers' },
        ],
      },
    });
    expect(parse(stringify(data)).data).toEqual(data);
  });

  test('throws for something that is not a diagram', () => {
    expect(() => stringify({ type: 'poem' })).toThrow();
    expect(() => stringify('flow')).toThrow();
  });
});
