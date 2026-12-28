import { describe, expect, it } from 'vitest';
import { theme } from '../theme.js';
import { usualFill } from './body-paint.js';
import { THEME_TONES, fillInk, gradientInk, gradientOf } from './gradient.js';
import { nodeLook } from './paint.js';
import { headFill } from './text-style.js';

const css = theme().css;
/** The value of a variable of the theme, the last one that the file writes for that selector. */
const variable = (selector: string, name: string): string => [...css.matchAll(new RegExp(`(?:^|\\n)${selector} \\{([^}]*)\\}`, 'g'))].flatMap(([, rules = '']) => new RegExp(`${name}:\\s*(#[0-9A-Fa-f]{6})`).exec(rules)?.[1] ?? []).at(-1)?.toLowerCase() ?? '';
const coords = (def: string): number[] => ['x1', 'y1', 'x2', 'y2'].map((a) => Number(new RegExp(` ${a}="([^"]*)"`).exec(def)?.[1]));

describe('gradientOf', () => {
  it('goes from top to bottom when it has no angle', () => {
    expect(gradientOf('#c33c00', '#ffd9a8')).toEqual({
      id: 'oak-g-c33c00-ffd9a8-90',
      def: '<linearGradient id="oak-g-c33c00-ffd9a8-90" x1="0.5" y1="0" x2="0.5" y2="1"><stop offset="0" stop-color="#c33c00"/><stop offset="1" stop-color="#ffd9a8"/></linearGradient>',
    });
  });

  it.each([[0, [0, 0.5, 1, 0.5]], [45, [0, 0, 1, 1]], [90, [0.5, 0, 0.5, 1]], [180, [1, 0.5, 0, 0.5]], [225, [1, 1, 0, 0]], [-90, [0.5, 1, 0.5, 0]]])('goes from corner to corner at %s degrees', (angle, at) => {
    expect(coords(gradientOf('#000000', '#ffffff', angle).def)).toEqual(at);
  });

  it('starts from a colour of the theme, which each theme changes', () => {
    const { id, def } = gradientOf('var(--soft)', '#ffd9a8');
    expect(id).toBe('oak-g-soft-ffd9a8-90');
    expect(def).toContain('<stop offset="0" style="stop-color:var(--soft)"/>');
  });

  it('has the transparency in the colour of each stop', () => {
    const { id, def } = gradientOf('#2f6db580', '#ffd9a8');
    expect(id).toBe('oak-g-2f6db580-ffd9a8-90');
    expect(def).toContain('<stop offset="0" style="stop-color:rgba(47, 109, 181, 0.502)"/><stop offset="1" stop-color="#ffd9a8"/>');
  });

  it('has another id for another colour or angle', () => {
    const ids = [gradientOf('#000000', '#ffffff'), gradientOf('#ffffff', '#000000'), gradientOf('#000000', '#ffffff', 9), gradientOf('#000000', '#ffffff', -9), gradientOf('#000000', '#ffffff', 0.9)].map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[\w-]+$/);
  });
});

describe('the text on a gradient', () => {
  it('reads on the average of its two colours', () => {
    expect(gradientInk('#000000', '#0b4f59')).toBe('light');
    expect(gradientInk('#ffffff', '#ffd9a8')).toBe('dark');
    expect(gradientInk('#1e1a16', '#f7f2ec')).toBe(gradientInk('#f7f2ec', '#1e1a16'));
  });

  it('is the one of each theme when the gradient is light in one and dark in the other', () => {
    expect(gradientInk('var(--surface)', '#7a7a7a')).toBeUndefined();
    expect(gradientInk('var(--surface)', '#000000')).toBe('light');
    expect(gradientInk('var(--navy)', '#000000')).toBe('light');
    expect(gradientInk('var(--nobody)', '#000000')).toBeUndefined();
  });

  it('is the one of each theme when the paper is seen under it', () => {
    expect(gradientInk('#00000022', '#0b4f5922')).toBeUndefined();
    expect(fillInk('#2f6db522')).toBeUndefined();
    expect(fillInk('#0b4f59e6')).toBe('light');
    expect(fillInk('#ffe9d6e6')).toBe('dark');
    expect(fillInk('#ffe9d6')).toBe('dark');
  });

  it('knows the colours of the theme', () => {
    for (const [name, tones] of Object.entries(THEME_TONES)) {
      const own = /--[\w-]+/.exec(name)?.[0] ?? '';
      expect([variable(':root', own), variable('\\.oak-theme-dark', own) || variable(':root', own)], name).toEqual(tones);
    }
  });

  it('knows the heads of the tables and of the classes', () => {
    const headOf = (cls: string): string => new RegExp(`svg \\.${cls}(?:, [^{]*)? \\{ fill: ([^;]+);`).exec(css)?.[1] ?? '';
    const inLight = (fill: string): string => variable(':root', /--[\w-]+/.exec(fill)?.[0] ?? '');
    expect([headOf('er-head-base'), headOf('cls-head-class')]).toEqual([headFill(undefined), headFill(undefined)]);
    for (const status of ['prop', 'risk'] as const) {
      for (const type of ['er', 'cls']) expect(inLight(headOf(`${type}-head-${status}`))).toBe(headFill(status));
      expect(css.toLowerCase()).toMatch(new RegExp(`\\.oak-theme-dark :is\\([^)]*\\.er-head-${status}, \\.cls-head-${status}\\) \\{ fill: ${headFill(status)}; \\}`));
    }
  });
});

describe('the paint of a box', () => {
  it('is as it was without a gradient', () => {
    expect(nodeLook({ fill: '#0b4f59' })).toMatchObject({ attrs: ' style="--nf:#0b4f59" data-ink="light"', defs: '' });
    expect(nodeLook({})).toMatchObject({ attrs: '', defs: '' });
    expect(nodeLook({ fillAngle: 45 })).toMatchObject({ attrs: '', defs: '' });
  });

  it('is the gradient, with its definition once', () => {
    const { attrs, defs, body } = nodeLook({ fill: 'teal', fillTo: '#1FA3C0', fillAngle: 45 });
    expect(attrs).toBe(' style="--nf:url(#oak-g-0b4f59-1fa3c0-45)" data-ink="light"');
    expect(defs).toBe(`<defs>${gradientOf('#0b4f59', '#1fa3c0', 45).def}</defs>`);
    expect(body('n')).toBe('n oak-bf');
  });

  it('starts at the usual colour of its body without a fill', () => {
    expect(usualFill('n')).toBe('var(--surface)');
    expect(nodeLook({ fillTo: '#1fa3c0' }, { usual: 'var(--soft)' }).attrs).toContain('--nf:url(#oak-g-soft-1fa3c0-90)');
  });

  it('leaves out a second colour that is not one', () => {
    for (const hostile of ['url(//x)', '#fff"/><script>', 'marca', '#12345']) {
      expect(nodeLook({ fill: 'teal', fillTo: hostile } as Parameters<typeof nodeLook>[0])).toMatchObject({ attrs: nodeLook({ fill: 'teal' }).attrs, defs: '' });
    }
  });
});
