import type { ChartSeries, ChartSpec, RenderedDiagram } from '../types.js';
import { legendHtml, r, svgDoc, text, type Anchor, type LegendItem } from '../svg.js';
import { measure, wrap } from '../text.js';
import {
  CHART_TEXT,
  LabelPlacer,
  TILT,
  baseline,
  drawCategories,
  ellipsize,
  formatNumber,
  isPale,
  labelBox,
  layoutCategories,
  niceDomain,
  part,
  seriesClass,
  unionBox,
  seriesGroup,
  valueFormatter,
  withUnit,
  type Domain,
} from './chart-common.js';
import { renderPie } from './chart-pie.js';
import type { Box } from './geometry.js';

const PAD = 10;
const WIDTH = 760;
const PLOT_H = 300;
const BAR_GAP = 3;
const DOT_R = 3.5;
const DOT_BOX = 7;
const MAX_CAT_W = 200;
const SHORT_UNIT = 2;

type Cartesian = Exclude<ChartSpec['kind'], 'pie' | 'donut'>;

interface Frame {
  spec: ChartSpec;
  domain: Domain;
  fmt: (v: number) => string;
  plot: Box;
}

const fmtTick = (d: Domain, v: number): string => formatNumber(v, d.decimals);

function fmtValue(spec: ChartSpec, fmt: (v: number) => string, v: number): string {
  const s = fmt(v);
  return spec.unit && spec.unit.length <= SHORT_UNIT ? withUnit(s, spec.unit) : s;
}

const clamp = (d: Domain, v: number): number => Math.min(d.max, Math.max(d.min, v));
const valueAt = (s: ChartSeries, i: number): number | undefined => s.values[i];

function rect(cls: string, x: number, y: number, w: number, h: number, rx = 2): string {
  return `<rect class="${cls}" x="${r(x)}" y="${r(y)}" width="${r(Math.max(0, w))}" height="${r(Math.max(0, h))}" rx="${Math.min(rx, w / 2, h / 2)}"/>`;
}

/** A bar or segment, selectable as `series.si.values.i`; `boxes` collects it for the series outline. */
function point(si: number, i: number, cls: string, b: Box, boxes: Box[], rx?: number): string {
  boxes.push(b);
  return part(`series.${si}.values.${i}`, b, rect(cls, b.x, b.y, b.width, b.height, rx));
}

const box = (x: number, y: number, width: number, height: number): Box => ({ x, y, width: Math.max(0, width), height: Math.max(0, height) });

const line = (cls: string, x1: number, y1: number, x2: number, y2: number): string =>
  `<path class="${cls}" d="M${r(x1)} ${r(y1)}L${r(x2)} ${r(y2)}"/>`;

function dataRange(spec: ChartSpec): { lo: number; hi: number } {
  if (spec.kind === 'stacked') {
    let lo = 0;
    let hi = 0;
    spec.categories.forEach((_, i) => {
      let pos = 0;
      let neg = 0;
      for (const s of spec.series) {
        const v = valueAt(s, i) ?? 0;
        if (v >= 0) pos += v;
        else neg += v;
      }
      hi = Math.max(hi, pos);
      lo = Math.min(lo, neg);
    });
    return { lo, hi };
  }
  const all = spec.series.flatMap((s) => s.values.slice(0, spec.categories.length));
  if (all.length === 0) return { lo: 0, hi: 1 };
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const zero = spec.kind !== 'line' || Math.min(Math.abs(lo), Math.abs(hi)) < hi - lo;
  if (!zero) return { lo, hi };
  return { lo: Math.min(0, lo), hi: Math.max(0, hi) };
}

function unitCaption(spec: ChartSpec, x: number, y: number, anchor: Anchor): string {
  return spec.unit ? text(x, y, spec.unit, 'ch-unit', anchor) : '';
}

/* ---------- Vertical charts: bar, stacked, line, area ---------- */

function minBand(spec: ChartSpec): number {
  if (spec.kind === 'bar') return spec.series.length * 14 + 14;
  if (spec.kind === 'stacked') return 34;
  return 40;
}

