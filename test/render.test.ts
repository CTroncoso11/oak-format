import { HOSTILE_SVGS } from '@engine/test-utils/hostile-svgs';
import { JSDOM } from 'jsdom';
import { describe, expect, test } from 'vitest';
import { iconShards } from '../build/engine.ts';
import { OakError, render, stringify, validate } from '../src/index.ts';
import { isInert } from '../src/safe.ts';
import { TEXTS } from '../src/texts.ts';
import { engineExamples, movingExamples } from './engine-examples.ts';
import type { OakPlaces } from '../src/types.ts';
import { EFFECTS, FILE_PAGE, FLOW, HOSTILE, PAGES, SCENE, STEPS } from './texts.ts';

const { DOMParser } = new JSDOM().window;

const drawn = async (...[text, options]: Parameters<typeof render>) => {
  const { svg, width, height } = await render(text, options);
  return { svg, width, height, root: new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement };
};

const failureOf = async (work: Promise<unknown>): Promise<OakError> => {
  const error = await work.then(() => undefined, (reason: unknown) => reason);
  if (!(error instanceof OakError)) throw new Error(`Expected an OakError, got ${String(error)}`);
  return error;
};

describe('render', () => {
  test.each(engineExamples(stringify))('draws %s as a standalone SVG that says its size', async (_name, text) => {
    const { svg, width, height } = await render(text);
    const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
    expect(root.localName).toBe('svg');
    expect(root.getAttribute('width')).toBe(String(width));
    expect(root.getAttribute('height')).toBe(String(height));
    expect(root.querySelectorAll('style').length).toBe(1);
  });

  test('its styles cannot reach the page around it', async () => {
    const { svg } = await render(FLOW);
    const css = /<style>[\s\S]*?<\/style>/.exec(svg)?.[0] ?? '';
    const { document } = new JSDOM(`<!doctype html>${css}<h1 class="lead">T</h1><p class="note"><code>c</code></p><ul class="legend"><li>x</li></ul><svg id="other"><text class="t-title">x</text></svg><div id="oak">${svg}</div>`).window;
    const selectors = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).flatMap((rule) => ('selectorText' in rule ? [String(rule.selectorText)] : []));
    const outside = [...document.querySelectorAll('*')].filter((element) => !element.closest('#oak svg'));
    expect(selectors.length).toBeGreaterThan(200);
    expect(selectors.filter((selector) => outside.some((element) => element.matches(selector)))).toEqual([]);
    expect(selectors.some((selector) => document.querySelector('#oak svg text')?.matches(selector))).toBe(true);
  });

  test('applies the theme and the background', async () => {
    const rootOf = async (options: Parameters<typeof render>[1]): Promise<string> => /^<svg[^>]*>/.exec((await render(FLOW, options)).svg)?.[0] ?? '';
    expect(await rootOf({})).not.toContain('oak-theme');
    expect(await rootOf({ theme: 'dark' })).toContain('oak-theme-dark');
    expect((await render(FLOW)).svg).not.toContain('class="oak-bg"');
    expect((await render(FLOW, { background: 'solid' })).svg).toContain('class="oak-bg"');
    expect((await render(FLOW, { theme: 'dark' })).svg).toContain('class="oak-bg"');
  });

  test('moves only when asked, with the preset of the file or with running arrows', async () => {
    const withBlock = `${FLOW}animate build 3s loop\n`;
    expect((await render(withBlock)).svg).not.toContain('oakm-');
    expect((await render(withBlock, { animated: true })).svg).toContain('@keyframes oakm-');
    expect((await render(FLOW, { animated: true })).svg).toMatch(/^<svg[^>]*oak-animated/);
  });

  test.each([
    ['flow', `${FLOW}animate build 3s loop\n`],
    ['braces and quotes in a name', 'mindmap\nroot "A } { \\" ("\n  "B, C ) }"\n  "D"\nanimate walkthrough 3s loop\n'],
  ])('%s: the rules that move a drawing carry its mark', async (_name, text) => {
    const { svg } = await render(text, { animated: true });
    const mark = /data-oak-mark="(\w+)"/.exec(svg)?.[1] ?? '';
    const css = svg.slice(svg.lastIndexOf('<style>'), svg.lastIndexOf('</style>') + '</style>'.length);
    const { document } = new JSDOM(`<!doctype html>${css}`).window;
    const isMedia = (rule: CSSRule): rule is CSSMediaRule => 'media' in rule;
    const inside = (rules: CSSRuleList): CSSRule[] => [...rules].flatMap((rule) => (isMedia(rule) ? inside(rule.cssRules) : [rule]));
    const rules = [...document.styleSheets].flatMap((sheet) => inside(sheet.cssRules));
    expect(rules.length).toBeGreaterThan(5);
    expect(rules.filter(({ cssText }) => !cssText.slice(0, cssText.indexOf(' {')).includes(mark))).toEqual([]);
  });

  const WITH_COLORS = `flow format 3
color brand "#1"
style .soft [fill: "#2", textColor: "#3"]
packet box "Box" [color: "#4"]
zone z "Zone" [stroke: "#5"]
  a "A" [fill: "#6", fillTo: "#7", stroke: "#8", textColor: "#9", shadow: deep, shadowColor: "#1"]
b "B" [class: soft]
c "C" [fill: brand]
a -> b [color: "#2"]
b -> c [color: "#3"]
shape s rect "S" @ 400,40 [color: "#4", fill: true]
animate scene
  step "One"
    set a [fill: "#5", stroke: "#6", over: 400ms]
    send box a -> b
  step "Two"
    set s [color: "#7", over: 400ms]
`.replace(/"#(\d)"/g, (_all, digit: string) => `"#${digit.repeat(6)}"`);

  test.each([['every colour', WITH_COLORS], ...movingExamples()].map(([name = '', text = '']) => [name, text]))('%s: a short colour and one without quotes draw the same', async (_name, text) => {
    const SHORT = ['#c30', '#ABC', '#0f8', '#fff', '#123'];
    const written = (form: (short: string) => string): string => {
      let i = 0;
      return text.replace(/"#[0-9a-f]{6}"/gi, () => form(SHORT[i++ % SHORT.length] ?? ''));
    };
    const long = written((short) => `"${short.replace(/[^#]/g, '$&$&')}"`);
    for (const options of [{}, { animated: true }]) {
      const { svg } = await render(long, options);
      expect((await render(written((short) => `"${short}"`), options)).svg).toBe(svg);
      expect((await render(written((short) => short), options)).svg).toBe(svg);
    }
  });

  test.each(movingExamples())('%s: every rule finds its animations, and the drawing stays in its place', async (_name, text) => {
    const moving = await drawn(text, { animated: true });
    const played = [...moving.svg.matchAll(/animation:([^;}]+)/g)].flatMap(([, list = '']) => list.match(/\boak[\w-]*/g) ?? []);
    const defined = new Set([...moving.svg.matchAll(/@keyframes ([\w-]+)/g)].map(([, name]) => name));
    expect(played.length).toBeGreaterThan(10);
    expect(played.filter((name) => !defined.has(name))).toEqual([]);

    const still = await drawn(text);
    const frameOf = ({ root }: typeof still): string[] => (root.getAttribute('viewBox') ?? '').split(' ');
    expect(frameOf(moving).slice(0, 3)).toEqual(frameOf(still).slice(0, 3));
    expect(still.svg).not.toContain('@keyframes oaks-');
    expect(still.root.querySelector('.oak-packet, .oak-caption')).toBeNull();
  });

  test('plays the actions of the page that is shown', async () => {
    const scene = SCENE.split('\n').slice(1).join('\n  ');
    const pages = `pages "Shop" [format: 2]\npage still "Still"\n  flow right\n  a "A"\npage story "Story"\n  flow right\n  ${scene}`;
    const packetsIn = async (page: string): Promise<number> => (await drawn(pages, { page, animated: true })).root.querySelectorAll('.oak-packet').length;
    expect([await packetsIn('still'), await packetsIn('story')]).toEqual([0, 1]);
  });

  test.each(EFFECTS)('%s: draws the shadow, the turn and the movement', async (_type, text) => {
    expect(await validate(text)).toEqual([]);
    const { svg, root } = await drawn(text);
    expect(root.querySelector('.oak-node .oak-shadow-hard .oak-rot')?.getAttribute('transform')).toMatch(/^rotate\(329\.5 /);
    expect(root.querySelector('.oak-shape .oak-shadow-deep .oak-rot')?.getAttribute('transform')).toMatch(/^rotate\(45 /);
    expect(root.querySelector('.oak-mv')).toBeNull();
    expect(svg).not.toContain('@keyframes oak-mv');

    const moving = await drawn(text, { animated: true });
    expect(moving.root.querySelectorAll('.oak-edge[data-motion="dot"][data-speed="fast"] > .oak-mv')).toHaveLength(1);
    expect(moving.root.querySelectorAll('.oak-shape[data-motion="glow"][data-speed="slow"] > .oak-mv')).toHaveLength(1);
    expect(moving.svg).toContain('@keyframes oak-mv-dot');
  });

  test('a composite state takes the shadow and stays straight', async () => {
    const { root } = await drawn('state right\nstate big "Big" [shadow: deep, rotate: 20]\n  state a "A"\n');
    expect(root.querySelector('.oak-zone > .oak-shadow-deep')).not.toBeNull();
    expect(root.querySelector('.oak-rot')).toBeNull();
  });

  test.each([
    ['shadow in a free arrow', 'flow\na "A"\nshape s arrow [shadow: soft] @ 0,0 -> 9,9\n'],
    ['motion in a free shape that is not an arrow', 'flow\na "A"\nshape s rect [motion: dot] @ 0,0\n'],
    ['shadow in a zone', 'architecture\nzone z "Z" [shadow: deep]\n  a "A"\n'],
    ['too many degrees', 'flow\na "A" [rotate: 400]\n'],
  ])('refuses %s', async (_name, text) => {
    expect(await validate(text)).toHaveLength(1);
  });

  test('writes the texts of the steps below a drawing that moves, and counts their place in its size', async () => {
    const still = await drawn(STEPS);
    const moving = await drawn(STEPS, { animated: true });
    const pulse = await drawn(STEPS.replace('build', 'pulse'), { animated: true });
    const textsOf = ({ root }: typeof still): (string | null)[] => [...root.querySelectorAll('.oak-caption')].map(({ textContent }) => textContent);
    expect(textsOf(moving)).toEqual(['The order arrives', 'The bank answers']);
    expect([textsOf(still), textsOf(pulse)]).toEqual([[], []]);
    expect(moving.width).toBe(still.width);
    expect(moving.height).toBeGreaterThan(still.height);
    expect(moving.root.getAttribute('height')).toBe(String(moving.height));
  });

  test('shows the page asked for, else the first one', async () => {
    const kindOf = async (page?: string): Promise<string | undefined> => /data-oak="(\w+)"/.exec((await render(PAGES, { page })).svg)?.[1];
    expect(await kindOf()).toBe('flow');
    expect(await kindOf('second')).toBe('chart');
    expect(await kindOf('missing')).toBe('flow');
  });

  test('writes its own words in the language asked for, unless the file says one', async () => {
    const gantt = 'gantt\ntoday "2027-01-06"\nsection "S"\n  a "A" [start: 2027-01-04, duration: 2w]\n';
    expect((await render(gantt, { lang: 'es' })).svg).toContain('Hoy');
    expect((await render(gantt, { lang: 'en' })).svg).toContain('Today');
    expect((await render(`${gantt}set lang: es\n`, { lang: 'en' })).svg).toContain('Hoy');
  });

  test('loads the icons of the diagram and nothing it does not know', async () => {
    const { svg } = await render('architecture\ndb "Data" [tech: gcp.cloudsql]\nq "Queue" [icon: si:apachekafka]');
    expect(svg).toMatch(/<symbol id="vi-gcp-cloudsql-\w+"/);
    expect(svg).toMatch(/<symbol id="si-apachekafka-\w+"/);
  });

  test('gives many different drawings at the same time, each its own', async () => {
    const drawn = await Promise.all(Array.from({ length: 12 }, (_, n) => render(`flow right\na "Number ${n}"`)));
    drawn.forEach(({ svg }, n) => expect(svg).toContain(`Number ${n}`));
  });

  test('rejects with every error of the text', async () => {
    const error = await failureOf(render('flow right\na "A" [stauts: prop]\nb "B" [icon: nope]\n', { lang: 'en' }));
    expect(error.name).toBe('OakError');
    expect(error.errors.map(({ line, column }) => [line, column])).toEqual([[2, 8], [3, 14]]);
    expect(error.message).toContain('2:8');
  });
});

