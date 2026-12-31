import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import {
  analyze,
  brandSuggestions,
  fixLabel,
  isOakFence,
  isOakText,
  knownNames,
  langFrom,
  opensAlone,
  pagesOf,
  parseOak,
  readBlock,
  searchBrands,
  suggestAt,
  toOak,
  tonesOf,
  type Fix,
  type JsonObject,
  type Suggestions,
} from '../../src/editor.ts';
import { FLOW, PAGES } from '../texts.ts';

beforeEach(() => langFrom(() => 'en'));
afterEach(() => langFrom(() => 'es'));

const withIcon = (icon: string): string => `flow right\na "A" [icon: "${icon}"]\n`;

/** What can go where the `|` is. */
function suggested(marked: string): Suggestions {
  const found = suggestAt(marked.replace('|', ''), marked.indexOf('|'));
  if (!found) throw new Error(`Nothing goes in ${marked}`);
  return found;
}

describe('the language', () => {
  test('reads, writes and colours a text', () => {
    const { data, errors } = parseOak(FLOW);
    expect(errors).toEqual([]);
    expect(parseOak(toOak(data)).data).toEqual(data);
    expect(tonesOf(FLOW)[0]).toEqual([{ from: 0, to: 4, tone: 'keyword' }, { from: 5, to: 10, tone: 'value' }]);
    expect(analyze(FLOW)).toEqual({ problems: [], drawable: data });
  });

  test('gives the part that can be drawn of a text with errors', () => {
    const { problems, drawable } = analyze(`${FLOW}pay -> nowhere\n`);
    expect(problems).toMatchObject([{ line: 6, col: 8, endCol: 15, path: 'edges.1.to' }]);
    expect(toOak(drawable)).toBe(toOak(parseOak(FLOW).data));
  });

  test('speaks the language asked for, also when it changes later', () => {
    const text = `${FLOW}pay -> nowhere\n`;
    expect(analyze(text).problems[0]?.message).toContain('does not exist');
    langFrom(() => 'es');
    expect(analyze(text).problems[0]?.message).toContain('no existe');
  });

  test('knows the names that a field can have', () => {
    const diagram: JsonObject = { type: 'flow', nodes: [{ id: 'a' }, { id: 'b' }], edges: [{ from: 'a', to: 'b' }] };
    expect(knownNames(diagram, ['edges', 0, 'to'])).toEqual(['a', 'b']);
    expect(knownNames(diagram, ['nodes', 0, 'label'])).toBeUndefined();
  });
});

describe('icons', () => {
  test.each(['si:github', 'cloud:gcp-vpc', 'aws4:iot-core', 'db'])('%s is right', (icon) => {
    expect(analyze(withIcon(icon)).problems).toEqual([]);
  });

  test.each(['si:not-a-brand', 'cloud:nothing', 'aws4:', 'toString:x', 'github'])('%s is not', (icon) => {
    expect(analyze(withIcon(icon)).problems).toMatchObject([{ line: 2, path: 'nodes.0.icon' }]);
  });
});

describe('brands', () => {
  test('gives the nearest first, by the name or by the title', () => {
    expect(searchBrands('GitHub')[0]).toEqual({ slug: 'github', title: 'GitHub' });
    expect(searchBrands('git')[0]?.slug).toBe('git');
    expect(searchBrands('node.js').map(({ slug }) => slug)).toContain('nodedotjs');
    expect(searchBrands('no brand has this')).toEqual([]);
    expect(searchBrands('')).toHaveLength(40);
  });

  test.each([['without quotes', 'flow right\na "A" [icon: si:githu|]\n'], ['in quotes', 'flow right\na "A" [icon: "si:githu|"]\n']])('writes the name in quotes, and the line is right: %s', (_name, marked) => {
    const found = suggested(marked);
    const [first] = brandSuggestions(found);
    expect(first).toEqual({ label: 'si:github', insert: '"si:github"', help: 'GitHub', picture: { kind: 'icon', name: 'si:github' } });
    const text = marked.replace('|', '');
    expect(text.slice(0, found.from) + first?.insert + text.slice(found.to)).toBe(withIcon('si:github'));
  });

  test('every logo that it offers is right', () => {
    const wrong = [...'abcdefghijklmnopqrstuvwxyz'].flatMap((letter) => searchBrands(letter)).filter(({ slug }) => analyze(withIcon(`si:${slug}`)).problems.length > 0);
    expect(wrong).toEqual([]);
  });

  test('has none in another place', () => {
    expect(brandSuggestions(suggested('flow right\na "A" [icon: d|]\n'))).toEqual([]);
  });
});