function drawGridY(f: Frame): string {
  const { plot, domain } = f;
  const yOf = (v: number): number => plot.y + ((domain.max - v) / (domain.max - domain.min)) * plot.height;
  let out = '';
  for (const t of domain.ticks) {
    const y = yOf(t);
    out += line(t === 0 ? 'ch-axis' : 'ch-grid', plot.x, y, plot.x + plot.width, y);
    out += text(plot.x - 8, baseline(y, CHART_TEXT.tick), fmtTick(domain, t), 'ch-tick', 'end');
  }
  const zero = clamp(domain, 0);
  if (!domain.ticks.includes(zero)) out += line('ch-axis', plot.x, yOf(zero), plot.x + plot.width, yOf(zero));
  return out;
}

function drawBars(f: Frame, yOf: (v: number) => number, xs: number[], band: number, placer: LabelPlacer): string {
  const { spec } = f;
  const n = spec.series.length;
  const group = band * (n > 1 ? 0.78 : 0.56);
  const barW = Math.min(56, (group - (n - 1) * BAR_GAP) / n);
  const groupW = n * barW + (n - 1) * BAR_GAP;
  const y0 = yOf(clamp(f.domain, 0));
  let bars = '';
  let labels = '';
  spec.series.forEach((s, si) => {
    const cls = `ch-bar ${seriesClass(s, si)}`;
    let g = '';
    const boxes: Box[] = [];
    xs.forEach((cx, i) => {
      const v = valueAt(s, i);
      if (v === undefined) return;
      const x = cx - groupW / 2 + si * (barW + BAR_GAP);
      const y = yOf(clamp(f.domain, v));
      g += point(si, i, cls, box(x, Math.min(y, y0), barW, Math.abs(y0 - y)), boxes);
      if (!spec.showValues) return;
      const label = fmtValue(spec, f.fmt, v);
      const yb = v >= 0 ? y - 5 : y + 13;
      const lx = x + barW / 2;
      if (placer.tryPlace(labelBox(lx, yb, label, CHART_TEXT.val, 'middle'))) {
        labels += text(lx, yb, label, 'ch-val', 'middle');
        return;
      }
      const inside = v >= 0 ? y + 13 : y - 5;
      const fits = Math.abs(y0 - y) >= 18 && measure(label, CHART_TEXT.val) <= barW - 4;
      if (fits && placer.tryPlace(labelBox(lx, inside, label, CHART_TEXT.val, 'middle'))) {
        labels += text(lx, inside, label, isPale(s) ? 'ch-val ch-val-dark' : 'ch-val ch-val-in', 'middle');
      }
    });
    bars += seriesGroup(si, boxes, g);
  });
  return bars + labels;
}

function drawStacked(f: Frame, yOf: (v: number) => number, xs: number[], band: number, placer: LabelPlacer): string {
  const { spec } = f;
  const barW = Math.min(64, band * 0.58);
  const groups = spec.series.map(() => '');
  const boxes = spec.series.map((): Box[] => []);
  let labels = '';
  let totals = '';
  xs.forEach((cx, i) => {
    let pos = 0;
    let neg = 0;
    const x = cx - barW / 2;
    spec.series.forEach((s, si) => {
      const v = valueAt(s, i);
      if (v === undefined || v === 0) return;
      const from = v >= 0 ? pos : neg;
      const to = from + v;
      if (v >= 0) pos = to;
      else neg = to;
      const ya = yOf(clamp(f.domain, from));
      const yb = yOf(clamp(f.domain, to));
      const top = Math.min(ya, yb);
      const h = Math.abs(ya - yb);
      groups[si] += point(si, i, `ch-bar ch-seg ${seriesClass(s, si)}`, box(x, top, barW, h), boxes[si] ?? [], 1.5);
      if (!spec.showValues || spec.series.length < 2) return;
      const label = f.fmt(v);
      if (h >= 15 && measure(label, CHART_TEXT.val) <= barW - 6) {
        const cls = isPale(s) ? 'ch-val ch-val-dark' : 'ch-val ch-val-in';
        labels += text(cx, baseline(top + h / 2, CHART_TEXT.val), label, cls, 'middle');
      }
    });
    if (!spec.showValues) return;
    const total = spec.series.reduce((acc, s) => acc + (valueAt(s, i) ?? 0), 0);
    const label = fmtValue(spec, f.fmt, total);
    const yb = total >= 0 || pos > 0 ? yOf(clamp(f.domain, pos)) - 5 : yOf(clamp(f.domain, neg)) + 13;
    if (placer.tryPlace(labelBox(cx, yb, label, CHART_TEXT.val, 'middle'))) totals += text(cx, yb, label, 'ch-val ch-val-total', 'middle');
  });
  const bars = groups.map((g, si) => seriesGroup(si, boxes[si] ?? [], g)).join('');
  return bars + labels + totals;
}

