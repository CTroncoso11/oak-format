import { describe, expect, it } from 'vitest';
import { SHADOWS } from '../model/kinds.js';
import { theme } from '../theme.js';
import type { Effects } from '../specs/style.js';
import { effectsRoom, withEffects } from './effects.js';
import { FILTER_SPAN, bodyCast, ownShadow, shadowFilter, shadowName, shadowPaint, shadowReach } from './shadow.js';

const BOX = { x: 10, y: 20, width: 100, height: 40 };
const NAMES = SHADOWS.filter((name) => name !== 'none');
const themeFilter = (name: string): string => new RegExp(`<filter id="oak-shadow-${name}".*?</filter>`).exec(theme().defs)?.[0] ?? '';
const attr = (markup: string, name: string): string => new RegExp(`${name}="([^"]*)"`).exec(markup)?.[1] ?? '';
/** The value of a variable in the light theme, or in the dark one. */
const variable = (name: string, dark = false): string => new RegExp(`\\n${dark ? '\\.oak-theme-dark' : ':root'} \\{[^}]*${name}: ([^;]+);`).exec(theme().css.slice(theme().css.indexOf('/* own:start')))?.[1] ?? '';

describe('the values of a shadow', () => {
  it('are none without one, and none for one that is set to none even with details', () => {
    expect(shadowPaint({})).toBeUndefined();
    expect(shadowPaint({ shadow: 'none', shadowColor: 'red', shadowX: 9 })).toBeUndefined();
    expect(ownShadow({ shadow: 'none', shadowBlur: 9 })).toBeUndefined();
  });

  it('start from soft when it only has details, and from its name when it has one', () => {
    expect(shadowName({ shadowX: 3 })).toBe('soft');
    expect(shadowPaint({ shadowX: 3 })).toMatchObject({ x: 3, y: 2, blur: 6, opacity: 0.22 });
    expect(shadowPaint({ shadow: 'hard', shadowY: 0 })).toMatchObject({ x: 5, y: 0, blur: 0, opacity: 0.85 });
    expect(shadowPaint({ shadow: 'deep', shadowColor: 'red', shadowOpacity: 0.5 })).toEqual({ color: '#b23a48', x: 0, y: 8, blur: 18, opacity: 0.5 });
  });

  it.each(NAMES)('are those of the filter that %s has in the theme', (name) => {
    const paint = shadowPaint({ shadow: name });
    const filter = themeFilter(name);
    expect(filter).not.toBe('');
    expect([paint?.x, paint?.y, (paint?.blur ?? 0) / 2, paint?.opacity]).toEqual(['dx', 'dy', 'stdDeviation', 'flood-opacity'].map((a) => Number(attr(filter, a))));
    const color = /var\((--[\w-]+)\)/.exec(paint?.color ?? '')?.[1] ?? '';
    expect(variable(color)).toBe(attr(filter, 'flood-color'));
    const shade = /flood-opacity:var\((--[\w-]+)\)/.exec(ownShadow({ shadow: name, shadowX: 1 })?.def ?? '')?.[1] ?? '';
    expect(Number(variable(shade))).toBe(Number(attr(filter, 'flood-opacity')));
    expect(attr(filter, 'x')).toBe(`-${FILTER_SPAN * 100}%`);
    expect(attr(filter, 'width')).toBe(`${(1 + 2 * FILTER_SPAN) * 100}%`);
  });

  it('have a colour of their own in the dark theme', () => {
    expect(variable('--cast', true)).toBe('#000000');
    expect(Number(variable('--cast-soft', true))).toBeGreaterThan(Number(variable('--cast-soft')));
  });
});

