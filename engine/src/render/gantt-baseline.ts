/* Gantt baseline: the agreed dates of each task as a thin track under its bar, with the slip in working days. */
import type { GanttBaseline } from '../types.js';
import { esc, text } from '../svg.js';
import { measure } from '../text.js';
import { blockersAt, type BlockerIndex } from './gantt-bars.js';
import { countDays, parseDay, type Calendar } from './gantt-calendar.js';
import { ROW_H, STYLE, barGeom, diamond, rect, sideSpot, xAt, type BarGeom, type Scale, type Span, type TaskRow } from './gantt-draw.js';
import { baseline } from './chart-common.js';

/** How much higher the bars sit when a baseline is drawn, to free the bottom of each row for its track. */
export const BASE_LIFT = 3;
const TRACK_H = 3;
const TRACK_MID = ROW_H - 2.5;
const MS_R = 3;

/** A baseline entry as day numbers: `end` is the day after its last day, like a resolved task. */
export interface BaseDays {
  start: number;
  end: number;
}

/** The baseline entries whose id is a task of the plan; the others are ignored. */
export function baselineDays(baselineSpec: Readonly<Record<string, GanttBaseline>> | undefined, ids: ReadonlySet<string>): Map<string, BaseDays> {
  const out = new Map<string, BaseDays>();
  for (const [id, b] of Object.entries(baselineSpec ?? {})) {
    if (!ids.has(id)) continue;
    const start = parseDay(b.start);
    out.set(id, { start, end: Math.max(start, parseDay(b.end)) + 1 });
  }
  return out;
}

/** Days the timeline must cover so every baseline shows. */
export const baselineRange = (days: ReadonlyMap<string, BaseDays>): number[] => [...days.values()].flatMap((d) => [d.start, d.end - 1]);

/** Working days between the agreed end and the current one: positive when late. */
export function slipDays(row: TaskRow, base: BaseDays, cal: Calendar): number {
  const current = row.res.task.milestone ? row.res.start : row.res.end;
  return current >= base.end ? countDays(base.end, current, cal) : -countDays(current, base.end, cal);
}

function slipLabel(s: Scale, g: BarGeom, slip: number, blockers: Span[]): string {
  if (slip === 0) return '';
  const content = slip > 0 ? `+${slip}d` : `−${-slip}d`;
  const spot = sideSpot(s, g, measure(content, STYLE.slip), blockers);
  return spot ? text(spot.from, baseline(g.yc, STYLE.slip), content, slip > 0 ? 't-slip' : 't-gain') : '';
}

/**
 * One `<g class="g-base" data-task="id">` per visible task with a baseline, outside the task's own group: the agreed span as a gray
 * track (a hollow diamond for a milestone), the late part of the bar in red and `+Nd` / `−Nd` beside it.
 */
export function drawBaselines(s: Scale, rows: readonly TaskRow[], days: ReadonlyMap<string, BaseDays>, cal: Calendar, deps: BlockerIndex): string {
  let out = '';
  for (const row of rows) {
    const base = days.get(row.res.task.id);
    if (!base) continue;
    const bar = barGeom(s, row);
    const yc = row.y + TRACK_MID;
    const top = yc - TRACK_H / 2;
    let inner: string;
    let g: BarGeom;
    if (row.res.task.milestone) {
      const cx = xAt(s, base.end);
      inner = diamond('g-base-ms', cx, yc, MS_R);
      g = { left: Math.min(cx - MS_R, bar.left), right: Math.max(cx + MS_R, bar.right), yc, half: MS_R, milestone: false };
    } else {
      const left = xAt(s, base.start);
      const right = Math.max(left + 2, xAt(s, base.end));
      inner = rect('g-base-bar', left, top, right - left, TRACK_H, 1);
      if (row.res.end > base.end) {
        const from = Math.max(xAt(s, base.end), bar.left);
        inner += rect('g-slip-bar', from, top, Math.max(2, bar.right - from), TRACK_H, 1);
      }
      g = { left: Math.min(left, bar.left), right: Math.max(right, bar.right), yc, half: TRACK_H / 2, milestone: false };
    }
    inner += slipLabel(s, g, slipDays(row, base, cal), blockersAt(deps, yc));
    out += `<g class="g-base" data-task="${esc(row.res.task.id)}">${inner}</g>`;
  }
  return out;
}
