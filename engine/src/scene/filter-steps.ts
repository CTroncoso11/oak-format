import { BLUR_STEPS } from '../model/limits.js';
import { center, r } from '../render/geometry.js';
import { BLUR_REACH } from '../render/shadow.js';
import { easeAt } from './easing.js';
import type { Move } from './moves.js';
import type { ScenePiece } from './types.js';
import { mix } from './values.js';

/* CSS cannot change the blur of a filter little by little inside an SVG, so it goes by steps between filters. */

/** The fewest pixels between two steps. */
const STEP = 0.5;
/** How many times a stretch is looked at to find where its blur changes. */
const LOOKS = 48;
const EDGE = 8;

export const numberOf = (value: unknown): number => (typeof value === 'number' ? value : 0);
export const mostOf = (move: Move | undefined, still: unknown = 0): number =>
  Math.max(Math.abs(numberOf(still)), ...(move?.points ?? []).map(({ value }) => Math.abs(numberOf(value))));

/** The place where a filter or a mask of a piece works, with its turn, what a blur adds and how far the shadow goes. */
export function roomOf({ box }: ScenePiece, blur: number, away = 0): string {
  const c = center(box);
  const half = Math.hypot(box.width, box.height) / 2 + blur * BLUR_REACH + away + EDGE;
  return `x="${r(c.x - half)}" y="${r(c.y - half)}" width="${r(half * 2)}" height="${r(half * 2)}"`;
}

/** The declaration of each blur up to `most`. `idOf` gives the filter of a step, and is asked once for each one. */
export function filterSteps(most: number, idOf: (blur: number) => string): (blur: number) => string {
  const step = Math.max(STEP, most / BLUR_STEPS);
  const known = new Map<number, string>();
  return (blur) => {
    const level = Math.round(Math.max(0, blur) / step);
    if (level === 0) return 'filter:none';
    const id = known.get(level) ?? idOf(level * step);
    known.set(level, id);
    return `filter:url(#${id})`;
  };
}

type Step = { atMs: number; value: string; ease: 'jump' };

/** A blur as changes at once, one for each step that it goes through. */
export function steppedMove({ points, totalMs }: Move, filterOf: (blur: number) => string): { points: Step[]; totalMs: number } {
  const out: Step[] = [];
  const add = (atMs: number, blur: number): void => {
    const value = filterOf(blur);
    if (out.at(-1)?.value !== value) out.push({ atMs, value, ease: 'jump' });
  };
  points.forEach(({ atMs, value, ease = 'smooth' }, i) => {
    const before = points[i - 1];
    if (before && ease !== 'jump' && before.value !== value) {
      for (let k = 1; k < LOOKS; k++) add(before.atMs + ((atMs - before.atMs) * k) / LOOKS, numberOf(mix(before.value, value, easeAt(ease, k / LOOKS))));
    }
    add(atMs, numberOf(value));
  });
  return { points: out, totalMs };
}
