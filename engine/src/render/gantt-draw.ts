/* Gantt geometry and drawing primitives shared by the renderer and its overlays. */
import type { GanttTask, ShapeColor } from '../types.js';
import { path, r, text } from '../svg.js';
import { dayOf, isoDay, ymd } from './gantt-calendar.js';
import { measure, type TextStyle } from '../text.js';
import type { Resolved as ResolvedDates } from './gantt-calendar.js';

export const PAD = 10;
export const ROW_H = 26;
export const SEC_H = 24;
export const HDR_TOP = 20;
export const HDR_BOT = 18;
export const BAR_H = 14;
export const MS_R = 6;
export const TARGET_W = 810;
export const CELL_PAD = 8;
export const LABEL_GAP = 6;
export const ARROW_LEG = 12;

export const STYLE = {
  lbl: { size: 11.5 },
  sm: { size: 9.5 },
  smBold: { size: 9.5, weight: 600 },
  mono: { size: 9.5, mono: true },
  zone: { size: 10, weight: 600, letterSpacing: 0.12, upper: true },
  today: { size: 9, weight: 700 },
  slip: { size: 8.5, weight: 700 },
} satisfies Record<string, TextStyle>;

export type Unit = 'day' | 'week' | 'month';
export type PeriodKind = Unit | 'quarter' | 'year';
export type Resolved = ResolvedDates<GanttTask>;

export interface Scale {
  unit: Unit;
  top: PeriodKind;
  from: number;
  to: number;
  ppd: number;
  x0: number;
  width: number;
}

export interface TaskRow {
  res: Resolved;
  y: number;
  alt: boolean;
  path: string;
  /** Middle of the bar: the row's middle, or a little higher when a baseline is drawn under the bars. */
  yc: number;
  /** The task's own color, else its section's. */
  color: ShapeColor | undefined;
  critical: boolean;
}

export interface Span {
  from: number;
  to: number;
}

export interface BarGeom {
  left: number;
  right: number;
  yc: number;
  /** Half the drawn height. */
  half: number;
  milestone: boolean;
}

/** Where an arrow may start or end: a bar, plus the band of the row it sits in. */
export interface DepEnd {
  g: BarGeom;
  top: number;
  bottom: number;
}

export interface Period {
  from: number;
  to: number;
}

export const snap2 = (v: number): number => Math.round(v / 2) * 2;
export const ceil2 = (v: number): number => Math.ceil(v / 2) * 2;
export const baseline = (yc: number, style: TextStyle): number => yc + style.size * 0.35;

export const xAt = (s: Scale, day: number): number => s.x0 + snap2((day - s.from) * s.ppd);
/** Middle of a day: where the "Hoy" line and the markers stand. */
export const dayMidX = (s: Scale, day: number): number => s.x0 + snap2((day + 0.5 - s.from) * s.ppd);

/** Drawn dates (first and last day) and SVG units per day, for the panel's drag gestures. */
export const dateAttrs = (s: Scale, first: number, last: number): string =>
  `data-start="${isoDay(first)}" data-end="${isoDay(last)}" data-day="${Math.round(s.ppd * 1000) / 1000}"`;

/** Classes that give an element a hue from the ShapeColor palette (see assets/types/gantt.css). */
export const hueClass = (color: ShapeColor | undefined): string => (color ? ` gc gc-${color}` : '');

export function ellipsize(value: string, max: number, style: TextStyle): string {
  if (measure(value, style) <= max) return value;
  let out = value;
  while (out.length > 1 && measure(`${out}…`, style) > max) out = out.slice(0, -1);
  return `${out.trimEnd()}…`;
}

export const rect = (cls: string, x: number, y: number, w: number, h: number, rx = 0): string =>
  `<rect class="${cls}" x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}"${rx ? ` rx="${rx}"` : ''}/>`;

export const vline = (cls: string, x: number, y1: number, y2: number): string => path([{ x, y: y1 }, { x, y: y2 }], cls);
export const hline = (cls: string, x1: number, x2: number, y: number): string => path([{ x: x1, y }, { x: x2, y }], cls);

export const diamond = (cls: string, cx: number, cy: number, rad: number): string =>
  `<path class="${cls}" d="M${r(cx)} ${r(cy - rad)}L${r(cx + rad)} ${r(cy)}L${r(cx)} ${r(cy + rad)}L${r(cx - rad)} ${r(cy)}Z"/>`;

export function barGeom(s: Scale, row: TaskRow): BarGeom {
  const { yc } = row;
  if (row.res.task.milestone) {
    const cx = xAt(s, row.res.start);
    return { left: cx - MS_R, right: cx + MS_R, yc, half: MS_R, milestone: true };
  }
  const left = xAt(s, row.res.start);
  return { left, right: Math.max(left + 2, xAt(s, row.res.end)), yc, half: BAR_H / 2, milestone: false };
}

export const rowEnd = (s: Scale, row: TaskRow): DepEnd => ({ g: barGeom(s, row), top: row.y, bottom: row.y + ROW_H });

/* ---------- Calendar periods ---------- */

export function startOf(kind: PeriodKind, day: number): number {
  const { y, m, dow } = ymd(day);
  switch (kind) {
    case 'day':
      return day;
    case 'week':
      return day - dow;
    case 'month':
      return dayOf(y, m);
    case 'quarter':
      return dayOf(y, m - (m % 3));
    case 'year':
      return dayOf(y, 0);
  }
}

export function nextOf(kind: PeriodKind, day: number): number {
  const { y, m } = ymd(day);
  switch (kind) {
    case 'day':
      return day + 1;
    case 'week':
      return day + 7;
    case 'month':
      return dayOf(y, m + 1);
    case 'quarter':
      return dayOf(y, m + 3);
    case 'year':
      return dayOf(y + 1, 0);
  }
}

/** The periods of a kind that cover [from, to), clipped to it. */
export function periods(kind: PeriodKind, from: number, to: number): Period[] {
  const out: Period[] = [];
  for (let d = startOf(kind, from); d < to; d = nextOf(kind, d)) {
    out.push({ from: Math.max(d, from), to: Math.min(nextOf(kind, d), to) });
  }
  return out;
}

export const overlaps = (a: Span, b: Span | undefined): boolean => b !== undefined && a.from < b.to && b.from < a.to;

/** Text beside a bar: right of it past the blockers, else left of it; `''` when neither side has room. */
export function sideLabel(s: Scale, g: BarGeom, content: string, style: TextStyle, cls: string, blockers: Span[]): string {
  const spot = sideSpot(s, g, measure(content, style), blockers);
  return spot ? text(spot.from, baseline(g.yc, style), content, cls) : '';
}

/** Where a text of width `w` fits beside a bar, as in sideLabel. */
export function sideSpot(s: Scale, g: BarGeom, w: number, blockers: Span[]): Span | undefined {
  const hit = (x: number): Span | undefined => blockers.find((b) => overlaps({ from: x - 2, to: x + w + 2 }, b));
  let x = g.right + LABEL_GAP;
  for (let b = hit(x); b; b = hit(x)) x = b.to + LABEL_GAP;
  if (x + w <= s.x0 + s.width - 4) return { from: x, to: x + w };
  let left = g.left - LABEL_GAP - w;
  for (let b = hit(left); b; b = hit(left)) left = b.from - LABEL_GAP - w;
  if (left >= s.x0 + 4) return { from: left, to: left + w };
  return undefined;
}
