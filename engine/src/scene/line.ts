import type { ScenePoint } from './types.js';

/* The drawn lines as points. */

const COMMAND = /([MLQ])([^MLQ]*)/g;
const NUMBER = /-?[\d.]+(?:e-?\d+)?/g;
/** Pixels between two points of a corner. */
const CURVE_STEP = 4;
const CURVE_PARTS_MAX = 24;

const numbersIn = (text: string): number[] => (text.match(NUMBER) ?? []).map(Number);
const between = (a: number, b: number, part: number): number => a + (b - a) * part;
const round = (v: number): number => Math.round(v * 100) / 100 || 0;

export const distance = (a: ScenePoint, b: ScenePoint): number => Math.hypot(b.x - a.x, b.y - a.y);

function corner(from: ScenePoint, turn: ScenePoint, to: ScenePoint): ScenePoint[] {
  const parts = Math.min(CURVE_PARTS_MAX, Math.max(2, Math.ceil((distance(from, turn) + distance(turn, to)) / CURVE_STEP)));
  return Array.from({ length: parts }, (_, i) => {
    const s = (i + 1) / parts;
    return { x: round(between(between(from.x, turn.x, s), between(turn.x, to.x, s), s)), y: round(between(between(from.y, turn.y, s), between(turn.y, to.y, s), s)) };
  });
}

/** The points of a line as `roundedPathData` writes it, with its corners in short straight parts; none for another path. */
export function linePoints(d: string): ScenePoint[] {
  if (/[^MLQ\d\s.,e-]/.test(d)) return [];
  const points: ScenePoint[] = [];
  for (const [, command, written = ''] of d.matchAll(COMMAND)) {
    const [x = 0, y = 0, x2 = 0, y2 = 0] = numbersIn(written);
    const last = points.at(-1);
    if (command === 'Q' && last) points.push(...corner(last, { x, y }, { x: x2, y: y2 }));
    else points.push({ x, y });
  }
  return points;
}

export type Way = readonly (ScenePoint & { at: number })[];

/** The points with the part of the whole length at each one, from 0 to 1. */
export function wayOf(points: readonly ScenePoint[]): Way {
  const kept = points.filter((point, i) => i === 0 || distance(points[i - 1] ?? point, point) > 0);
  const [first] = kept;
  if (!first) return [];
  if (kept.length === 1) return [{ ...first, at: 0 }, { ...first, at: 1 }];
  const lengths = kept.map((point, i) => distance(kept[i - 1] ?? point, point));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  let gone = 0;
  return kept.map((point, i) => {
    gone += lengths[i] ?? 0;
    return { x: point.x, y: point.y, at: i === kept.length - 1 ? 1 : Math.round((gone / total) * 1e6) / 1e6 };
  });
}