function drawLines(f: Frame, yOf: (v: number) => number, xs: number[], placer: LabelPlacer): string {
  const { spec } = f;
  const y0 = yOf(clamp(f.domain, 0));
  const runsOf = (s: ChartSeries): { x: number; y: number; v: number; i: number }[][] => {
    const runs: { x: number; y: number; v: number; i: number }[][] = [[]];
    xs.forEach((x, i) => {
      const v = valueAt(s, i);
      if (v === undefined) {
        if ((runs[runs.length - 1] ?? []).length > 0) runs.push([]);
        return;
      }
      runs[runs.length - 1]?.push({ x, y: yOf(clamp(f.domain, v)), v, i });
    });
    return runs.filter((run) => run.length > 0);
  };
  const pts = (run: { x: number; y: number }[]): string => run.map((p, k) => `${k === 0 ? 'M' : 'L'}${r(p.x)} ${r(p.y)}`).join('');
  const showDots = xs.length <= 24;
  let areas = '';
  let lines = '';
  let dots = '';
  let labels = '';
  spec.series.forEach((s, si) => {
    const cls = seriesClass(s, si);
    const runs = runsOf(s);
    const marks = runs.flat().map((p) => box(p.x - DOT_BOX, p.y - DOT_BOX, DOT_BOX * 2, DOT_BOX * 2));
    if (spec.kind === 'area') {
      let fill = '';
      for (const run of runs) {
        const first = run[0];
        const last = run[run.length - 1];
        if (first && last) {
          fill += `<path class="ch-area ${cls}" d="${pts(run)}L${r(last.x)} ${r(y0)}L${r(first.x)} ${r(y0)}Z"/>`;
          marks.push(box(first.x, Math.min(y0, ...run.map((p) => p.y)), last.x - first.x, Math.abs(y0 - Math.min(y0, ...run.map((p) => p.y)))));
        }
      }
      areas += part(`series.${si}`, unionBox(marks), fill);
    }
    lines += seriesGroup(si, marks, runs.map((run) => `<path class="ch-line ${cls}" d="${pts(run)}"/><path class="oak-hit" d="${pts(run)}"/>`).join(''));
    for (const run of runs) {
      for (const p of run) {
        const dot = `<circle class="ch-dot ${cls}" cx="${r(p.x)}" cy="${r(p.y)}" r="${DOT_R}"/><circle class="oak-hit" cx="${r(p.x)}" cy="${r(p.y)}" r="${DOT_R}"/>`;
        if (showDots) dots += part(`series.${si}.values.${p.i}`, box(p.x - DOT_BOX, p.y - DOT_BOX, DOT_BOX * 2, DOT_BOX * 2), dot);
        placer.reserve({ x: p.x - DOT_R, y: p.y - DOT_R, width: DOT_R * 2, height: DOT_R * 2 });
      }
    }
  });
  if (spec.showValues) {
    const multi = spec.series.length > 1;
    spec.series.forEach((s) => {
      const runs = runsOf(s);
      const lastRun = runs[runs.length - 1] ?? [];
      const targets = multi ? lastRun.slice(-1) : runs.flat();
      for (const p of targets) {
        const label = fmtValue(spec, f.fmt, p.v);
        const above = p.y - 8;
        const below = p.y + 16;
        for (const yb of p.v >= 0 ? [above, below] : [below, above]) {
          if (placer.tryPlace(labelBox(p.x, yb, label, CHART_TEXT.val, 'middle'))) {
            labels += text(p.x, yb, label, 'ch-val ch-val-halo', 'middle');
            break;
          }
        }
      }
    });
  }
  return areas + lines + dots + labels;
}

