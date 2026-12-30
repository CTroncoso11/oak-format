import { describe, expect, it } from 'vitest';
import { LEVELS, VALUE_CLASS } from './render/chart-heatmap.js';
import { theme } from './theme.js';
import { contrast, hexOf, over, readColor, type Rgba } from './visual-lint/color.js';
import { readSheet, styleOf, type Host, type Style } from './visual-lint/css.js';

/* What the theme writes on what, in light and in dark: a colour that somebody changes in the CSS has to keep reading. */

const THEMES = { light: '', dark: 'oak-theme-dark' } as const;
type Theme = keyof typeof THEMES;

const TEXT = 4.5;
const GRAPHIC = 3;

const sheet = readSheet(theme().css);

/** The style of the last element of a path like `g.sq-prop text.sq-num-t`, inside a drawing. `kind`: the type of the drawing. */
function styleAt(path: string, name: Theme, kind = 'flow', own = ''): Style {
  const steps = [`svg.${THEMES[name]}`, ...path.split(' ')];
  let [host, style]: [Host | undefined, Style | undefined] = [undefined, undefined];
  for (const [i, step] of steps.entries()) {
    const [tag = 'g', ...classes] = step.split('.').filter(Boolean);
    const attrs = new Map([...(i === 0 ? [['data-oak', kind] as const] : []), ...(i === steps.length - 1 && own ? [['style', own] as const] : [])]);
    host = { name: tag, attrs, classes: new Set(classes), ...(host ? { parent: host } : {}) };
    style = styleOf(host, sheet, style);
  }
  return style ?? new Map();
}

function colorOf(style: Style, name: string, what: string): Rgba {
  const color = readColor(style.get(name) ?? '');
  if (!color) throw new Error(`${what} has no ${name}`);
  const alpha = Number(style.get('opacity') ?? 1) * Number(name === 'fill' ? (style.get('fill-opacity') ?? 1) : 1);
  return { ...color, a: color.a * alpha };
}

/** A ground is a colour of CSS, or the fill of an element that starts with its tag. What lets the paper through is over it. */
function groundOf(ground: string, name: Theme, kind: string): Rgba {
  const isPath = /^(?:g|rect|path|circle)\./.test(ground);
  const paper = colorOf(styleAt('rect', name, kind, 'fill:var(--paper)'), 'fill', 'paper');
  return over(colorOf(isPath ? styleAt(ground, name, kind) : styleAt('rect', name, kind, `fill:${ground}`), 'fill', ground), paper);
}

type Pair = readonly [ink: string, grounds: readonly string[], kind?: string];

const BLUE_ON = ['var(--paper)', 'var(--surface)', 'var(--soft)', 'var(--zone-gcp)', 'var(--zone-country)', 'var(--zone-store)'];
const TEXTS: readonly Pair[] = [
  ['text.t-edge', BLUE_ON],
  ['text.t-mono', BLUE_ON],
  ['text.sq-guard', ['var(--paper)', 'var(--zone-gcp)']],
  ['text.sm-comp-t', ['rect.sm-band', 'rect.sm-comp']],
  ['text.ch-val', ['var(--paper)']],
  ['text.er-key-t.er-key-t-fk', ['rect.er-key-fk']],
  ['text.t-title', BLUE_ON],
  ['text.t-sm', BLUE_ON],
  ['text.tgt.tgt-exist', ['rect.tg-exist']],
  ['text.tgt.tgt-prop', ['rect.tg-prop']],
  ['text.tgt.tgt-risk', ['rect.tg-risk']],
  ['text.tgt.tgt-open', ['rect.tg-open']],
  ['tspan.er-null', ['rect.er-card', 'rect.er-zebra-base']],
  ['text.t-gain', ['var(--paper)', 'var(--soft)']],
  ['text.t-slip', ['var(--paper)', 'var(--soft)']],
  ['text.t-title.t-white', ['rect.n-dark']],
  ['text.t-sm.t-white', ['rect.n-dark', 'rect.g-hdr', 'rect.g-planned']],
  ['text.t-sm.t-white.g-on-bright', ['rect.g-done', 'rect.g-risk']],
  ['text.cls-name', ['path.cls-head-class', 'path.cls-head-prop', 'path.cls-head-risk']],
  ['text.cls-name.cls-name-interface', ['path.cls-head-interface']],
  ['text.cls-stereo', ['path.cls-head-class']],
  ['text.cls-stereo.cls-stereo-prop', ['path.cls-head-prop']],
  ['text.cls-stereo.cls-stereo-risk', ['path.cls-head-risk']],
  ['text.er-title', ['path.er-head-base', 'path.er-head-prop', 'path.er-head-risk']],
  ['text.er-phys.er-phys-base', ['path.er-head-base']],
  ['text.er-phys.er-phys-prop', ['path.er-head-prop']],
  ['text.er-phys.er-phys-risk', ['path.er-head-risk']],
  ['text.sq-num-t', ['circle.sq-num']],
  ['g.sq-prop text.sq-num-t', ['g.sq-prop circle.sq-num']],
  ['g.sq-risk text.sq-num-t', ['g.sq-risk circle.sq-num']],
  ['text.sq-tab-t', ['path.sq-tab']],
  ['g.sq-warn text.sq-tab-t', ['g.sq-warn path.sq-tab']],
  ['text.gg-tag-t', ['path.gg-tag']],
  ['text.wf-screen-title', ['var(--paper)'], 'wireframe'],
  ['text.wf-screen-sub', ['var(--paper)'], 'wireframe'],
  ...['wf-t', 'wf-t-sm', 'wf-t-ph', 'wf-t.wf-t-muted', 'wf-t-label', 'wf-t-link'].map((name): Pair => [`text.${name}`, ['rect.wf-screen', 'rect.wf-side', 'rect.wf-chrome'], 'wireframe']),
  ...['secondary', 'primary', 'danger', 'default'].map((name): Pair => [`text.wf-badget.wf-badget-${name}`, [`rect.wf-badge-${name}`], 'wireframe']),
];

