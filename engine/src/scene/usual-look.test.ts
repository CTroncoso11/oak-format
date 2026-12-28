import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GRADIENT_ID, THEME_TONES, startOver } from '../render/gradient.js';
import { BORDER_DASH, WEIGHT_WIDTH } from '../render/paint.js';
import { ARCH_KINDS, ARCH_VARIANTS, CLASS_KINDS, ER_KINDS, FLOW_KINDS, STATE_KINDS } from '../model/kinds.js';
import type { JsonObject } from '../model/model.js';
import { attributeOf, classesOf as classesIn, elementsIn, hasClass, readMarkup } from '../motion/markup.js';
import { parseDiagram, renderDiagram } from '../render/index.js';
import { textsIn } from './parts.js';
import { ARROW_WIDTH, BODY_LOOKS, BODY_WIDTH, INNER_LOOKS, LINE_LOOKS, GLASS_FILL, LOST_ON_GRADIENT, OVER_DARK, OVER_LIGHT, PRINT_RULE, TEXT_LOOKS, THICK_DASH, THIN_IN_PRINT, usualLook, usualText, widthOf, type UsualLook } from './usual-look.js';

/* The table repeats the CSS of the theme, so it is compared with it. */

const assets = new URL('../../assets/', import.meta.url);
const read = (name: string): string => readFileSync(new URL(name, assets), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const css = [read('theme.css'), ...readdirSync(new URL('types/', assets)).sort().map((name) => read(`types/${name}`))].join('\n');

interface Rule {
  classes: string[];
  dark: boolean;
  look: Map<string, string>;
}

const declarations = (body: string): Map<string, string> => new Map(body.split(';').flatMap((line): [string, string][] => (/^\s*([\w-]+)\s*:\s*(.+?)\s*$/s.exec(line)?.slice(1, 3) as [string, string] | undefined ? [/^\s*([\w-]+)\s*:\s*(.+?)\s*$/s.exec(line)?.slice(1, 3) as [string, string]] : [])));
const classesOf = (text: string): string[] => text.split('.').filter(Boolean);

/** Only the rules by class of a figure alone: `svg .a.b` and `.oak-theme-dark :is(.a, .b)`. */
const RULES: Rule[] = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, selector = '', body = '']): Rule[] => {
  const look = declarations(body);
  const dark = /^\s*\.oak-theme-dark (?::is\(([^()]*)\)|(\.[\w-]+))\s*$/.exec(selector);
  if (dark) return (dark[1] ?? dark[2] ?? '').split(',').flatMap((one) => (/^\s*(\.[\w-]+)+\s*$/.test(one) ? [{ classes: classesOf(one.trim()), dark: true, look }] : []));
  return selector.split(',').flatMap((one) => {
    const found = /^\s*svg ((?:\.[\w-]+)+)\s*$/.exec(one)?.[1];
    return found ? [{ classes: classesOf(found), dark: false, look }] : [];
  });
});

function variables(selector: string): Map<string, string> {
  const body = css.slice(css.indexOf(`\n${selector} {`)).match(/\{([^}]*)\}/)?.[1] ?? '';
  return new Map([...declarations(body)].filter(([name]) => name.startsWith('--')));
}
const LIGHT = variables(':root');
const DARK = new Map([...LIGHT, ...variables('.oak-theme-dark')]);

const channels = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** The colour that a value ends up as in a theme. */
function seen(value: string, theme: ReadonlyMap<string, string>): string {
  const name = /^var\((--[\w-]+)\)$/.exec(value)?.[1];
  if (name) return seen(theme.get(name) ?? `no ${name}`, theme);
  const [, color, percent] = /^color-mix\(in srgb, (.+) (\d+)%, transparent\)$/.exec(value) ?? [];
  if (color && percent) return `rgba(${channels(seen(color, theme)).join(', ')}, ${Number(percent) / 100})`;
  return value.toLowerCase().replace(/, \.(\d)/, ', 0.$1');
}

/** What the CSS gives to an element with these classes. */
function styled(classes: readonly string[], isDark: boolean): Map<string, string> {
  const fits = RULES.filter((rule) => (isDark || !rule.dark) && rule.classes.every((name) => classes.includes(name)));
  const strength = ({ classes: own, dark }: Rule): number => own.length * 10 + (dark ? 10 : 0) + (dark ? 0 : 1);
  return new Map(fits.sort((a, b) => strength(a) - strength(b)).flatMap(({ look }) => [...look]));
}

/** `er-head-prop` never goes without `er-head`. */
const BASES: Readonly<Record<string, readonly string[]>> = { 'cls-frame-prop': ['cls-frame'], 'cls-frame-risk': ['cls-frame'], 'cls-head': ['cls-head-class'], 'er-head': ['er-head-base'], 'er-frame-prop': ['er-frame'], 'er-frame-risk': ['er-frame'], 'cls-dash': ['cls-line', 'cls-tone'], 'cls-line': ['cls-tone'], 'er-line': ['er-tone-base'], 'er-nonid': ['er-line', 'er-tone-base'] };

