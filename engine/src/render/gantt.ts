import { word } from './lang.js';
import { lookAt, placedBox } from './place.js';
import type { PieceLook, PieceLooks } from '../specs/dress.js';
import type { GanttSpec, GanttTask, GanttTaskStatus, RenderedDiagram } from '../types.js';
import { dataBox, legendBox, legendHtml, path, svgDoc, text, type Anchor, type LegendItem, type Point } from '../svg.js';
import { measure, type TextStyle } from '../text.js';
import { BAR_CLASS, blockersAt, dependencyClass, dependencyPoints, drawTask, indexBlockers, taskGroup } from './gantt-bars.js';
import { BASE_LIFT, baselineDays, baselineRange, drawBaselines } from './gantt-baseline.js';
import { calendarOf, countDays, isRestDay, parseDay, resolveTasks, ymd, type Calendar } from './gantt-calendar.js';
import { maxOf, minOf } from './extremes.js';
import { criticalIds } from './gantt-critical.js';
import {
  CELL_PAD,
  HDR_BOT,
  HDR_TOP,
  LABEL_GAP,
  PAD,
  ROW_H,
  SEC_H,
  STYLE,
  TARGET_W,
  dayMidX,
  diamond,
  ellipsize,
  hline,
  nextOf,
  overlaps,
  periods,
  rect,
  rowEnd,
  snap2,
  startOf,
  vline,
  xAt,
  type DepEnd,
  type PeriodKind,
  type Resolved,
  type Scale,
  type Span,
  type TaskRow,
  type Unit,
} from './gantt-draw.js';
import { drawMarkers, drawSummary, holidayBands, holidaysInRange, markerDays, overlayLegend, planMarkers, summaryGeom, summaryLeft } from './gantt-overlays.js';
import { drawWorkload, ownerLoads, workloadHeight } from './gantt-workload.js';
import { serverTexts } from '../i18n/server.js';
import { baseline } from './chart-common.js';
import { evenUp } from '../round.js';

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'] as const;

const STATUS_LEGEND: Record<GanttTaskStatus, string> = {
  done: 'Completado',
  active: 'En curso',
  planned: 'Planificado',
  prop: 'Propuesta',
  risk: 'En riesgo',
};

interface SectionRow {
  title: string;
  y: number;
  path: string;
  /** Every task of the section; only those of an expanded section get a row of their own. */
  rows: TaskRow[];
  collapsed: boolean;
}

interface Column {
  title: string;
  x: number;
  width: number;
  anchor: Anchor;
}

/* ---------- Calendar (UTC day numbers) ---------- */

const monthName = (m: number): string => word(MONTHS[m] ?? '');
const fmtDay = (day: number): string => {
  const { d, m } = ymd(day);
  return `${d} ${monthName(m)}`;
};

function periodLabels(kind: PeriodKind, day: number): string[] {
  const { y, m, d } = ymd(day);
  const mon = monthName(m);
  switch (kind) {
    case 'day':
      return [`${d}`];
    case 'week':
      return [`${word('Semana del')} ${d} ${mon}`, `${d} ${mon}`, `${d}`];
    case 'month':
      return [`${mon} ${y}`, mon, mon.charAt(0)];
    case 'quarter':
      return [`${word('T')}${Math.floor(m / 3) + 1} ${y}`, `${word('T')}${Math.floor(m / 3) + 1}`];
    case 'year':
      return [`${y}`, `’${String(y).slice(2)}`];
  }
}

/* ---------- Scale ---------- */

/** Days or weeks have a least width: more columns than these give a drawing that nobody can open, so it goes by months. */
const MOST_COLUMNS = 40_000;

