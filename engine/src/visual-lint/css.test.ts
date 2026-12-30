import { describe, expect, it } from 'vitest';
import { theme } from '../theme.js';
import { readColor } from './color.js';
import { readDeclarations, readSheet, styleOf, type Host, type Style } from './css.js';

const host = (name: string, classes = '', attrs: Record<string, string> = {}, parent?: Host, before?: Host): Host => ({ name, classes: new Set(classes.split(' ').filter(Boolean)), attrs: new Map(Object.entries(attrs)), ...(parent ? { parent } : {}), ...(before ? { before } : {}) });
/** The style of the last one of a chain, each one inside the one before. */
const styleIn = (css: string, ...chain: Host[]): Style => {
  const sheet = readSheet(css);
  let style: Style | undefined;
  let up: Host | undefined;
  for (const own of chain) {
    up = { ...own, ...(up ? { parent: up } : {}) };
    style = styleOf(up, sheet, style);
  }
  return style as Style;
};
const fill = (css: string, ...chain: Host[]): string | undefined => styleIn(css, ...chain).get('fill');

describe('the order of the rules', () => {
  it('goes by weight, then by place, with the attributes first and `!important` last', () => {
    expect(fill('.a{fill:red}.b{fill:blue}', host('text', 'b a'))).toBe('blue');
    expect(fill('g .a{fill:red}.a{fill:blue}', host('g'), host('text', 'a'))).toBe('red');
    expect(fill('text{fill:red}', host('text', '', { fill: 'blue' }))).toBe('red');
    expect(fill('.a{fill:red}', host('text', 'a', { style: 'fill:blue' }))).toBe('blue');
    expect(fill('.a{fill:red !important}', host('text', 'a', { style: 'fill:blue' }))).toBe('red');
    expect(fill('#x{fill:red}.a.b.c{fill:blue}', host('text', 'a b c', { id: 'x' }))).toBe('red');
    expect(fill(':where(.a.b){fill:red}text{fill:blue}', host('text', 'a b'))).toBe('blue');
    expect(fill(':is(.a, #x){fill:red}.a.b{fill:blue}', host('text', 'a b'))).toBe('red');
  });

  it('gives what goes down to the ones inside, and keeps the rest', () => {
    const css = 'g{fill:red;opacity:.5}';
    expect(styleIn(css, host('g'), host('text')).get('fill')).toBe('red');
    expect(styleIn(css, host('g'), host('text')).get('opacity')).toBeUndefined();
    expect(fill('g{fill:red}text{fill:inherit}', host('g'), host('text'))).toBe('red');
  });
});

describe('the selectors', () => {
  const root = host('html', 'oak-theme-dark');
  it('reads the ones that the theme has', () => {
    const yes = (selector: string, ...chain: Host[]): boolean => styleIn(`${selector}{opacity:.3}`, ...chain).get('opacity') === '.3';
    const node = host('g', 'oak-node', { 'data-ink': 'dark', style: '--nc:x' });
    const text = host('text', 't-title');
    expect(yes('.oak-theme-dark .t-title', root, node, text)).toBe(true);
    expect(yes('g > .t-title', root, node, text)).toBe(true);
    expect(yes('html > .t-title', root, node, text)).toBe(false);
    expect(yes('g.oak-node[data-ink="dark"] text', root, node, text)).toBe(true);
    expect(yes('g.oak-node[style*="--nc:"] text', root, node, text)).toBe(true);
    expect(yes('g:not([data-ink="light"]) :is(.t-sm, .t-title)', root, node, text)).toBe(true);
    expect(yes('g:not([data-ink="dark"]) .t-title', root, node, text)).toBe(false);
    expect(yes(':root', root)).toBe(true);
    expect(yes(':root', root, node)).toBe(false);
    expect(yes('[data-ink^=da]', root, node) && yes('[data-ink$="rk"]', root, node) && !yes('[data-ink~="da"]', root, node)).toBe(true);
    expect(yes('.a + .b', host('g'), host('text', 'b', {}, undefined, host('text', 'a')))).toBe(true);
    expect(yes('.w-1\\.5', host('g', 'w-1.5'))).toBe(true);
    expect(yes('.oak-theme-dark :not(g) .t-title', root, node, text)).toBe(false);
  });

  it('counts the ones that it does not know, and they never hold', () => {
    const sheet = readSheet('.a:hover{fill:red}.a ~ .b{fill:red}.a::after{fill:red}.c{fill:blue}');
    expect(sheet.unread).toEqual(['.a:hover', '.a ~ .b']);
    expect(styleOf(host('text', 'a c'), sheet).get('fill')).toBe('blue');
  });

  it('leaves out what is for a printer or for a moment', () => {
    expect(fill('/* .a{fill:green} */@media print{.a{fill:red}}@keyframes x{from{fill:red}}.a{fill:blue}@media screen{.a{fill:red}}', host('text', 'a'))).toBe('blue');
  });
});