describe('validate', () => {
  test.each(engineExamples(stringify))('finds nothing wrong in %s', async (_name, text) => {
    expect(await validate(text)).toEqual([]);
  });

  test('finds a wrong word, a wrong value and a name that points to nothing', async () => {
    expect(await validate('flow right\na "A"\na -> missing\n', { lang: 'en' })).toEqual([{ line: 3, column: 6, endColumn: 13, message: expect.stringContaining('missing') }]);
    expect(await validate('chart bar\ncategories A\nseries S one\n')).not.toEqual([]);
    expect(await validate('')).toHaveLength(1);
  });

  test('gives all the problems at once, in the order of the text and each one on its word', async () => {
    const text = 'architecture right format 3\napi "API" [tehc: react]\ndb "Data" [tech: postgress]\napi -> dbb\nweb -> db [motion: beat]\n';
    const found = await validate(text, { lang: 'en' });
    const words = found.map(({ line, column, endColumn }) => text.split('\n')[line - 1]?.slice(column - 1, (endColumn ?? column) - 1));
    expect(words).toEqual(['tehc', 'postgress', 'dbb', 'web', 'beat']);
  });

  test('says what only the drawing sees when the rest is right', async () => {
    const pages = 'pages\npage a "A" [file: "other.oak"]\npage b "B"\n  flow\n  x "X"\n';
    expect((await validate(pages)).map(({ line }) => line)).toEqual([2]);
  });

  test('looks at every page, each on its own', async () => {
    const found = await validate('pages\npage a "A"\n  flow\n  x "X"\n  x -> gone\npage b "B"\n  flow\n  y "Y"\n  y -> x\n', { lang: 'en' });
    expect(found.map(({ line, column }) => [line, column])).toEqual([[5, 8], [9, 8]]);
  });

  test.each([
    ['flow', 'flow\na "x"\nb "y"\na "z"\n', 4],
    ['er', 'er\nentity a\n  id uuid\nentity a\n  id uuid\n', 4],
    ['sequence', 'sequence\nactor a "A"\nservice a "B"\na -> a : x\n', 3],
    ['class', 'class\nclass a\n  +x\nclass a\n  +y\n', 4],
    ['namespace', 'class\nnamespace a "N"\n  class B\nnamespace a "M"\n  class C\n', 4],
    ['state', 'state\nstate a "A"\nstate a "B"\n', 3],
    ['architecture', 'architecture\nzone z "Z"\n  a "A"\na "B"\n', 4],
    ['pages', 'pages\npage p "P"\n  flow\n  a "A"\npage q "Q"\n  flow\n  a "A"\n  a "B"\n', 8],
  ])('%s: shows the second element with the same id, in the language asked for', async (_name, text, line) => {
    expect(await validate(text, { lang: 'en' })).toEqual([{ line, column: expect.any(Number), endColumn: expect.any(Number), message: 'Duplicate id: "a".' }]);
    expect(await validate(text, { lang: 'es' })).toEqual([{ line, column: expect.any(Number), endColumn: expect.any(Number), message: 'Id repetido: "a".' }]);
  });

  test('a text nested without end is an error, not a crash', async () => {
    const deep = `mindmap\nroot x\n${Array.from({ length: 4000 }, (_, n) => `${' '.repeat(n + 1)}x`).join('\n')}`;
    expect(await validate(deep)).not.toEqual([]);
  });
});

