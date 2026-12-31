import type { GanttSpec } from '../types.js';

/* How many columns the time of a plan takes, and how wide they are. Without imports of the drawing: the reader asks it too. */

/** The width that the time of a plan aims for. */
export const TARGET_W = 810;
export type Unit = 'day' | 'week' | 'month';

/** Days or weeks have a least width: more columns than these give a drawing that nobody can open, so it goes by months. */
const MOST_COLUMNS = 40_000;

export const snap2 = (v: number): number => Math.round(v / 2) * 2;

/** `span`: the days of the plan. */
export function unitOf(scale: GanttSpec['scale'], span: number): Unit {
  const asked: Unit = scale !== 'auto' ? scale : span <= 45 ? 'day' : span <= 200 ? 'week' : 'month';
  return asked !== 'month' && span / (asked === 'day' ? 1 : 7) > MOST_COLUMNS ? 'month' : asked;
}

export function pixelsPerDay(unit: Unit, days: number): number {
  if (unit === 'day') return Math.max(2, snap2(TARGET_W / days));
  if (unit === 'week') return Math.max(4, snap2(TARGET_W / (days / 7))) / 7;
  return TARGET_W / days;
}
