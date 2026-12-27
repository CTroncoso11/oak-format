/* Colour helpers with no imports, shared by the schema, the renderer and the browser editor. */

/** `#rrggbb`, or `#rgb` for short. */
export const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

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

/** `#abc` as `#aabbcc`; anything else stays. */
export const longHex = (color: string): string => (color.length === 4 && isHexColor(color) ? color.replace(/[^#]/g, '$&$&') : color);

/** A colour as the person writes it: the palette, `#rrggbb` or the name of a colour of the file. */
export const isWrittenColor = (v: unknown): v is string => isHexColor(v) || (typeof v === 'string' && LOOK_NAME.test(v));

/** The red, the green and the blue of a colour, from 0 to 255. */
export function channels(hex: string): [number, number, number] {
  const long = longHex(hex);
  const at = (i: number): number => parseInt(long.slice(i, i + 2), 16);
  return [at(1), at(3), at(5)];
}

const toHex = (c: number[]): string => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

/** The colour mixed with white: `amount` 0 keeps it, 1 is white. */
export function tint(hex: string, amount: number): string {
  return toHex(channels(hex).map((v) => v + (255 - v) * amount));
}

/** The colour in the middle of two. */
export function average(a: string, b: string): string {
  const other = channels(b);
  return toHex(channels(a).map((v, i) => (v + (other[i] ?? v)) / 2));
}

/** True when white text reads better than dark text on this colour (WCAG relative luminance). */
export function isDark(hex: string): boolean {
  const [r, g, b] = channels(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.28;
}
