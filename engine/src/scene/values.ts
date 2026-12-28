import { alphaOf, channels, isHexColor, toHex, withAlpha } from '../specs/color.js';
import type { SceneValue } from './types.js';

/* What is seen between two values of a property. */

const round = (v: number): number => Math.round(v * 1e4) / 1e4 || 0;
export const hundredths = (v: number): number => Math.round(v * 100) / 100 || 0;

const between = (from: number, to: number, part: number): number => from + (to - from) * part;

/** Between two colours; one of the theme is not known here, so the browser mixes it. */
function mixColors(from: string, to: string, part: number): string {
  const share = Math.min(1, Math.max(0, part));
  if (share === 0 || share === 1) return share === 0 ? from : to;
  if (!isHexColor(from) || !isHexColor(to)) return `color-mix(in srgb, ${from} ${round((1 - share) * 100)}%, ${to})`;
  const [before, after] = [alphaOf(from), alphaOf(to)];
  const alpha = between(before, after, part);
  // As the browser does it: a colour counts as much as it hides.
  const goal = channels(to);
  const mixed = channels(from).map((v, i) => (alpha > 0 ? between(v * before, (goal[i] ?? v) * after, part) / alpha : v));
  return withAlpha(toHex(mixed), alpha);
}

/** The value seen when `part` of the change has been done; a number goes past its ends as the curve does. */
export function mix(from: SceneValue, to: SceneValue, part: number): SceneValue {
  if (sameValue(from, to)) return from;
  if (typeof from === 'number' && typeof to === 'number') return round(from + (to - from) * part);
  if (typeof from === 'string' && typeof to === 'string' && isColor(from) && isColor(to)) return mixColors(from, to, part);
  return part < 0.5 ? from : to;
}

const isColor = (v: string): boolean => v !== '' && v !== 'none';

export const sameValue = (a: SceneValue, b: SceneValue): boolean => a === b || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i]));