describe('blocks', () => {
  test.each([
    ['file: maps/shop.oak', { file: 'maps/shop.oak' }],
    ['\n  file:  my maps/shop.oak  \r\n page: plan \n', { file: 'my maps/shop.oak', page: 'plan' }],
    ['file: shop.oak\npage: two words', undefined],
    ['file: shop.oak\nflow right', undefined],
    ['file: shop.oak\npage: plan\nflow right', undefined],
    ['file:', undefined],
    [FLOW, undefined],
    ['', undefined],
  ])('%j shows a file or is the text itself', (text, file) => {
    expect(readBlock(text)).toEqual(file ?? { text });
    expect(isOakText(text)).toBe(file === undefined);
  });

  test('a diagram in JSON is not Oak', () => {
    expect(isOakText('\n  {"type": "flow"}')).toBe(false);
  });

  test.each([['oak', true], [' oak title="A"', true], ['oak\t', true], ['', false], ['oaks', false], ['oak-old', false], ['js oak', false], ['Oak', false]])('the fence %j', (info, isOak) => {
    expect(isOakFence(info)).toBe(isOak);
  });

  test('has the pages of a diagram, and none when there is only one', () => {
    expect(pagesOf(parseOak(PAGES).data)).toEqual([{ id: 'first', name: 'First' }, { id: 'second', name: 'Second' }]);
    expect(pagesOf(parseOak(FLOW).data)).toEqual([]);
    expect(pagesOf({ pages: [{ id: 'a' }, { name: 'No id' }, null, 'b'] })).toEqual([{ id: 'a', name: 'a' }]);
    for (const nothing of [undefined, null, 'pages', { pages: 2 }]) expect(pagesOf(nothing)).toEqual([]);
  });
});

describe('when the list opens by itself', () => {
  const opens = (marked: string, whileWriting?: boolean): boolean => opensAlone(marked.replace('|', ''), marked.indexOf('|'), suggested(marked), whileWriting === undefined ? {} : { whileWriting });

  test.each(['flow right\na "A" [|', 'flow right\na "A" [tech: |', 'flow right\na "A"\nb "B"\na -> |'])('where something must follow: %j', (marked) => {
    expect([opens(marked), opens(marked, true)]).toEqual([true, true]);
  });

  test.each(['flow |', 'flow right\n|'])('not where a person may only want another line: %j', (marked) => {
    expect([opens(marked), opens(marked, true)]).toEqual([false, false]);
  });

  test('inside of a word only when asked, until the word is whole', () => {
    expect([opens('flow right\na "A" [te|'), opens('flow right\na "A" [te|', true)]).toEqual([false, true]);
    expect(opens('flow right\na "A" [tech|', true)).toBe(false);
  });
});

describe('the label of a fix', () => {
  const fixes: [Fix, en: string, es: string][] = [
    [{ kind: 'use', word: 'status', edits: [] }, 'Use status', 'Usar status'],
    [{ kind: 'create', what: 'node', name: 'api', edits: [] }, 'Create api', 'Crear api'],
    [{ kind: 'close', text: '\n"""', edits: [] }, 'Close with """', 'Cerrar con """'],
    [{ kind: 'add', text: ' ->', edits: [] }, 'Add ->', 'Agregar ->'],
    [{ kind: 'remove', edits: [] }, 'Remove', 'Quitar'],
  ];

  test.each(fixes)('%j', (fix, en, es) => {
    expect(fixLabel(fix)).toBe(en);
    langFrom(() => 'es');
    expect(fixLabel(fix)).toBe(es);
  });
});