describe('the variables', () => {
  it('go down, change on the way and have another value ready', () => {
    const css = ':root{--ink:#111;--soft:var(--ink)}.dark{--ink:#eee}text{fill:var(--ink)}.f{fill:var(--no, var(--ink))}.g{fill:var(--no)}';
    expect(fill(css, host('html'), host('text'))).toBe('#111');
    expect(fill(css, host('html'), host('g', 'dark'), host('text'))).toBe('#eee');
    expect(fill(css, host('html'), host('text', 'f'))).toBe('#111');
    // One without a value leaves the text as if nothing was written: it keeps the one from above.
    expect(fill('g{fill:red}.g{fill:var(--no)}', host('g'), host('text', 'g'))).toBe('red');
    // A variable takes the values of the place where it is written.
    expect(styleIn(css, host('html'), host('g', 'dark')).get('--soft')).toBe('#111');
  });

  it('go inside a function, and a circle has no value', () => {
    expect(fill(':root{--a:#fff;--p:20%}text{fill:color-mix(in srgb, var(--a) var(--p), black)}', host('html'), host('text'))).toBe('color-mix(in srgb, #fff 20%, black)');
    expect(fill(':root{--a:var(--b);--b:var(--a)}text{fill:var(--a, red)}', host('html'), host('text'))).not.toContain('var(');
  });
});

describe('the sizes and the marks', () => {
  it('counts a size from the one above', () => {
    const size = (css: string): string | undefined => styleIn(css, host('g'), host('text')).get('font-size');
    expect(size('g{font-size:20px}text{font-size:.5em}')).toBe('10');
    expect(size('g{font-size:20px}text{font-size:80%}')).toBe('16');
    expect(size('text{font-size:9pt}')).toBe('12');
    expect(size('g{font-size:20px}text{font-size:2rem}')).toBe('32');
  });

  it('reads one mark for the three places, and declarations with a colon or a semicolon inside', () => {
    const style = styleIn('path{marker:url(#m);marker-end:none}', host('path'));
    expect([style.get('marker-start'), style.get('marker-end')]).toEqual(['url(#m)', 'none']);
    expect(readDeclarations('fill:url("data:a;b");FILL-opacity: .5 !important;--Ink:x')).toEqual([{ name: 'fill', value: 'url("data:a;b")', important: false }, { name: 'fill-opacity', value: '.5', important: true }, { name: '--Ink', value: 'x', important: false }]);
  });
});

describe('the real theme', () => {
  const { css } = theme();
  const page = (dark = false): Host => host('html', dark ? 'oak-theme-dark' : '');
  const svg = host('svg', '', { 'data-oak': 'flow' });
  const color = (dark: boolean, ...chain: Host[]): ReturnType<typeof readColor> => readColor(fill(css, page(dark), svg, ...chain) ?? '');

  it('is understood whole', () => {
    expect(readSheet(css).unread).toEqual([]);
  });

  it('gives a dark letter in the light theme and a light one in the dark theme', () => {
    const [light, dark] = [color(false, host('text', 't-title')), color(true, host('text', 't-title'))];
    expect(light && light.r + light.g + light.b).toBeLessThan(1.5);
    expect(dark && dark.r + dark.g + dark.b).toBeGreaterThan(2);
  });

  it('gives the size, the weight and the family of a title', () => {
    const style = styleIn(css, page(), svg, host('text', 't-title'));
    expect([style.get('font-size'), style.get('font-weight')]).toEqual(['13', '600']);
    expect(style.get('font-family')).toContain('Lato');
  });

  it('gives a line its colour, its width and its head', () => {
    const style = styleIn(css, page(), svg, host('g', 'oak-edge'), host('path', 'e-flow'));
    expect(style.get('fill')).toBe('none');
    expect(readColor(style.get('stroke') ?? '')?.a).toBe(1);
    expect(parseFloat(style.get('stroke-width') ?? '')).toBeCloseTo(1.4);
    expect(style.get('marker-end')).toBe('url(#arr)');
  });

  it('leaves no variable without a value in the classes of the drawings', () => {
    const classes = [...new Set([...css.matchAll(/^svg \.([a-z][\w-]*)/gm)].map((m) => m[1] as string))];
    expect(classes.length).toBeGreaterThan(40);
    for (const dark of [false, true]) for (const name of classes) for (const [key, value] of styleIn(css, page(dark), svg, host('text', name))) if (!key.startsWith('--')) expect(value, `${name} ${key}`).not.toContain('var(');
  });
});