const COLORS = ['teal', 'green', 'amber', 'red', 'gray', 'blue'];

const LINES: readonly Pair[] = [
  ...['e-flow', 'e-ret', 'e-prop', 'e-risk', 'e-plain', 'e-association'].map((name): Pair => [`path.${name}`, ['var(--paper)', 'var(--soft)', 'var(--zone-gcp)', 'var(--zone-country)']]),
  ['path.er-frame', ['var(--paper)']],
  ['path.cls-frame', ['var(--paper)']],
  ['path.sm-comp', ['var(--paper)']],
];

const named = (pairs: readonly Pair[]): { path: string; grounds: readonly string[]; kind: string }[] => pairs.map(([path, grounds, kind = 'flow']) => ({ path, grounds, kind }));

function expectReads(ink: Rgba, ground: Rgba, least: number, what: string): void {
  const seen = over(ink, ground);
  const ratio = contrast(seen, ground);
  expect(ratio, `${what}: ${hexOf(seen)} on ${hexOf(ground)} is ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(least);
}

describe.each(['light', 'dark'] as const)('the contrast of the %s theme', (name) => {
  it.each(named(TEXTS))('$path reads', ({ path, grounds, kind }) => {
    for (const ground of grounds) expectReads(colorOf(styleAt(path, name, kind), 'fill', path), groundOf(ground, name, kind), TEXT, `${path} on ${ground}`);
  });

  it.each(named(LINES))('the line $path is seen', ({ path, grounds }) => {
    for (const ground of grounds) expectReads(colorOf(styleAt(path, name), 'stroke', path), groundOf(ground, name, 'flow'), GRAPHIC, `${path} on ${ground}`);
  });

  it('reads on every series, where it is the ground of a text and where it is a line', () => {
    for (const [text, type, count] of [['ch-val-in', 'ch', 8], ['mm-t1', 'mm', 6], ['gg-pill-t', 'gg', 8]] as const) {
      for (let i = 0; i < count; i++) {
        // The first branch of a git graph is the ink of the page.
        const series = colorOf(styleAt(`g.${type}-c${i}`, name), 'color', `${type}-c${i}`);
        expectReads(colorOf(styleAt(`text.${text}`, name), 'fill', text), series, TEXT, `${text} on ${type}-c${i}`);
        expectReads(series, groundOf('var(--paper)', name, 'chart'), GRAPHIC, `${type}-c${i}`);
      }
    }
  });

  it.each(COLORS)('the colour %s reads as a text, and so does what is written on it', (color) => {
    const tone = groundOf(`var(--c-${color})`, name, 'flow');
    for (const ground of [`var(--c-${color}-soft)`, 'var(--paper)', 'var(--surface)', 'var(--zone-gcp)']) expectReads(tone, groundOf(ground, name, 'flow'), TEXT, `${color} on ${ground}`);
    expectReads(colorOf(styleAt('text.t-sm.t-white.g-on-bright', name), 'fill', 'bar'), tone, TEXT, `a bar in ${color}`);
  });

  it('reads on every level of a heat map', () => {
    const paper = groundOf('var(--paper)', name, 'chart');
    for (const [i, classes] of VALUE_CLASS.entries()) {
      const cell = over({ ...colorOf(styleAt('rect.ch-heat', name), 'fill', 'ch-heat'), a: LEVELS[i] ?? 1 }, paper);
      expectReads(colorOf(styleAt(`text.ch-val.${classes.replaceAll(' ', '.')}`, name), 'fill', classes), cell, TEXT, `level ${i}`);
    }
  });
});
