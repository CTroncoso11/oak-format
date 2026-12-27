import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import { css } from 'virtual:oak-theme';
import { describe, expect, test } from 'vitest';
import { ENGINE } from '../build/engine.ts';
import { OakError, parse, render, stringify, validate } from '../src/index.ts';
import type { RenderOptions } from '../src/types.ts';
import { FLOW } from './texts.ts';

const { DOMParser } = new JSDOM().window;

/** The marks around the rules that only some drawings carry. */
const marksIn = (text: string): string[] => [...text.matchAll(/\/\*\s*([\w-]+:(?:start|end))\b/g)].map(([, mark = '']) => mark);

const STYLED = `flow right format 2
color brand "#c33c00"
style node [shadow: soft]
style .critical [fill: "#fff1e8", stroke: brand, weight: 2.4]
style .money [color: brand, weight: 4]
a "A" [class: critical]
b "B" [class: critical, stroke: teal]
c "C"
a -> b [class: money]
shape s rect "S" [class: money, width: 60, height: 30] @ 0,200
`;

const PAGES = `pages "Shop" [format: 2]
color brand "#c33c00"
style .critical [stroke: brand]
page one "One"
  flow
  a "A" [class: critical]
page two "Two"
  flow
  style .critical [stroke: "#123456"]
  b "B" [class: critical]
  c "C" [class: critcal]
`;

const drawn = async (text: string, options: RenderOptions = {}) => {
  const { svg, warnings } = await render(text, { lang: 'en', ...options });
  const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
  const lookOf = (id: string): string => root.querySelector(`.oak-node[data-id="${id}"]`)?.outerHTML ?? '';
  return { warnings, root, lookOf };
};

const errorsOf = (text: string): Promise<string[]> => validate(text, { lang: 'en' }).then((found) => found.map(({ line, column, message }) => `${line}:${column} ${message}`));

describe('format 2', () => {
  test('draws the styles and the named colours of boxes, connections and free shapes', async () => {
    const { root, warnings, lookOf } = await drawn(STYLED);
    expect(warnings).toEqual([]);
    expect(lookOf('a')).toContain('#fff1e8');
    expect(lookOf('a')).toContain('#c33c00');
    expect(lookOf('b')).toContain('#0b4f59');
    expect(lookOf('b')).not.toContain('#c33c00');
    expect(lookOf('c')).not.toContain('#fff1e8');
    expect(root.querySelectorAll('.oak-node .oak-shadow-soft')).toHaveLength(3);
    expect(root.querySelector('.oak-edge')?.outerHTML).toContain('#c33c00');
    expect(root.querySelector('.oak-shape')?.outerHTML).toContain('#c33c00');
    expect(await errorsOf(STYLED)).toEqual([]);
  });

  test('only a drawing that uses the rules of the styles carries them', async () => {
    const assets = join(ENGINE, 'assets');
    const ofTheEngine = ['theme.css', ...readdirSync(join(assets, 'types')).filter((file) => file.endsWith('.css')).sort().map((file) => join('types', file))];
    const marks = ofTheEngine.flatMap((file) => marksIn(readFileSync(join(assets, file), 'utf8')));
    expect(marks).not.toEqual([]);
    expect(marksIn(css)).toEqual(marks);
    for (const animated of [false, true]) expect(marksIn((await render(FLOW, { animated })).svg)).toEqual([]);
    expect((await render(STYLED)).svg).toContain('.oak-bw');
  });

  test('draws the example of the engine as it is', async () => {
    const text = readFileSync(join(ENGINE, 'examples/styles.oak'), 'utf8');
    const { warnings, lookOf } = await drawn(text);
    expect(warnings).toEqual([]);
    expect(lookOf('checkout')).toContain('#c33c00');
    expect(await errorsOf(text)).toEqual([]);
  });

  test('a palette name is a colour of a box', async () => {
    const { lookOf } = await drawn('flow format 2\na "A" [fill: teal]\n');
    expect(lookOf('a')).toContain('#0b4f59');
  });

  test('a name that does not exist draws and leaves a warning; validate gives its line', async () => {
    const text = 'flow format 2\nstyle .big [fill: teal]\na "A" [class: bgi]\nb "B" [stroke: brnd]\n';
    const { warnings, lookOf } = await drawn(text);
    expect(lookOf('a')).not.toBe('');
    expect(warnings).toEqual([expect.stringMatching(/^Line 3, column 15: style "\.bgi" does not exist/), expect.stringMatching(/^Line 4, column 16: color "brnd" does not exist/)]);
    expect((await render(text, { lang: 'es' })).warnings[0]).toMatch(/^Línea 3, columna 15: no existe el estilo "\.bgi"/);
    expect(await errorsOf(text)).toEqual([expect.stringMatching(/^3:15 style "\.bgi" does not exist/), expect.stringMatching(/^4:16 color "brnd" does not exist/)]);
  });

  test('a wrong name does not hide the other problems of the text', async () => {
    const found = await errorsOf('flow format 2\na "A" [class: gone]\na -> nowhere\n');
    expect(found).toEqual([expect.stringMatching(/^2:15 style/), expect.stringMatching(/^3:6 .*"nowhere"/)]);
  });

  test('pages share the styles of the file, and each one gives only its own warnings', async () => {
    const one = await drawn(PAGES);
    expect(one.lookOf('a')).toContain('#c33c00');
    expect(one.warnings).toEqual([]);
    const two = await drawn(PAGES, { page: 'two' });
    expect(two.lookOf('b')).toContain('#123456');
    expect(two.warnings).toEqual([expect.stringMatching(/^Line 11, column 17: /)]);
    expect(await errorsOf(PAGES)).toEqual([expect.stringMatching(/^11:17 style "\.critcal"/)]);
  });

  test('an object draws the same as its text', async () => {
    const { data } = parse(STYLED);
    expect(data).toMatchObject({ format: 2, colors: { brand: '#c33c00' }, nodes: [{ id: 'a', class: 'critical' }, {}, {}] });
    expect((await render(stringify(data))).svg).toBe((await render(STYLED)).svg);
  });

  test('an object with a definition that is wrong is refused with its place', async () => {
    const text = stringify({ type: 'flow', format: 2, colors: { Brand: '#c33c00' }, nodes: [{ id: 'a' }], edges: [] });
    expect(await errorsOf(text)).toEqual([expect.stringMatching(/^\d+:\d+ name "Brand"/)]);
    await expect(render(text)).rejects.toBeInstanceOf(OakError);
  });

  test('a wrong value of a style is said once, on its line', async () => {
    expect(await errorsOf('flow format 2\nstyle .a [weight: 90]\nb "B" [class: a]\n')).toEqual([expect.stringMatching(/^2:19 weight/)]);
  });

  test.each([
    ['a text', 'flow format 9\nscene x\n'],
    ['pages', 'pages "P" [format: 9]\n???\n'],
    ['an object', stringify({ type: 'flow', format: 9, nodes: [{ id: 'a' }], edges: [] })],
  ])('a newer format gives one clear error: %s', async (_name, text) => {
    expect(await errorsOf(text)).toEqual([expect.stringMatching(/^1:\d+ This file uses format 9 and this program understands up to 3\.$/)]);
    await expect(render(text, { lang: 'en' })).rejects.toThrow('This file uses format 9');
  });

  test('a style without its format draws without it and says what to write', async () => {
    const { warnings } = await drawn('flow\na "A" [class: big]\n');
    expect(warnings).toEqual([expect.stringMatching(/^Line 2, column 15: this needs format 2/)]);
  });
});