describe('a page in another file', () => {
  test('is refused with its line and column, and never read', async () => {
    const problem = { line: 7, column: expect.any(Number), endColumn: expect.any(Number), message: expect.stringContaining('https://example.com/other.oak') };
    expect(await validate(FILE_PAGE, { lang: 'en' })).toEqual([problem]);
    expect((await failureOf(render(FILE_PAGE, { page: 'other', lang: 'en' }))).errors).toEqual([problem]);
  });

  test('does not stop the other pages', async () => {
    expect((await render(FILE_PAGE)).svg).toContain('One');
  });
});

describe('hostile text', () => {
  const expectHarmless = async (text: string): Promise<void> => {
    for (const animated of [false, true]) {
      const out = await render(text, { animated, lang: 'en' }).catch((error: unknown) => (error instanceof OakError ? error : Promise.reject(error)));
      if (out instanceof OakError) {
        expect(out.message).not.toContain(TEXTS.en.unsafe);
        continue;
      }
      const { svg } = out;
      expect(isInert(svg)).toBe(true);
      const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
      expect(root.localName).toBe('svg');
      expect(root.querySelector('script, foreignObject, image, a, iframe, img, parsererror')).toBeNull();
    }
  };

  test.each(HOSTILE)('%s: runs nothing and loads nothing', (_name, text) => expectHarmless(text));

  test('nor does an icon that comes in the text of a stranger, in a box or in a packet', async () => {
    const withIcon = (svg: string): string => SCENE.replace(/^icon box .*/m, () => `icon box ${JSON.stringify(svg)}`);
    for (const svg of Object.values(HOSTILE_SVGS)) await expectHarmless(withIcon(svg));
  });

  test('the second lock stops what the engine could let through', () => {
    const inside = (content: string): string => `<svg xmlns="http://www.w3.org/2000/svg">${content}</svg>`;
    expect(isInert(inside('<use href="#i-db"/><path style="fill:url(#g)" data-label="url(http://x)"/><text>on = &lt;script&gt;</text><animate attributeName="opacity"/>'))).toBe(true);
    const active = ['<script>1</script>', '<g onclick="1"/>', '<use href="//x/y#z"/>', '<image href="http://x"/>', '<path fill="url(//x)"/>', '<path style="fill:url( http://x )"/>', '<style>@import "//x"</style>', '<style>a{b:url(//x)}</style>', '<foreignObject/>', '<a href="#x"/>', '<set attributeName="href" to="javascript:1"/>', '<image href="data:image/svg+xml;base64,AA"/>', '<path style="fill:\\75rl(//x)"/>', '<path fill="&#117;rl(//x)"/>', '<style>a{b:image-set("//x")}</style>'];
    expect(active.filter((content) => isInert(inside(content)))).toEqual([]);
  });

  test('every icon of the package is inert', async () => {
    const wrong = (await iconShards()).filter((code) => {
      const shard: Record<string, { symbols: Record<string, string> }> = JSON.parse(code.slice('export default '.length, code.lastIndexOf(';')));
      return !Object.values(shard).flatMap(({ symbols }) => Object.values(symbols)).every(isInert);
    });
    expect(wrong).toEqual([]);
  });
});

