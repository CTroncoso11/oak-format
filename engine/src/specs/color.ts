/* Colour helpers with no imports, shared by the schema, the renderer and the browser editor. */

/** `#rrggbb` or `#rrggbbaa`, or `#rgb` or `#rgba` for short. The ones with transparency are for backgrounds and borders. */
export const HEX_COLOR = /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

/** The ones that let nothing through. */
export const SOLID_HEX = /^#(?:[0-9a-fA-F]{3}[fF]?|[0-9a-fA-F]{6}(?:[fF]{2})?)$/;

/** The name a person gives to a colour or a style. */
export const LOOK_NAME = /^[a-z][a-z0-9-]{0,39}$/;

/** Hex of each palette name (`ShapeColorSchema`); the same hues as the markers in assets/defs.svg. */
export const PALETTE = {
  teal: '#0b4f59',
  green: '#3e8a2c',
  amber: '#b07d00',
  red: '#b23a48',
  gray: '#576b6e',
  blue: '#2f6db5',
} as const;
export type PaletteName = keyof typeof PALETTE;

export const isPaletteName = (v: unknown): v is PaletteName => typeof v === 'string' && Object.hasOwn(PALETTE, v);

export const isHexColor = (v: unknown): v is string => typeof v === 'string' && HEX_COLOR.test(v);

/** Whether a colour lets see what is under it. */
export const isSeeThrough = (v: unknown): boolean => isHexColor(v) && !SOLID_HEX.test(v);

/** `#abc` as `#aabbcc` and `#abc8` as `#aabbcc88`, without the last digits of a colour that lets nothing through; anything else stays. */
export function longHex(color: string): string {
  if (!isHexColor(color)) return color;
  const long = color.length < 7 ? color.replace(/[^#]/g, '$&$&') : color;
  return isSeeThrough(long) ? long : long.slice(0, 7);
}

/** The colour without its transparency, as `#rrggbb`. */
export const opaqueHex = (hex: string): string => longHex(hex).slice(0, 7);

/** How much a colour hides what is under it, from 0 to 1. */
export function alphaOf(hex: string): number {
  const long = longHex(hex);
  return long.length === 9 ? parseInt(long.slice(7), 16) / 255 : 1;
}

/** A colour as the person writes it: the palette, a hex colour or the name of a colour of the file. */
export const isWrittenColor = (v: unknown): v is string => isHexColor(v) || (typeof v === 'string' && LOOK_NAME.test(v));

/** The red, the green and the blue of a colour, from 0 to 255. */
export function channels(hex: string): [number, number, number] {
  const long = longHex(hex);
  const at = (i: number): number => parseInt(long.slice(i, i + 2), 16);
  return [at(1), at(3), at(5)];
}

/** From 0 to 255 each one. */
export const toHex = (c: readonly number[]): string => `#${c.map((v) => Math.min(255, Math.max(0, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;

/** The colour with this transparency in place of its own: `#rrggbb` when `alpha` is 1. */
export const withAlpha = (hex: string, alpha: number): string => longHex(toHex([...channels(hex), alpha * 255]));

/** The paper of the light theme, and the one of the dark theme. */
export const PAPER = '#ffffff';
export const DARK_PAPER = '#15120f';

/** The solid colour that is seen when `hex` is over `paper`. */
export function overPaper(hex: string, paper: string = PAPER): string {
  const alpha = alphaOf(hex);
  if (alpha === 1) return opaqueHex(hex);
  const under = channels(paper);
  return toHex(channels(hex).map((v, i) => v * alpha + (under[i] ?? v) * (1 - alpha)));
}

/** A colour for a style: `rgba(…)` when it has transparency, which more programs read than `#rrggbbaa`; anything else stays. */
export const cssColor = (color: string): string => (isSeeThrough(color) ? `rgba(${channels(color).join(', ')}, ${Math.round(alphaOf(color) * 1000) / 1000})` : color);

/** The colour mixed with white: `amount` 0 keeps it, 1 is white. */
export function tint(hex: string, amount: number): string {
  return toHex(channels(hex).map((v) => v + (255 - v) * amount));
}

/** The colour in the middle of two, as they are seen over the paper. */
export function average(a: string, b: string, paper: string = PAPER): string {
  const other = channels(overPaper(b, paper));
  return toHex(channels(overPaper(a, paper)).map((v, i) => (v + (other[i] ?? v)) / 2));
}

/** How much light a colour gives over the paper, from 0 to 1 (WCAG relative luminance). */
export function luminance(hex: string): number {
  const light = (v: number): number => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = channels(overPaper(hex));
  return 0.2126 * light(r) + 0.7152 * light(g) + 0.0722 * light(b);
}

/** True when white text reads better than dark text on this colour over the paper. */
export const isDark = (hex: string): boolean => luminance(hex) < 0.28;
