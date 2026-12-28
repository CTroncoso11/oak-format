import type { PackagePalette } from '../model/four/types.js';
import { DARK_PAPER, average, isHexColor, tint, toHex, channels } from '../specs/color.js';
import { GRADIENT_ID, inkOn } from './gradient.js';

/* The palette of a package has two colours for each name. The drawing is made with the ones of a light page, and here each one takes the other one of a dark page: the theme says how much of it with `--oak-dark` (assets/theme.css). */

/** Where a colour is written, and never an id. */
const PAINTED = /(\s(?:style|fill|stroke|stop-color|flood-color)=")([^"]*)"/g;
const HEX = /#[\da-f]{6}(?![\da-f])/gi;
/** A colour that already has both, or one that may need the other. */
const MIXED_OR_HEX = /color-mix\(in srgb, \S+ var\(--oak-dark, 0%\), [^\s)]+\)|#[\da-f]{6}(?![\da-f])/gi;
const BOX = /<g\b[^>]*\sdata-ink="(?:light|dark)"[^>]*>/g;
const GRADIENT = new RegExp(`<linearGradient id="(${GRADIENT_ID}[^"]+)"[^>]*>(.*?)</linearGradient>`, 'gs');

/** One value in a light page and another in a dark one. */
export const inTheme = (light: string, dark: string): string => (light === dark ? light : `color-mix(in srgb, ${dark} var(--oak-dark, 0%), ${light})`);

/** The quiet tones that the theme has for each name of the palette (`--c-teal-soft`). */
const softOnLight = (hex: string): string => tint(hex, 0.92);
function softOnDark(hex: string): string {
  const paper = channels(DARK_PAPER);
  return toHex(channels(hex).map((v, i) => v * 0.2 + (paper[i] ?? v) * 0.8));
}

const usesName = (svg: string, name: string): boolean => new RegExp(`\\b(?:sh|gc)-${name}\\b|--c-${name}\\b`).test(svg);

/** The names of the palette that the theme draws by itself: free shapes, bars of a plan, flows of a sankey. */
const themeVars = (svg: string, palette: PackagePalette): string =>
  Object.entries(palette)
    .filter(([name]) => usesName(svg, name))
    .map(([name, [light, dark]]) => `--c-${name}:${inTheme(light, dark)};--c-${name}-soft:${inTheme(softOnLight(light), softOnDark(dark))}`)
    .join(';');

/** The colours of a palette with the ones that they are in a dark page. A drawing that moves uses it too (src/scene). */
export class Tones {
  private readonly dark: ReadonlyMap<string, string>;

  constructor(palette: PackagePalette = {}) {
    this.dark = new Map(Object.values(palette));
  }

  get isEmpty(): boolean {
    return this.dark.size === 0;
  }

  has = (color: string): boolean => this.dark.has(color.toLowerCase());

  /** The colour of a dark page; what is not of the palette stays. */
  darkOf = (color: string): string => this.dark.get(color.toLowerCase()) ?? color;

  /** The quiet tone of a colour of the palette, in both pages. */
  softOf = (color: string): string => inTheme(softOnLight(color), softOnDark(this.darkOf(color)));

  /** The colours written in a rule or in an attribute, with both. To do it twice changes nothing. */
  inRules = (css: string): string => (this.isEmpty ? css : css.replace(MIXED_OR_HEX, (color) => (isHexColor(color) ? inTheme(color, this.darkOf(color)) : color)));

  /** The same for each colour that the elements of a drawing have. */
  inDrawing = (svg: string): string => (this.isEmpty ? svg : svg.replace(PAINTED, (_all, start: string, value: string) => `${start}${this.inRules(value)}"`));
}

/** The tone of the text over a box: `light-dark` is light over the colour of a light page, and dark over the other one. */
function inkIn(box: string, tones: Tones, gradients: ReadonlyMap<string, string>): string {
  const ink = /\sdata-ink="(\w+)"/.exec(box)?.[1];
  const fill = /--nf:(?:(#[\da-f]{6})(?![\da-f])|url\(#([^)]+)\))/i.exec(box);
  const colors = fill?.[1] ? [fill[1]] : [...(gradients.get(fill?.[2] ?? '') ?? '').matchAll(HEX)].map(([hex]) => hex);
  const [from, to = from] = colors.map(tones.darkOf);
  if (from === undefined || to === undefined || !colors.some(tones.has)) return box;
  const onDark = inkOn(from === to ? from : average(from, to, DARK_PAPER));
  return onDark === ink ? box : box.replace(/(\sdata-ink=")\w+/, `$1${ink}-${onDark}`);
}

/** The drawing with both colours of each name of the palette; the same text for a file without a palette of its own. */
export function withPalette(svg: string, palette: PackagePalette = {}): string {
  const tones = new Tones(palette);
  if (tones.isEmpty) return svg;
  const gradients = new Map([...svg.matchAll(GRADIENT)].map(([, id = '', stops = '']) => [id, stops]));
  const vars = themeVars(svg, palette);
  const painted = tones.inDrawing(svg.replace(BOX, (box) => inkIn(box, tones, gradients)));
  return vars === '' ? painted : painted.replace(/^<svg\b/, `<svg style="${vars}"`);
}