function buildScale(spec: GanttSpec, items: Resolved[], x0: number, extraDays: number[]): Scale {
  const min = minOf([...items.map((i) => i.start), ...extraDays]);
  const max = maxOf([...items.map((i) => Math.max(i.end, i.start + 1)), ...extraDays.map((d) => d + 1)]);
  const span = max - min;
  const asked: Unit = spec.scale !== 'auto' ? spec.scale : span <= 45 ? 'day' : span <= 200 ? 'week' : 'month';
  const unit: Unit = asked !== 'month' && span / (asked === 'day' ? 1 : 7) > MOST_COLUMNS ? 'month' : asked;

  const align: PeriodKind = unit === 'day' ? 'week' : unit;
  const from = startOf(align, min);
  const to = startOf(align, max) === max ? max : nextOf(align, startOf(align, max));
  const days = to - from;

  let ppd: number;
  if (unit === 'day') ppd = Math.max(2, snap2(TARGET_W / days));
  else if (unit === 'week') ppd = Math.max(4, snap2(TARGET_W / (days / 7))) / 7;
  else ppd = TARGET_W / days;

  const top: PeriodKind = unit === 'day' ? 'week' : unit === 'week' ? 'month' : days <= 730 ? 'quarter' : 'year';
  return { unit, top, from, to, ppd, x0, width: snap2(days * ppd) };
}

/* ---------- Text helpers ---------- */

function firstFit(candidates: string[], max: number, style: TextStyle): string {
  return candidates.find((c) => measure(c, style) <= max) ?? '';
}

const durationLabel = (res: Resolved, cal: Calendar): string =>
  res.task.milestone ? word('hito') : `${countDays(res.start, res.end, cal)} d`;

const datesLabel = (res: Resolved): string => {
  if (res.task.milestone) return fmtDay(res.start - 1);
  if (res.end - res.start === 1) return fmtDay(res.start);
  return `${fmtDay(res.start)} – ${fmtDay(res.end - 1)}`;
};

/* ---------- Drawing ---------- */

function drawHeader(s: Scale, top: number, columns: Column[], tableX: number, reserved: Span | undefined): string {
  const hdrH = HDR_TOP + HDR_BOT;
  let out = rect('g-hdr', tableX, top, s.x0 - tableX, hdrH);
  for (const c of columns) {
    const x = c.anchor === 'end' ? c.x + c.width - CELL_PAD : c.x + CELL_PAD;
    out += text(x, baseline(top + hdrH / 2, STYLE.smBold), c.title, 't-sm t-white', c.anchor, true);
  }

  out += rect('g-hdr', s.x0, top, s.width, HDR_TOP);
  out += rect('g-band', s.x0, top + HDR_TOP, s.width, HDR_BOT);
  for (const p of periods(s.top, s.from, s.to)) {
    const x1 = xAt(s, p.from);
    const x2 = xAt(s, p.to);
    if (p.from > s.from) out += vline('g-grid-major', x1, top, top + HDR_TOP);
    const label = firstFit(periodLabels(s.top, p.from), x2 - x1 - 2 * LABEL_GAP, STYLE.smBold);
    if (label) out += text(x1 + LABEL_GAP, baseline(top + HDR_TOP / 2, STYLE.smBold), label, 't-sm t-white', 'start', true);
  }

  const ticks = periods(s.unit, s.from, s.to);
  const step = s.unit === 'day' ? Math.max(1, Math.ceil(16 / s.ppd)) : 1;
  const yb = baseline(top + HDR_TOP + HDR_BOT / 2, STYLE.sm);
  ticks.forEach((p, i) => {
    if (i % step !== 0) return;
    const x1 = xAt(s, p.from);
    const x2 = xAt(s, p.to);
    if (s.unit === 'week') {
      const label = firstFit(periodLabels('day', p.from), x2 - x1 - 4, STYLE.sm);
      if (label && !overlaps({ from: x1 + 4, to: x1 + 4 + measure(label, STYLE.sm) }, reserved)) out += text(x1 + 4, yb, label, 't-sm');
      return;
    }
    const kind: PeriodKind = s.unit === 'day' ? 'day' : 'month';
    const label = firstFit(periodLabels(kind, p.from).slice(kind === 'month' ? 1 : 0), (x2 - x1) * step - 2, STYLE.sm);
    const half = measure(label, STYLE.sm) / 2;
    const mid = (x1 + x2) / 2;
    if (label && !overlaps({ from: mid - half, to: mid + half }, reserved)) out += text(mid, yb, label, 't-sm', 'middle');
  });
  return out;
}