const lineIn = (look: ReadonlyMap<string, string>): string => {
  const pattern = look.get('stroke-dasharray') ?? 'none';
  return pattern === 'none' ? 'solid' : (Object.entries(BORDER_DASH).find(([, dash]) => dash === pattern)?.[0] ?? pattern);
};

function compare(classes: readonly string[], look: UsualLook, isDark: boolean, isLine: boolean): void {
  const theme = isDark ? DARK : LIGHT;
  const real = styled(classes, isDark);
  const at = `${classes.join('.')} ${isDark ? 'dark' : 'light'}`;
  const stroke = real.get('stroke') === 'currentColor' ? real.get('color') : real.get('stroke');
  if (!isLine) expect(seen(look.fill ?? 'none', theme), `${at} fill`).toBe(seen(real.get('fill') ?? 'none', theme));
  if (stroke !== undefined || look.stroke !== undefined) expect(seen(look.stroke ?? 'none', theme), `${at} stroke`).toBe(seen(stroke ?? 'none', theme));
  if (look.weight !== undefined) expect(look.weight, `${at} width`).toBe(Number(real.get('stroke-width')));
  if (look.stroke !== undefined) expect(look.line ?? 'solid', `${at} line`).toBe(lineIn(real));
  expect(look.flat ?? false, `${at} ends`).toBe(isLine && real.get('stroke-linecap') === 'butt');
}

