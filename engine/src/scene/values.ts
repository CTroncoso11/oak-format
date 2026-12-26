import { isHexColor } from '../specs/color.js';
import type { SceneValue } from './types.js';

/* What is seen between two values of a property. */

const round = (v: number): number => Math.round(v * 1e4) / 1e4 || 0;

const channels = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Between two colours; one of the theme is not known here, so the browser mixes it. */
function mixColors(from: string, to: string, part: number): string {
  const share = Math.min(1, Math.max(0, part));
  if (share === 0 || share === 1) return share === 0 ? from : to;
  if (!isHexColor(from) || !isHexColor(to)) return `color-mix(in srgb, ${from} ${round((1 - share) * 100)}%, ${to})`;
  const goal = channels(to);
  return `#${channels(from)
    .map((v, i) => Math.min(255, Math.max(0, Math.round(v + ((goal[i] ?? v) - v) * part))).toString(16).padStart(2, '0'))
    .join('')}`;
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