function drawGrid(s: Scale, y1: number, y2: number, cal: Calendar): string {
  const majors = new Set(periods(s.top, s.from, s.to).map((p) => p.from));
  let out = '';
  if (s.unit === 'day') {
    for (const p of periods('day', s.from, s.to)) {
      if (isRestDay(p.from, cal)) out += rect(cal.holidays.has(p.from) ? 'g-holiday' : 'g-band', xAt(s, p.from), y1, xAt(s, p.to) - xAt(s, p.from), y2 - y1);
    }
  }
  out += holidayBands(s, y1, y2, cal);
  const monthStarts = s.unit === 'month' ? majors : new Set(periods('month', s.from, s.to).map((p) => p.from));
  for (const p of periods(s.unit, s.from, s.to)) {
    if (p.from === s.from) continue;
    const major = monthStarts.has(p.from) || majors.has(p.from);
    if (!major) out += vline('g-grid', xAt(s, p.from), y1, y2);
  }
  for (const d of new Set([...monthStarts, ...majors])) {
    if (d > s.from && d < s.to) out += vline('g-grid-major', xAt(s, d), y1, y2);
  }
  return out;
}

interface LegendExtras {
  hues: LegendItem[];
  marks: LegendItem[];
  /** Every task has a hue: status samples are drawn in gray, as styles rather than colors. */
  neutral: boolean;
}

const grayed = (html: string): string => html.replace('<svg viewBox="0 0 36 12">', '<svg viewBox="0 0 36 12"><g class="gc gc-gray">').replace(/<\/svg>$/, '</g></svg>');

function legendFor(rows: TaskRow[], hasDeps: boolean, hasToday: boolean, extras: LegendExtras): string {
  const used = new Set(rows.filter((t) => !t.res.task.milestone).map((t) => t.res.task.status));
  const items: LegendItem[] = [];
  for (const status of ['done', 'active', 'planned', 'prop', 'risk'] as const) {
    if (!used.has(status)) continue;
    if (status === 'active') {
      items.push({
        html: '<svg viewBox="0 0 36 12"><rect class="g-active" x="2" y="1" width="30" height="10" rx="2"/><rect class="g-active-fill" x="3.5" y="2.5" width="15" height="7" rx="1"/></svg>',
        label: STATUS_LEGEND[status],
      });
    } else {
      items.push(legendBox(BAR_CLASS[status], STATUS_LEGEND[status]));
    }
  }
  const ms = rows.filter((t) => t.res.task.milestone);
  if (ms.some((t) => t.res.task.status !== 'prop')) {
    items.push({ html: `<svg viewBox="0 0 36 12">${diamond('g-ms', 18, 6, 5.5)}</svg>`, label: 'Hito' });
  }
  if (ms.some((t) => t.res.task.status === 'prop')) {
    items.push({ html: `<svg viewBox="0 0 36 12">${diamond('g-ms-prop', 18, 6, 5.5)}</svg>`, label: 'Hito propuesto' });
  }
  if (extras.neutral) for (const item of items) item.html = grayed(item.html);
  items.push(...extras.hues);
  if (hasDeps) items.push({ html: '<svg viewBox="0 0 36 12"><path class="g-dep" d="M3 1V6H31"/></svg>', label: 'Dependencia' });
  items.push(...extras.marks);
  if (hasToday) items.push({ html: '<svg viewBox="0 0 36 12"><path class="g-today" d="M2 6H34"/></svg>', label: 'Hoy' });
  return legendHtml(items);
}

