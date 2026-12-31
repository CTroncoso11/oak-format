/* Gantt bars, milestones and dependency arrows. */
import type { GanttTaskStatus } from '../types.js';
import { dataBox, esc, text, type Point } from '../svg.js';
import { measure, type TextStyle } from '../text.js';
import {
  ARROW_LEG,
  BAR_H,
  MS_R,
  STYLE,
  barGeom,
  dateAttrs,
  diamond,
  ellipsize,
  hueClass,
  rect,
  sideLabel,
  sideSpot,
  type BarGeom,
  type DepEnd,
  type Scale,
  type Span,
  type TaskRow,
} from './gantt-draw.js';
import { baseline } from './chart-common.js';
import { maxOf, minOf } from './extremes.js';

export const BAR_CLASS: Record<GanttTaskStatus, string> = {
  planned: 'g-planned',
  active: 'g-active',
  done: 'g-done',
  prop: 'g-prop',
  risk: 'g-risk',
};

const SOLID: ReadonlySet<GanttTaskStatus> = new Set(['planned', 'done', 'risk']);
const CRIT_GAP = 2.5;

/** How far from the middle of a row an arrow still gets in the way of its texts. */
const REACH = 6;
const BAND = 32;
/** An arrow down the whole plan is in every band: with more of them than these, long arrows would take too much memory. */
const MOST_BANDS = 256;

interface Blocker {
  top: number;
  bottom: number;
  span: Span;
}

/** The straight parts of the arrows by bands of height, so that each row looks only at those near it. */
export interface BlockerIndex {
  band: number;
  bands: ReadonlyMap<number, readonly Blocker[]>;
}

export function indexBlockers(deps: readonly Point[][]): BlockerIndex {
  const parts: Blocker[] = [];
  for (const pts of deps) {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      if (!a || !b || (a.x !== b.x && a.y !== b.y)) continue;
      const span = a.x === b.x ? { from: a.x - 1, to: a.x + 1 } : { from: Math.min(a.x, b.x), to: Math.max(a.x, b.x) };
      parts.push({ top: Math.min(a.y, b.y), bottom: Math.max(a.y, b.y), span });
    }
  }
  const height = maxOf(parts.map((p) => p.bottom), 0) - minOf(parts.map((p) => p.top), 0);
  const band = Math.max(BAND, Math.ceil(height / MOST_BANDS));
  const bands = new Map<number, Blocker[]>();
  for (const part of parts) {
    const last = Math.floor((part.bottom + REACH) / band);
    for (let k = Math.floor((part.top - REACH) / band); k <= last; k++) {
      const there = bands.get(k);
      if (there) there.push(part);
      else bands.set(k, [part]);
    }
  }
  return { band, bands };
}

/** What the arrows take of the row with its middle at `yc`, in the order of the arrows. */
export const blockersAt = ({ band, bands }: BlockerIndex, yc: number): Span[] =>
  (bands.get(Math.floor(yc / band)) ?? []).flatMap(({ top, bottom, span }) => (top <= yc + REACH && bottom >= yc - REACH ? [span] : []));

/** A text beside a bar, shortened with "…" when only part of it fits. */
function besideBar(s: Scale, g: BarGeom, content: string, style: TextStyle, blockers: Span[]): { x: number; content: string } | undefined {
  const spot = sideSpot(s, g, measure(content, style), blockers);
  if (spot) return { x: spot.from, content };
  const room = sideSpot(s, g, measure('Mm…', style), blockers);
  if (!room) return undefined;
  if (room.from > g.right) {
    const limit = Math.min(s.x0 + s.width - 4, ...blockers.filter((b) => b.from >= room.from).map((b) => b.from - 2));
    return { x: room.from, content: ellipsize(content, limit - room.from, style) };
  }
  const limit = Math.max(s.x0 + 4, ...blockers.filter((b) => b.to <= room.to).map((b) => b.to + 2));
  const short = ellipsize(content, room.to - limit, style);
  return { x: room.to - measure(short, style), content: short };
}

/** Text of a bar drawn inside it: white on solid fills, ink on light ones. Only the planned bar without a colour is as dark in the dark theme. */
const insideClass = (status: GanttTaskStatus, colored: boolean): string =>
  !SOLID.has(status) || (colored && status === 'done') ? 't-sm t-ink' : colored || status !== 'planned' ? 't-sm t-white g-on-bright' : 't-sm t-white';

/** How a task is dressed beyond its status: hue, critical outline and the text on its bar. */
export interface BarLook {
  text: string | undefined;
  critical: boolean;
}