describe('the places of the boxes', () => {
  const TREE = ['a -> b', 'a -> c', 'a -> d', 'b -> e', 'c -> f', 'c -> g', 'd -> h'];
  const flow = (links: readonly string[], boxes = 'abcdefgh'): string => `flow right\n${[...boxes].map((id) => `${id} "Box ${id}"`).join('\n')}\n${links.join('\n')}`;
  const heights = (places: OakPlaces, ids: string): (number | undefined)[] => [...ids].map((id) => places[id]?.y);
  const isSorted = (list: readonly (number | undefined)[]): boolean => list.every((y, i) => i === 0 || (y ?? NaN) > (list[i - 1] ?? NaN));

  test('what is written first goes first', async () => {
    const { places } = await render(flow(TREE));
    expect(isSorted(heights(places, 'bcd'))).toBe(true);
    const turned = await render(flow(['a -> d', 'a -> c', 'a -> b', ...TREE.slice(3)]));
    expect(isSorted(heights(turned.places, 'dcb'))).toBe(true);
  });

  test('the order of the text gives no crossing, and a crossing less is worth more than it', async () => {
    const { places } = await render(flow(['a -> b', 'a -> c', 'a -> d', 'b -> e', 'd -> e', 'c -> f', 'f -> g', 'f -> h']));
    expect(Object.keys(places).sort().join('')).toBe('abcdefgh');
    const [b = 0, c = 0, d = 0] = heights(places, 'bcd');
    expect(c < Math.min(b, d) || c > Math.max(b, d)).toBe(true);
  });

  test('the boxes stay in their order near an earlier drawing, also against the text', async () => {
    const before = await render(flow(['a -> d', 'a -> c', 'a -> b', ...TREE.slice(3)]));
    const text = flow([...TREE, 'd -> i'], 'abcdefghi');
    const near = await render(text, { near: before.places });
    expect(isSorted(heights(near.places, 'dcb'))).toBe(true);
    expect(near.places).toHaveProperty('i');
    expect(isSorted(heights((await render(text)).places, 'bcd'))).toBe(true);
  });

  test('the same text near its own drawing is the same drawing', async () => {
    const before = await render(flow(TREE));
    expect((await render(flow(TREE), { near: before.places })).places).toEqual(before.places);
  });

  test('places that are not of this drawing, or not numbers, do no harm', async () => {
    const { svg } = await render(flow(TREE));
    const box = { x: NaN, y: Infinity, width: 1, height: 1 };
    expect((await render(flow(TREE), { near: { a: box, nobody: { ...box, x: 0, y: 0 } } })).svg.length).toBe(svg.length);
    expect((await render('sequence\nactor a "A"\na -> a : x')).places).toEqual({});
  });
});