describe('the filter of a shadow with details', () => {
  const idOf = (e: Effects): string => ownShadow(e)?.id ?? '';

  it('is only for a shadow that has them', () => {
    for (const shadow of NAMES) expect(ownShadow({ shadow })).toBeUndefined();
    expect(ownShadow({ shadowColor: '#C33C00', shadowX: -4, shadowY: 2.5, shadowBlur: 9, shadowOpacity: 0.4 })).toEqual({
      id: 'oak-sh-c33c00--4-2_5-9-0_4',
      def:
        '<filter id="oak-sh-c33c00--4-2_5-9-0_4" color-interpolation-filters="sRGB" x="-150%" y="-150%" width="400%" height="400%">' +
        '<feDropShadow dx="-4" dy="2.5" stdDeviation="4.5" style="flood-color:#c33c00;flood-opacity:0.4"/><feComposite operator="out" in2="SourceAlpha"/></filter>',
    });
  });

  it('has the same id only for the same content', () => {
    const values: Effects[] = NAMES.flatMap((shadow) => [{ shadow, shadowX: 1 }, { shadow, shadowX: -1 }, { shadow, shadowX: 1.1 }, { shadow, shadowX: 11 }, { shadow, shadowX: 1, shadowOpacity: 0.22 }, { shadow, shadowColor: '#1e1a16' }, { shadow, shadowColor: 'red' }]);
    const defs = new Map<string, string>();
    for (const e of values) {
      const own = ownShadow(e);
      const rest = own?.def.replace(own.id, '') ?? '';
      expect(defs.get(own?.id ?? '') ?? rest).toBe(rest);
      defs.set(own?.id ?? '', rest);
    }
    expect(new Set(defs.values()).size).toBe(defs.size);
    expect(idOf({ shadowX: 3 })).toBe(idOf({ shadow: 'soft', shadowX: 3 }));
    expect(idOf({ shadowColor: 'red' })).toBe(idOf({ shadowColor: '#B23A48' }));
  });

  it('never carries a text that is not a colour', () => {
    for (const hostile of ['url(//x)', '#fff"/><script>', 'red;}*{display:none', 'marca']) {
      const { id, def } = ownShadow({ shadowColor: hostile } as Effects) ?? { id: '', def: '' };
      expect(id).toBe('oak-sh-cast-0-2-6-soft');
      expect(def).toContain('flood-color:var(--cast)');
      expect(def).not.toContain(hostile);
    }
  });

  it('is as a drop-shadow of CSS for whoever moves it', () => {
    const paint = shadowPaint({ shadowColor: '#c33c00', shadowX: 4, shadowY: -4, shadowBlur: 10, shadowOpacity: 0.5 });
    expect(paint && shadowFilter(paint)).toBe('drop-shadow(4px -4px 5px rgba(195, 60, 0, 0.5))');
    const usual = shadowPaint({ shadow: 'soft' });
    expect(usual && shadowFilter(usual)).toBe('drop-shadow(0px 2px 3px color-mix(in srgb, var(--cast) 22%, transparent))');
  });
});

describe('the drawing of a shadow with details', () => {
  it('goes with its filter in the group of its cast', () => {
    const { id, def } = ownShadow({ shadowColor: 'teal' }) ?? { id: '', def: '' };
    expect(withEffects({ shadowColor: 'teal' }, BOX, '<rect/>')).toBe(`<g class="oak-shadow-soft"><g class="oak-cast" style="filter:url(#${id})"><defs>${def}</defs><rect/></g><rect/></g>`);
  });

  it('is a halo all around with no shift', () => {
    const halo: Effects = { shadowColor: 'teal', shadowX: 0, shadowY: 0, shadowBlur: 20 };
    expect(shadowReach(shadowPaint(halo))).toEqual({ left: 30, top: 30, right: 30, bottom: 30 });
    expect(effectsRoom(halo, BOX)).toEqual({ x: -20, y: -10, width: 160, height: 100 });
  });

  it('takes room only to the side it falls to, and none when it is not seen', () => {
    expect(effectsRoom({ shadow: 'hard', shadowX: -30, shadowY: 0 }, BOX)).toEqual({ x: -20, y: 20, width: 130, height: 40 });
    expect(effectsRoom({ shadow: 'deep', shadowOpacity: 0 }, BOX)).toEqual(BOX);
    expect(effectsRoom({ shadow: 'none', shadowBlur: 60 }, BOX)).toEqual(BOX);
  });

  it('gives a body too small for the area of its filter the room of the whole shadow', () => {
    const small = { x: 0, y: 0, width: 20, height: 20 };
    const wide: Effects = { shadowX: 40, shadowBlur: 0 };
    expect(withEffects(wide, small, '<rect/>')).toContain('<rect class="oak-cast-room" x="0" y="0" width="60" height="22"/>');
    expect(withEffects(wide, BOX, '<rect/>')).not.toContain('oak-cast-room');
  });
});

describe('what casts the shadow', () => {
  it('is the body, turned as its drawing', () => {
    expect(bodyCast('<path class="n" data-body d="M0 0H9V9Z"/><text>a</text>', 'rotate(30 5 5)')).toBe('<path d="M0 0H9V9Z" transform="rotate(30 5 5)"/>');
  });

  it('is the text of a shape that is nothing else', () => {
    expect(bodyCast('<text>a</text>', '')).toBe('<text>a</text>');
    expect(bodyCast('<text>a</text>', 'rotate(30 5 5)')).toBe('<g transform="rotate(30 5 5)"><text>a</text></g>');
  });
});