export function drawTask(s: Scale, row: TaskRow, blockers: Span[], look: BarLook): string {
  const { task } = row.res;
  const g = barGeom(s, row);
  const colored = row.color !== undefined;
  if (g.milestone) {
    const cx = (g.left + g.right) / 2;
    const halo = look.critical ? diamond('g-crit', cx, g.yc, MS_R + CRIT_GAP + 1) : '';
    return diamond(task.status === 'prop' ? 'g-ms-prop' : 'g-ms', cx, g.yc, MS_R) + halo + sideLabel(s, g, task.name, STYLE.sm, 't-sm', blockers);
  }

  const y = g.yc - BAR_H / 2;
  const w = g.right - g.left;
  let out = rect(BAR_CLASS[task.status], g.left, y, w, BAR_H, 2);
  if (colored && task.status === 'risk') out += rect('g-hatch', g.left, y, w, BAR_H, 2);
  const progress = task.progress ?? (task.status === 'active' ? 0 : undefined);
  if (task.status === 'active' && progress !== undefined && progress > 0) {
    out += rect('g-active-fill', g.left + 2, y + 2, Math.max(2, (w - 4) * (progress / 100)), BAR_H - 4, 1);
  }
  if (look.critical) out += rect('g-crit', g.left - CRIT_GAP, y - CRIT_GAP, w + 2 * CRIT_GAP, BAR_H + 2 * CRIT_GAP, 3);

  const hidden = progress === undefined || (task.status === 'done' && progress === 100) || (task.status !== 'active' && progress === 0);
  const label = hidden ? undefined : `${Math.round(progress)} %`;
  const labelW = label === undefined ? 0 : measure(label, STYLE.sm);
  const labelInside = label !== undefined && labelW + 8 <= w && (SOLID.has(task.status) || task.status === 'prop');
  const labelCls = SOLID.has(task.status) ? insideClass(task.status, colored) : 't-sm';
  const textInside = look.text !== undefined && measure(look.text, STYLE.sm) + 8 + (label === undefined ? 0 : labelW + 8) <= w && (label === undefined || labelInside);

  if (look.text !== undefined && textInside) {
    out += text(g.left + 4, baseline(g.yc, STYLE.sm), look.text, insideClass(task.status, colored));
    return label === undefined ? out : out + text(g.right - 4, baseline(g.yc, STYLE.sm), label, labelCls, 'end');
  }

  let used = blockers;
  if (label !== undefined) {
    if (labelInside) out += text(g.left + w / 2, baseline(g.yc, STYLE.sm), label, labelCls, 'middle');
    else {
      const spot = sideSpot(s, g, labelW, blockers);
      if (spot) {
        out += text(spot.from, baseline(g.yc, STYLE.sm), label, 't-sm');
        used = [...blockers, spot];
      }
    }
  }
  if (look.text === undefined) return out;
  const beside = besideBar(s, g, look.text, STYLE.sm, used);
  return beside ? out + text(beside.x, baseline(g.yc, STYLE.sm), beside.content, 't-sm t-ink') : out;
}

/** Selectable group of a bar or diamond: box = its extent, plus the drawn dates and SVG units per day for drag gestures. */
export function taskGroup(s: Scale, row: TaskRow, inner: string): string {
  const g = barGeom(s, row);
  const { task, start, end } = row.res;
  const box = dataBox({ x: g.left, y: g.yc - g.half, width: g.right - g.left, height: g.half * 2 });
  const first = task.milestone ? start - 1 : start;
  return `<g class="oak-node${hueClass(row.color)}" data-id="${esc(task.id)}" data-path="${row.path}" ${box} ${dateAttrs(s, first, Math.max(first, end - 1))}${task.milestone ? ' data-ms="1"' : ''}>${inner}</g>`;
}

export function dependencyPoints(pred: DepEnd, succ: DepEnd): Point[] {
  const p = pred.g;
  const q = succ.g;
  const down = succ.top > pred.top;
  const downX = p.milestone ? (p.left + p.right) / 2 : p.right - Math.min(4, (p.right - p.left) / 2);
  const bottom = p.yc + p.half;
  const target = q.left - 1;

  if (q.milestone && down && !p.milestone) {
    const cx = (q.left + q.right) / 2;
    if (cx >= p.left + 2 && cx <= p.right + 2) {
      const x = Math.min(cx, p.right - 2);
      return [{ x, y: bottom }, { x, y: q.yc - q.half - 1 }];
    }
  }
  if (down && target - downX >= ARROW_LEG) {
    return [{ x: downX, y: bottom }, { x: downX, y: q.yc }, { x: target, y: q.yc }];
  }
  const elbowX = Math.max(q.left + 6, p.right + 6);
  if (down && !q.milestone && elbowX <= q.right - 3) {
    return [{ x: p.right, y: p.yc }, { x: elbowX, y: p.yc }, { x: elbowX, y: q.yc - q.half - 1 }];
  }
  const stubX = p.right + 6;
  const midY = down ? succ.top : succ.bottom;
  return [
    { x: p.right, y: p.yc },
    { x: stubX, y: p.yc },
    { x: stubX, y: midY },
    { x: target - ARROW_LEG, y: midY },
    { x: target - ARROW_LEG, y: q.yc },
    { x: target, y: q.yc },
  ];
}

/** Class of an arrow: red when it joins two critical tasks, else the hue of the task it leaves. */
export const dependencyClass = (pred: TaskRow, succ: TaskRow): string =>
  pred.critical && succ.critical ? 'g-dep g-dep-crit' : `g-dep${hueClass(pred.color)}`;
