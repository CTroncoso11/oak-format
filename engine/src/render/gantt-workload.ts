/* Gantt workload lane: one row per owner, counting their overlapping tasks in each period of the timeline. */
import { word } from './lang.js';
import type { ShapeColor } from '../types.js';
import { text } from '../svg.js';
import { measure } from '../text.js';
import { isWorkday, type Calendar } from './gantt-calendar.js';
import { CELL_PAD, ROW_H, SEC_H, STYLE, ellipsize, hueClass, periods, rect, xAt, type Resolved, type Scale } from './gantt-draw.js';
import { baseline } from './chart-common.js';

export const LOAD_TITLE = 'Carga por persona';
const CELL_INSET = 4;

export interface OwnerLoad {
  owner: string;
  tasks: Resolved[];
}

/** Owners of the non-milestone tasks, in order of first appearance. */
export function ownerLoads(tasks: readonly Resolved[]): OwnerLoad[] {
  const byOwner = new Map<string, Resolved[]>();
  for (const t of tasks) {
    const { owner, milestone } = t.task;
    if (owner === undefined || owner === '' || milestone) continue;
    const theirs = byOwner.get(owner);
    if (theirs) theirs.push(t);
    else byOwner.set(owner, [t]);
  }
  return [...byOwner].map(([owner, list]) => ({ owner, tasks: list }));
}

export const workloadHeight = (loads: readonly OwnerLoad[]): number => (loads.length === 0 ? 0 : SEC_H + loads.length * ROW_H);

const loadHue = (n: number): ShapeColor => (n >= 3 ? 'red' : n === 2 ? 'amber' : 'gray');

/** Tasks of an owner that overlap each period of the scale's unit; non-working days count none in the day scale. */
export function loadCounts(s: Scale, load: OwnerLoad, cal: Calendar): { from: number; to: number; n: number }[] {
  return periods(s.unit, s.from, s.to).map((p) => ({
    ...p,
    n: s.unit === 'day' && !isWorkday(p.from, cal) ? 0 : load.tasks.filter((t) => t.start < p.to && t.end > p.from).length,
  }));
}

/** The lane under the last section, wrapped in `<g class="g-load">`: not a oak-node, and its rows are not tasks. */
export function drawWorkload(s: Scale, top: number, loads: readonly OwnerLoad[], table: { x: number; nameW: number }, cal: Calendar): string {
  if (loads.length === 0) return '';
  const right = s.x0 + s.width;
  let out = rect('g-sec', table.x, top, right - table.x, SEC_H);
  out += text(table.x + CELL_PAD, baseline(top + SEC_H / 2, STYLE.zone), word(LOAD_TITLE), 't-zone');
  loads.forEach((load, i) => {
    const y = top + SEC_H + i * ROW_H;
    const yc = y + ROW_H / 2;
    if (i % 2 === 1) out += rect('g-row-alt', table.x, y, right - table.x, ROW_H);
    out += text(table.x + CELL_PAD + 8, baseline(yc, STYLE.lbl), ellipsize(load.owner, table.nameW - 2 * CELL_PAD - 8, STYLE.lbl), 't-lbl');
    for (const c of loadCounts(s, load, cal)) {
      if (c.n === 0) continue;
      const x1 = xAt(s, c.from) + 1;
      const w = xAt(s, c.to) - 1 - x1;
      if (w < 2) continue;
      const hue = hueClass(loadHue(c.n));
      out += rect(`g-load-cell${hue}`, x1, y + CELL_INSET, w, ROW_H - 2 * CELL_INSET, 2);
      const label = String(c.n);
      if (measure(label, STYLE.smBold) + 4 <= w) out += text(x1 + w / 2, baseline(yc, STYLE.smBold), label, `t-load${hue}`, 'middle');
    }
  });
  return `<g class="g-load">${out}</g>`;
}
