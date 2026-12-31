/* Opt-in gantt layers: holidays, markers, section summaries and their legend items. */
import type { GanttMarker, GanttSection } from '../types.js';
import { dataBox, text, type LegendItem } from '../svg.js';
import { measure } from '../text.js';
import { parseDay, type Calendar } from './gantt-calendar.js';
import { SEC_H, STYLE, dateAttrs, dayMidX, hueClass, overlaps, rect, vline, xAt, type BarGeom, type Scale, type Span, type TaskRow } from './gantt-draw.js';
import { baseline } from './chart-common.js';
import { maxOf, minOf } from './extremes.js';

const LANE_H = 15;
const LANE_PAD = 3;

/** Thin bands on the plan's holidays when the scale is coarser than days (day scale shades them with the weekends). */
export function holidayBands(s: Scale, y1: number, y2: number, cal: Calendar): string {
  if (s.unit === 'day') return '';
  let out = '';
  for (const day of [...cal.holidays].sort((a, b) => a - b)) {
    if (day < s.from || day >= s.to) continue;
    const x = xAt(s, day);
    out += rect('g-holiday', x, y1, Math.max(2, xAt(s, day + 1) - x), y2 - y1);
  }
  return out;
}

export const holidaysInRange = (s: Scale, cal: Calendar): boolean => [...cal.holidays].some((d) => d >= s.from && d < s.to);

interface PlacedMarker {
  index: number;
  marker: GanttMarker;
  day: number;
  x: number;
  labelX: number;
  labelW: number;
  lane: number;
}

export interface MarkerPlan {
  items: PlacedMarker[];
  /** Height of the strip above the first section that holds the labels (0 without markers). */
  height: number;
}

/** Days the timeline must cover so every marker shows. */
export const markerDays = (markers: readonly GanttMarker[]): number[] => markers.map((m) => parseDay(m.date));

/** Puts each marker label right of its line (left when it would leave the timeline), in the first lane where it does not touch another. */
export function planMarkers(markers: readonly GanttMarker[], s: Scale): MarkerPlan {
  const right = s.x0 + s.width;
  const lanes: Span[][] = [];
  const items: PlacedMarker[] = [];
  markers.forEach((marker, index) => {
    const day = parseDay(marker.date);
    if (day < s.from || day >= s.to) return;
    const x = dayMidX(s, day);
    const w = measure(marker.label, STYLE.today);
    const labelX = x + 4 + w <= right - 2 ? x + 4 : Math.max(s.x0 + 2, x - 4 - w);
    const span = { from: labelX - 4, to: labelX + w + 4 };
    let lane = lanes.findIndex((spans) => !spans.some((b) => overlaps(span, b)));
    if (lane < 0) lane = lanes.push([]) - 1;
    lanes[lane]?.push(span);
    items.push({ index, marker, day, x, labelX, labelW: w, lane });
  });
  return { items, height: lanes.length === 0 ? 0 : lanes.length * LANE_H + LANE_PAD };
}

/** Half width of the transparent strip around a marker line that makes it easy to grab. */
const HIT = 5;

export function drawMarkers(plan: MarkerPlan, s: Scale, top: number, bottom: number): string {
  return plan.items
    .map(({ index, marker, day, x, labelX, labelW, lane }) => {
      const hue = hueClass(marker.color);
      const yc = top + LANE_PAD + lane * LANE_H + LANE_H / 2;
      const y1 = yc - LANE_H / 2;
      const left = Math.min(x - HIT, labelX - 2);
      const box = dataBox({ x: left, y: y1, width: Math.max(x + HIT, labelX + labelW + 2) - left, height: bottom - y1 });
      return (
        `<g class="oak-node g-mark" data-path="markers.${index}" ${box} ${dateAttrs(s, day, day)}>` +
        rect('g-hit', x - HIT, y1, 2 * HIT, bottom - y1) +
        rect('g-hit', labelX - 2, y1, labelW + 4, LANE_H) +
        vline(`g-marker${hue}`, x, y1 + 1, bottom) +
        text(labelX, baseline(yc, STYLE.today), marker.label, `t-marker${hue}`) +
        '</g>'
      );
    })
    .join('');
}

const SUM_H = 9;

/** Extent of a section's summary bracket, from its first start to its last end; also where arrows to a collapsed section end. */
export function summaryGeom(s: Scale, sectionY: number, rows: TaskRow[]): BarGeom {
  const left = summaryLeft(s, rows);
  const right = Math.max(left + 2, xAt(s, maxOf(rows.map((t) => Math.max(t.res.start, t.res.end)))));
  return { left, right, yc: sectionY + SEC_H / 2 - 3 + SUM_H / 2, half: SUM_H / 2, milestone: false };
}

/** Bracket on a section row from its first start to its last end, in the section's hue. */
export function drawSummary(s: Scale, sectionY: number, path: string, rows: TaskRow[], section: GanttSection): string {
  if (rows.length === 0) return '';
  const { left, right, yc } = summaryGeom(s, sectionY, rows);
  const top = yc - SUM_H / 2;
  const d =
    right - left >= 12
      ? `M${left} ${top}H${right}V${top + SUM_H}L${right - 4} ${top + 5}H${left + 4}L${left} ${top + SUM_H}Z`
      : `M${left} ${top}H${right}V${top + 5}H${left}Z`;
  const first = minOf(rows.map((t) => t.res.start));
  const last = maxOf(rows.map((t) => (t.res.task.milestone ? t.res.start - 1 : t.res.end - 1)));
  const box = dataBox({ x: left, y: top, width: right - left, height: SUM_H });
  return `<g class="oak-node g-summary${hueClass(section.color)}" data-path="${path}" ${box} ${dateAttrs(s, first, Math.max(first, last))}><path class="g-sum" d="${d}"/></g>`;
}

/** Where the summary of a section starts, to keep its title clear of it. */
export const summaryLeft = (s: Scale, rows: TaskRow[]): number => (rows.length === 0 ? s.x0 + s.width : xAt(s, minOf(rows.map((t) => t.res.start))));

const swatch = (inner: string): string => `<svg viewBox="0 0 36 12">${inner}</svg>`;

/** Legend items of the overlays: one per colored section (`hues`), then the critical path, holidays and baseline (`marks`). */
export function overlayLegend(opts: { sections: readonly GanttSection[]; critical: boolean; holidays: boolean; baseline: boolean }): { hues: LegendItem[]; marks: LegendItem[] } {
  const hues: LegendItem[] = opts.sections.flatMap((sec) =>
    sec.color ? [{ html: swatch(`<g class="${hueClass(sec.color).trim()}"><rect class="g-planned" x="2" y="1" width="30" height="10" rx="2"/></g>`), label: sec.title }] : [],
  );
  const marks: LegendItem[] = [];
  if (opts.critical) {
    marks.push({ html: swatch('<rect class="g-planned" x="5" y="3.5" width="26" height="5" rx="1"/><rect class="g-crit" x="2.5" y="1" width="31" height="10" rx="2"/>'), label: 'Ruta crítica' });
  }
  if (opts.holidays) marks.push({ html: swatch('<rect class="g-holiday" x="14" y="0" width="8" height="12"/>'), label: 'Feriado' });
  if (opts.baseline) {
    marks.push({ html: swatch('<rect class="g-planned" x="2" y="1" width="30" height="6" rx="1"/><rect class="g-base-bar" x="2" y="8.5" width="22" height="3" rx="1"/><rect class="g-slip-bar" x="24" y="8.5" width="8" height="3" rx="1"/>'), label: 'Línea base' });
  }
  return { hues, marks };
}