const barText = (spec: GanttSpec, t: GanttTask): string | undefined => {
  switch (spec.barText) {
    case 'label':
      return t.label;
    case 'owner':
      return t.owner;
    case 'name':
      return t.name;
    case 'none':
      return undefined;
  }
};

/** Small triangle before the title of a collapsed section. */
const CARET_W = 10;
/** The one that folds an open section, beside the title and not before it: only the editor has it. */
const OPEN_CARET_GAP = 1.5;
const openCaret = (x: number, yc: number): string => `<path class="g-fold" d="M${x} ${yc - 1.5}h5l-2.5 4Z"/>`;
const caret = (x: number, yc: number): string => `<path class="g-caret" d="M${x} ${yc - 3.5}L${x + 5} ${yc}L${x} ${yc + 3.5}Z"/>`;

const tasksHint = (n: number): string => `${n} ${word(n === 1 ? 'tarea' : 'tareas')}`;

function drawSectionHeader(sec: SectionRow, tableX: number, right: number, titleEnd: number): string {
  const yc = sec.y + SEC_H / 2;
  const textX = tableX + CELL_PAD + (sec.collapsed ? CARET_W : 0);
  const title = ellipsize(sec.title, titleEnd - textX - CELL_PAD, STYLE.zone);
  let out = `<g class="oak-node" data-path="${sec.path}" ${dataBox({ x: tableX, y: sec.y, width: right - tableX, height: SEC_H })}>`;
  out += rect('g-sec', tableX, sec.y, right - tableX, SEC_H);
  out += sec.collapsed ? caret(tableX + CELL_PAD, yc) : openCaret(tableX + OPEN_CARET_GAP, yc);
  out += text(textX, baseline(yc, STYLE.zone), title, 't-zone');
  if (sec.collapsed) {
    const hint = tasksHint(sec.rows.length);
    const hintX = textX + measure(title, STYLE.zone) + LABEL_GAP;
    if (title === sec.title && hintX + measure(hint, STYLE.sm) <= titleEnd - CELL_PAD) out += text(hintX, baseline(yc, STYLE.sm), hint, 't-sm');
  }
  return `${out}</g>`;
}

interface DepLink {
  pts: Point[];
  cls: string;
  crit: boolean;
}

/**
 * One arrow per `after` link. A task of a collapsed section is stood in for by the section's summary bar: links inside
 * such a section are dropped, and links that end up joining the same two bars are drawn once.
 */
function dependencies(scale: Scale, sections: readonly SectionRow[], looks: PieceLooks | undefined): DepLink[] {
  /** The end of an arrow where the look of its task puts it. */
  const seen = (end: DepEnd, look: PieceLook | undefined): DepEnd => {
    const { g } = end;
    const box = { x: g.left, y: g.yc - g.half, width: g.right - g.left, height: g.half * 2 };
    const b = placedBox(look, box);
    const down = look?.shiftY ?? 0;
    return b === box ? end : { g: { ...g, left: b.x, right: b.x + b.width, yc: b.y + b.height / 2, half: b.height / 2 }, top: end.top + down, bottom: end.bottom + down };
  };
  const ends = new Map<string, { row: TaskRow; end: DepEnd; key: string }>();
  for (const [i, sec] of sections.entries()) {
    const summary = sec.collapsed && sec.rows.length > 0 ? { g: summaryGeom(scale, sec.y, sec.rows), top: sec.y, bottom: sec.y + SEC_H } : undefined;
    for (const row of sec.rows) ends.set(row.res.task.id, summary ? { row, end: summary, key: `sections.${i}` } : { row, end: seen(rowEnd(scale, row), lookAt(looks, row.path)), key: row.res.task.id });
  }
  const links = new Map<string, DepLink>();
  for (const sec of sections) {
    for (const row of sec.rows) {
      const succ = ends.get(row.res.task.id);
      if (!succ) continue;
      for (const id of row.res.preds) {
        const pred = ends.get(id);
        if (!pred || pred.key === succ.key) continue;
        const key = `${pred.key}>${succ.key}`;
        const crit = pred.row.critical && succ.row.critical;
        if (links.has(key) && !(crit && !links.get(key)?.crit)) continue;
        links.set(key, { pts: dependencyPoints(pred.end, succ.end), cls: dependencyClass(pred.row, succ.row), crit });
      }
    }
  }
  return [...links.values()];
}

