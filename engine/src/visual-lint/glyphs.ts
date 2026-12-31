import { FONT_STACK } from '../render/text-style.js';
import type { Point } from '../render/geometry.js';
import { measure } from '../text.js';
import type { Style } from './css.js';
import type { Region } from '../geometry.js';

/*
 * The ink of a text without a browser: how wide its letters are and how far they go up and down from the baseline. A browser measures
 * better (browser.ts), so what comes from here is told as estimated.
 */

/** How much of the size a letter goes over and under the baseline. */
const CAP = 0.73;
const SMALL = 0.53;
const UNDER = 0.21;
/** What a letter leaves free at each side, which is not ink. */
const BESIDE = 0.05;

const TALL = /[^acegmnopqrsuvwxyz\s.,:;·…_–—-]/;
const DEEP = /[gjpqyQ,;()[\]{}|@$ç]/;

export const familyOf = (style: Style): string => (style.get('font-family') ?? 'Lato').split(',')[0]?.replace(/["']/g, '').trim() ?? 'Lato';

const isMono = (family: string): boolean => /mono|consolas|courier/i.test(family);
const HAND = FONT_STACK.hand.split(',')[0]?.replace(/'/g, '');

export function lengthOfText(text: string, style: Style): number {
  const size = parseFloat(style.get('font-size') ?? '16');
  const spacing = style.get('letter-spacing') ?? '0';
  const letterSpacing = spacing.endsWith('em') ? parseFloat(spacing) : (parseFloat(spacing) || 0) / size;
  const weight = style.get('font-weight');
  const family = familyOf(style);
  const wide = family === HAND ? 1.14 : /georgia|serif/i.test(family) && !/sans/i.test(family) ? 1.03 : 1;
  return wide * measure(text, { size, weight: weight === 'bold' ? 700 : Number(weight) || 400, mono: isMono(family), letterSpacing, upper: style.get('text-transform') === 'uppercase' });
}

export function inkOf(text: string, style: Style, { x, y }: Point, width: number): Region {
  const size = parseFloat(style.get('font-size') ?? '16');
  const seen = style.get('text-transform') === 'uppercase' ? text.toUpperCase() : text;
  const [up, down] = [TALL.test(seen) ? CAP : SMALL, DEEP.test(seen) ? UNDER : 0.01];
  const lead = lengthOfText(/^\s*/.exec(text)?.[0] ?? '', style);
  const tail = lengthOfText(/\s*$/.exec(text)?.[0] ?? '', style);
  const beside = Math.min(size * BESIDE, Math.max(0, width - lead - tail) / 4);
  const [left, right] = [x + lead + beside, x + width - tail - beside];
  return [[{ x: left, y: y - size * up }, { x: right, y: y - size * up }, { x: right, y: y + size * down }, { x: left, y: y + size * down }]];
}