function renderVertical(spec: ChartSpec, kind: Cartesian): RenderedDiagram {
  const range = dataRange(spec);
  const domain = niceDomain(range.lo, range.hi, { min: spec.yMin, max: spec.yMax });
  const fmt = valueFormatter(spec.series);
  const tickW = Math.max(...domain.ticks.map((t) => measure(fmtTick(domain, t), CHART_TEXT.tick)));
  const axisLeft = PAD + Math.max(tickW, spec.unit ? measure(spec.unit, CHART_TEXT.unit) - 8 : 0) + 10;
  const n = spec.categories.length;
  const width = Math.max(WIDTH, axisLeft + n * minBand(spec) + PAD + 6);
  let band = (width - axisLeft - PAD - 6) / n;
  const cats = layoutCategories(spec.categories, band);
  const overhang = cats.mode === 'tilt' ? measure(cats.lines[0]?.[0] ?? '', CHART_TEXT.cat) * Math.cos((TILT * Math.PI) / 180) - band / 2 : 0;
  const left = Math.max(axisLeft, PAD + overhang);
  const plotW = width - left - PAD - 6;
  band = plotW / n;
  const top = PAD + (spec.unit ? 18 : 6) + (spec.showValues ? 10 : 0);
  const natural = top + PLOT_H + cats.height + PAD;
  const height = spec.aspect ? Math.round(Math.max(top + 120 + cats.height + PAD, width / spec.aspect)) : natural;
  const plot: Box = { x: left, y: top, width: plotW, height: height - top - cats.height - PAD };
  const f: Frame = { spec, domain, fmt, plot };
  const yOf = (v: number): number => plot.y + ((domain.max - v) / (domain.max - domain.min)) * plot.height;
  const xs = spec.categories.map((_, i) => plot.x + band * (i + 0.5));
  const placer = new LabelPlacer({ x: 0, y: 0, width, height: plot.y + plot.height + 2 });

  let body = unitCaption(spec, PAD, PAD + 9, 'start') + drawGridY(f);
  if (kind === 'bar') body += drawBars(f, yOf, xs, band, placer);
  else if (kind === 'stacked') body += drawStacked(f, yOf, xs, band, placer);
  else body += drawLines(f, yOf, xs, placer);
  body += drawCategories(cats, xs, plot.y + plot.height);
  return { svg: svgDoc(width, height, body, { kind: 'chart' }), width, height, legend: seriesLegend(spec) };
}

/* ---------- Horizontal bars ---------- */