export function renderGantt(spec: GanttSpec): RenderedDiagram {
  const cal = calendarOf(spec.workdays, spec.holidays);
  const resolved = resolveTasks(spec.sections, cal);
  const ordered = spec.sections.map((sec) =>
    sec.tasks.map((t) => {
      const res = resolved.get(t.id);
      if (!res) throw new Error(serverTexts().gantt.unresolved(t.id));
      return res;
    }),
  );
  const all = ordered.flat();
  const visible = ordered.filter((_, i) => spec.sections[i]?.collapsed !== true).flat();
  const critical = spec.critical ? criticalIds(resolved, cal) : new Set<string>();
  const base = baselineDays(spec.baseline, new Set(resolved.keys()));
  const lift = base.size > 0 ? BASE_LIFT : 0;
  const loads = spec.workload ? ownerLoads(all) : [];

  const hasOwner = visible.some((t) => t.task.owner);
  const names = [...visible.map((t) => measure(t.task.name, STYLE.lbl)), ...loads.map((l) => measure(l.owner, STYLE.lbl))];
  const nameW = Math.min(280, maxOf(names.map((w) => w + 2 * CELL_PAD + 8), 140));
  const colW = (title: string, values: string[], style: TextStyle, cap = Number.POSITIVE_INFINITY): number =>
    evenUp(Math.min(cap, maxOf(values.map((v) => measure(v, style)), measure(title, STYLE.smBold)) + 2 * CELL_PAD));

  const tableX = PAD;
  const columns: Column[] = [];
  let cx = tableX;
  const addCol = (title: string, width: number, anchor: Anchor): void => {
    columns.push({ title, x: cx, width, anchor });
    cx += width;
  };
  addCol(word('Tarea'), evenUp(nameW), 'start');
  addCol(word('Fechas'), colW(word('Fechas'), visible.map(datesLabel), STYLE.sm), 'start');
  addCol(word('Dur.'), colW(word('Dur.'), visible.map((t) => durationLabel(t, cal)), STYLE.mono), 'end');
  if (hasOwner) addCol(word('Responsable'), colW(word('Responsable'), visible.map((t) => t.task.owner ?? ''), STYLE.sm, 130), 'start');

  const scale = buildScale(spec, all, cx, [...markerDays(spec.markers), ...baselineRange(base)]);
  const today = spec.today !== undefined ? parseDay(spec.today) : undefined;
  const showToday = today !== undefined && today >= scale.from && today < scale.to;
  const markers = planMarkers(spec.markers, scale);

  const hdrY = PAD;
  let y = hdrY + HDR_TOP + HDR_BOT;
  const bodyTop = y;
  y += markers.height;
  const sections: SectionRow[] = [];
  const rows: TaskRow[] = [];
  ordered.forEach((tasks, i) => {
    const section = spec.sections[i];
    const collapsed = section?.collapsed === true;
    const sec: SectionRow = { title: section?.title ?? '', y, path: `sections.${i}`, rows: [], collapsed };
    sections.push(sec);
    y += SEC_H;
    tasks.forEach((res, j) => {
      const row: TaskRow = {
        res,
        y,
        yc: y + ROW_H / 2 - lift,
        alt: rows.length % 2 === 1,
        path: `sections.${i}.tasks.${j}`,
        color: res.task.color ?? section?.color,
        critical: critical.has(res.task.id),
      };
      sec.rows.push(row);
      if (collapsed) return;
      rows.push(row);
      y += ROW_H;
    });
  });
  const loadTop = y;
  y += workloadHeight(loads);
  const bodyBottom = y;
  const right = scale.x0 + scale.width;
  const width = right + PAD;
  const height = bodyBottom + PAD;

  let body = '';
  for (const row of rows) if (row.alt) body += rect('g-row-alt', tableX, row.y, right - tableX, ROW_H);
  const withSummary = (sec: SectionRow): boolean => spec.summaries || sec.collapsed;
  for (const sec of sections) body += drawSectionHeader(sec, tableX, right, withSummary(sec) ? Math.min(right, summaryLeft(scale, sec.rows) - LABEL_GAP) : right);
  const todayX = showToday && today !== undefined ? dayMidX(scale, today) : undefined;
  const todayW = measure(word('Hoy'), STYLE.today);
  const todayLeft = todayX === undefined ? 0 : Math.min(Math.max(todayX - todayW / 2, scale.x0 + 2), right - todayW - 2);
  const reserved = todayX === undefined ? undefined : { from: todayLeft - 4, to: todayLeft + todayW + 4 };

  body += drawHeader(scale, hdrY, columns, tableX, reserved);
  body += drawGrid(scale, bodyTop, bodyBottom, cal);
  body += hline('g-grid-major', tableX, right, bodyBottom);
  body += vline('g-grid-major', scale.x0, bodyTop, bodyBottom);

  const [cName, cDates, cDur, cOwner] = columns;
  for (const row of rows) {
    const yc = row.y + ROW_H / 2;
    const t = row.res.task;
    if (cName) body += text(cName.x + CELL_PAD + 8, baseline(yc, STYLE.lbl), ellipsize(t.name, cName.width - 2 * CELL_PAD - 8, STYLE.lbl), 't-lbl');
    if (cDates) body += text(cDates.x + CELL_PAD, baseline(yc, STYLE.sm), datesLabel(row.res), 't-sm');
    if (cDur) body += text(cDur.x + cDur.width - CELL_PAD, baseline(yc, STYLE.mono), durationLabel(row.res, cal), 't-mono', 'end');
    if (cOwner && t.owner) body += text(cOwner.x + CELL_PAD, baseline(yc, STYLE.sm), ellipsize(t.owner, cOwner.width - 2 * CELL_PAD, STYLE.sm), 't-sm');
  }
  sections.forEach((sec, i) => {
    if (withSummary(sec)) body += drawSummary(scale, sec.y, sec.path, sec.rows, spec.sections[i] ?? { title: '', collapsed: false, tasks: [] });
  });

  const deps = dependencies(scale, sections, spec.pieceLooks);
  const blockers = indexBlockers(deps.map((d) => d.pts));
  body += [...deps.filter((d) => !d.crit), ...deps.filter((d) => d.crit)].map((d) => path(d.pts, d.cls)).join('');
  body += drawBaselines(scale, rows, base, cal, blockers);
  for (const row of rows) {
    const look = { text: barText(spec, row.res.task), critical: row.critical };
    body += taskGroup(scale, row, drawTask(scale, row, blockersAt(blockers, row.yc), look));
  }
  if (cName) body += drawWorkload(scale, loadTop, loads, { x: tableX, nameW: cName.width }, cal);

  body += drawMarkers(markers, scale, bodyTop, bodyBottom);
  if (todayX !== undefined) {
    body += vline('g-today', todayX, hdrY + HDR_TOP + HDR_BOT - 3, bodyBottom);
    body += text(todayLeft, baseline(hdrY + HDR_TOP + HDR_BOT / 2 - 2, STYLE.today), word('Hoy'), 't-today');
  }

  const marks = overlayLegend({ sections: spec.sections, critical: critical.size > 0, holidays: holidaysInRange(scale, cal), baseline: base.size > 0 });
  const extras: LegendExtras = { ...marks, neutral: rows.every((row) => row.color !== undefined) };
  const legend = spec.legend ? legendFor(rows, deps.length > 0, showToday, extras) : '';
  return { svg: svgDoc(width, height, body, { kind: 'gantt' }), width, height, legend };
}