describe('the usual look of a piece', () => {
  // In the dark theme the boxes of composite states are a white with alpha that has no variable.
  const hasDark = (classes: readonly string[]): boolean => !classes.includes('sm-comp');

  it('is the one of the CSS for each body', () => {
    for (const [wanted] of BODY_LOOKS) {
      const classes = [...(BASES[wanted[0] ?? ''] ?? []), ...wanted];
      const look = usualLook(BODY_LOOKS, classes) ?? {};
      compare(classes, look, false, false);
      if (hasDark(classes)) compare(classes, look, true, false);
    }
  });

  it('is the one of the CSS for each connection', () => {
    for (const [wanted] of LINE_LOOKS) {
      if (wanted[0] === 'cls-tone' || wanted[0]?.startsWith('er-tone')) continue;
      for (const tone of wanted[0]?.startsWith('er-') ? ['er-tone-base', 'er-tone-prop', 'er-tone-risk'] : ['']) {
        const classes = [...(BASES[wanted[0] ?? ''] ?? []).filter((name) => !name.startsWith('er-tone')), ...(tone ? [tone] : []), ...wanted];
        const look = usualLook(LINE_LOOKS, classes) ?? {};
        compare(classes, look, false, true);
        compare(classes, look, true, true);
      }
    }
    expect(usualLook(LINE_LOOKS, ['e-sync', 'el-dotted'])).toMatchObject({ line: 'dotted', weight: 1.4 });
    for (const [line, dash] of Object.entries(THICK_DASH)) expect(styled([`el-${line}`, 'ew-thick'], false).get('stroke-dasharray'), line).toBe(dash);
  });

  it('is the one of the CSS for the texts', () => {
    for (const [name, { usual }] of TEXT_LOOKS) for (const theme of [LIGHT, DARK]) expect(seen(usual, theme), name).toBe(seen(styled([name], theme === DARK).get('fill') ?? '', theme));
    expect(css).toContain(`svg g.oak-node[style*="#${GRADIENT_ID}"]:not([data-ink="light"]) :is(${LOST_ON_GRADIENT.map((name) => `.${name}`).join(', ')}) { fill: var(--ink); }`);
    expect(css).toContain('svg g.oak-node[data-ink="light"] text:not(.tgt) { fill: #FFFFFF; }');
    expect(css).toContain('svg g.oak-node[data-ink="dark"] .t-white { fill: var(--navy); }');
    expect(css).toContain(`svg g.oak-node[style*="${GLASS_FILL}"]:not([data-ink]) .t-white { fill: var(--ink); }`);
  });

  it('is the one of the CSS for the lines and the solids inside a figure', () => {
    for (const [classes, { stroke, weight }] of INNER_LOOKS) {
      const real = styled(classes[0]?.startsWith('c4-') ? ['oak-detail', 'c4-mobile', ...classes] : classes, false);
      expect(Number(real.get('stroke-width') ?? 1), `${classes.join('.')} width`).toBe(weight);
      if (stroke !== undefined) expect(real.get('stroke'), `${classes.join('.')} stroke`).toBe(stroke);
    }
  });

  it('is the one of the CSS for what is over a dark box or over a light one', () => {
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector = '', body = '']) => ({ selector, look: declarations(body) }));
    const dark = rules.filter(({ selector }) => selector.includes('g.oak-node[data-ink="light"]'));
    for (const [name, [property, overDark, usual]] of Object.entries(OVER_DARK)) {
      const found = dark.find(({ selector }) => new RegExp(`\\.${name}(?![\\w-])`).test(selector));
      expect(found?.look.get(property)?.toLowerCase(), name).toBe(overDark.toLowerCase());
      for (const theme of [LIGHT, DARK]) expect(seen(usual, theme), name).toBe(seen(styled([name], theme === DARK).get(property) ?? '', theme));
    }
    const light = rules.find(({ selector }) => selector.includes('[data-ink="dark"]:not(.oak-zone)'))?.look;
    expect(new Map(Object.entries(OVER_LIGHT).map(([name, [overLight]]) => [name, overLight]))).toEqual(light);
    for (const [name, [, usual]] of Object.entries(OVER_LIGHT)) expect(usual, name).toBe(DARK.get(name));
    for (const name of Object.keys(THEME_TONES)) expect(startOver(name, 'dark'), name).toBe(OVER_LIGHT[name.slice(4, -1)]?.[0].toLowerCase() ?? name);
  });

  const KINDS: [string, JsonObject][] = [
    ['flow', { nodes: FLOW_KINDS.map((kind) => ({ id: kind, kind, label: 'T', sub: 's' })), edges: [] }],
    ['architecture', { nodes: [...ARCH_KINDS.map((kind) => ({ id: kind, kind, title: 'T', stereotype: 's', lines: ['l'] })), ...ARCH_VARIANTS.map((variant) => ({ id: `v-${variant}`, variant, title: 'T', stereotype: 's' }))], edges: [] }],
    ['er', { entities: ER_KINDS.map((kind) => ({ id: kind, kind, label: 'T', ...(kind === 'entity' ? { physical: 't', columns: [{ name: 'c', type: 'int' }] } : {}) })), relations: [] }],
    ['class', { classes: CLASS_KINDS.flatMap((kind): JsonObject[] => [{ id: kind, kind, label: 'T', stereotype: 's' }, { id: `r-${kind}`, kind, label: 'T', stereotype: 's', status: 'risk' }]), relations: [] }],
    ['state', { states: [...STATE_KINDS.map((kind) => ({ id: kind, kind, label: 'T' })), { id: 'e', label: 'T', entry: 'x' }, { id: 'g', label: 'T', states: [{ id: 'i', label: 'T' }] }], transitions: [] }],
  ];
  it.each(KINDS)('knows every text of a box of type %s', async (type, diagram) => {
    const { svg } = await renderDiagram(parseDiagram({ type, ...diagram }));
    const boxes = [...elementsIn(readMarkup(svg))].filter((el) => hasClass(el, 'oak-node') || (hasClass(el, 'oak-zone') && attributeOf(el, 'data-id') === 'g'));
    const texts = boxes.flatMap(textsIn).filter((el) => !classesIn(el).some((name) => /^(er-(col|type|note|key)|cls-(mem|vis))/.test(name)));
    expect(texts.length).toBeGreaterThan(3);
    // The dark theme writes a white title in its `--ink`, which is almost white.
    const classesOfText = texts.map((el) => classesIn(el).filter((name, _, all) => name !== 't-title' || !all.includes('t-white')));
    for (const classes of classesOfText) for (const theme of [LIGHT, DARK]) expect(seen(usualText(classes).usual, theme), classes.join(' ')).toBe(seen(styled(classes, theme === DARK).get('fill') ?? 'var(--ink)', theme));
  });

  it('has the bodies that the print theme makes thinner', () => {
    const [, listed = ''] = /\.oak-theme-print :is\(\.oak-edge > path:not\(\.oak-hit\), ([^)]+)\) \{ stroke-width: \.75px; \}/.exec(css) ?? [];
    const bodies = new Set(BODY_LOOKS.flatMap(([classes]) => classes));
    expect([...THIN_IN_PRINT].sort()).toEqual(listed.split(', ').map((name) => name.slice(1)).filter((name) => bodies.has(name)).sort());
    expect(PRINT_RULE).toContain('--oak-w:.75;');
  });

  it('has the widths of the CSS', () => {
    expect(css).toContain(`svg .sh-arrow .sh-body { stroke-width: ${ARROW_WIDTH}`);
    expect(css).toContain(`svg .sh-body { fill: none; stroke: var(--sh); stroke-width: ${BODY_WIDTH}; }`);
    expect(widthOf('edge', 'thick')).toBe(WEIGHT_WIDTH.thick);
    expect([widthOf('shape', 'thick'), widthOf('node', 3)]).toEqual([2.5, 3]);
  });
});