function renderHorizontal(spec: ChartSpec): RenderedDiagram {
  const range = dataRange(spec);
  const domain = niceDomain(range.lo, range.hi, { min: spec.yMin, max: spec.yMax });
  const fmt = valueFormatter(spec.series);
  const st = CHART_TEXT.cat;
  const catLines = spec.categories.map((c) => wrap(c, MAX_CAT_W, st).slice(0, 2).map((l) => ellipsize(l, MAX_CAT_W, st)));
  const labelW = Math.max(...catLines.flat().map((l) => measure(l, st)));
  const n = spec.series.length;
  const left = PAD + labelW + 12;
  const valuesW = spec.showValues
    ? Math.max(...spec.series.flatMap((s) => s.values.map((v) => measure(fmtValue(spec, fmt, v), CHART_TEXT.val)))) + 8
    : 0;
  const width = WIDTH;
  const top = PAD + (spec.unit ? 18 : 4);
  const minRow = Math.max(30, n * 16 + 14, ...catLines.map((ls) => ls.length * 13 + 12));
  const axisH = 24;
  const natural = top + spec.categories.length * minRow + axisH + PAD;
  const height = spec.aspect ? Math.round(Math.max(natural, width / spec.aspect)) : natural;
  const band = (height - top - axisH - PAD) / spec.categories.length;
  const plot: Box = { x: left, y: top, width: width - left - PAD - valuesW, height: band * spec.categories.length };
  const xOf = (v: number): number => plot.x + ((clamp(domain, v) - domain.min) / (domain.max - domain.min)) * plot.width;
  const x0 = xOf(0);

  let body = unitCaption(spec, width - PAD, PAD + 9, 'end');
  for (const t of domain.ticks) {
    const x = xOf(t);
    body += line(t === 0 ? 'ch-axis' : 'ch-grid', x, plot.y, x, plot.y + plot.height);
    body += text(x, plot.y + plot.height + 16, fmtTick(domain, t), 'ch-tick', 'middle');
  }
  if (!domain.ticks.includes(clamp(domain, 0))) body += line('ch-axis', x0, plot.y, x0, plot.y + plot.height);

  const thick = Math.min(22, (band * (n > 1 ? 0.78 : 0.56) - (n - 1) * BAR_GAP) / n);
  const groupH = n * thick + (n - 1) * BAR_GAP;
  const placer = new LabelPlacer();
  let labels = '';
  catLines.forEach((ls, i) => {
    const yc = plot.y + band * (i + 0.5);
    const ybs = ls.map((_, k) => baseline(yc + (k - (ls.length - 1) / 2) * 13, st));
    const boxes = ls.map((l, k) => labelBox(left - 12, ybs[k] ?? 0, l, st, 'end'));
    body += part(`categories.${i}`, unionBox(boxes), ls.map((l, k) => text(left - 12, ybs[k] ?? 0, l, 'ch-cat', 'end')).join(''));
  });
  spec.series.forEach((s, si) => {
    const cls = `ch-bar ${seriesClass(s, si)}`;
    let g = '';
    const boxes: Box[] = [];
    spec.categories.forEach((_, i) => {
      const v = valueAt(s, i);
      if (v === undefined) return;
      const y = plot.y + band * (i + 0.5) - groupH / 2 + si * (thick + BAR_GAP);
      const x = xOf(v);
      g += point(si, i, cls, box(Math.min(x, x0), y, Math.abs(x - x0), thick), boxes);
      if (!spec.showValues) return;
      const label = fmtValue(spec, fmt, v);
      const yb = baseline(y + thick / 2, CHART_TEXT.val);
      const anchor: Anchor = v >= 0 ? 'start' : 'end';
      const lx = v >= 0 ? x + 5 : x - 5;
      if (placer.tryPlace(labelBox(lx, yb, label, CHART_TEXT.val, anchor))) labels += text(lx, yb, label, 'ch-val', anchor);
    });
    body += seriesGroup(si, boxes, g);
  });
  body += labels;
  return { svg: svgDoc(width, height, body, { kind: 'chart' }), width, height, legend: seriesLegend(spec) };
}

/* ---------- Legend ---------- */

function seriesLegend(spec: ChartSpec): string {
  if (!spec.legend || spec.series.length < 2) return '';
  const lineKind = spec.kind === 'line' || spec.kind === 'area';
  const items: LegendItem[] = spec.series.map((s, i) => {
    const cls = seriesClass(s, i);
    const html = lineKind
      ? `<svg viewBox="0 0 36 12"><path class="ch-line ${cls}" d="M3 6H33"/><circle class="ch-dot ${cls}" cx="18" cy="6" r="3"/></svg>`
      : `<svg viewBox="0 0 36 12"><rect class="ch-bar ${cls}" x="10" y="0" width="16" height="12" rx="2"/></svg>`;
    return { html, label: s.name };
  });
  return legendHtml(items);
}

export async function renderChart(spec: ChartSpec): Promise<RenderedDiagram> {
  switch (spec.kind) {
    case 'pie':
    case 'donut':
      return renderPie(spec);
    case 'hbar':
      return renderHorizontal(spec);
    case 'bar':
    case 'stacked':
    case 'line':
    case 'area':
      return renderVertical(spec, spec.kind);
  }
}
