import type { ChartSeries, ChartSpec, RenderedDiagram } from '../types.js';
import { legendHtml, r, svgDoc, text, type Anchor } from '../svg.js';
import { measure, wrap } from '../text.js';
import { chartNotice, chartTexts } from '../i18n/chart.js';
import { DOTTED_CATEGORIES_MAX } from '../model/limits.js';
import {
  CHART_TEXT,
  LabelPlacer,
  TILT,
  baseline,
  drawCategories,
  ellipsize,
  isPale,
  labelBox,
  niceDomain,
  part,
  seriesClass,
  unionBox,
  seriesGroup,
  valueFormatter,
} from './chart-common.js';
import { BAR_GAP, drawBars, point } from './chart-bars.js';
import { accumulatedMark, drawCombo } from './chart-combo.js';
import { isBlankChart, resolveChart, type Datasets } from './chart-data.js';
import {
  WIDTH,
  box,
  categoriesFor,
  clamp,
  drawGridY,
  fmtTick,
  fmtValue,
  line,
  padOf,
  scaleY,
  ticksFor,
  unitCaption,
  valueAt,
  type ChartBox,
  type Drawing,
  type Frame,
  type HeldSpec,
  type LegendMark,
} from './chart-frame.js';
import { drawFunnel } from './chart-funnel.js';
import { drawHeatmap } from './chart-heatmap.js';
import { drawPie, pieMarks } from './chart-pie.js';
import { drawRadar, radarMarks } from './chart-radar.js';
import { drawScatter, scatterMarks } from './chart-scatter.js';
import { drawLang } from './lang.js';
import { maxOf, minOf } from './extremes.js';
import type { Box } from './geometry.js';

export type { ChartBox } from './chart-frame.js';

const PLOT_H = 300;
const DOT_R = 3.5;
const DOT_BOX = 7;
const MAX_CAT_W = 200;

type Cartesian = 'bar' | 'stacked' | 'line' | 'area';

function dataRange(spec: HeldSpec): { lo: number; hi: number } {
  const held = spec.hold?.y ?? [];
  if (spec.kind === 'stacked') {
    let lo = minOf(held, 0);
    let hi = maxOf(held, 0);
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
  const all = [...spec.series.flatMap((s) => s.values.slice(0, spec.categories.length)), ...held];
  if (all.length === 0) return { lo: 0, hi: 1 };
  const lo = minOf(all);
  const hi = maxOf(all);
  const zero = spec.kind !== 'line' || Math.min(Math.abs(lo), Math.abs(hi)) < hi - lo;
  if (!zero) return { lo, hi };
  return { lo: Math.min(0, lo), hi: Math.max(0, hi) };
}

/* ---------- Vertical charts: bar, stacked, line, area ---------- */

function minBand(spec: ChartSpec): number {
  if (spec.kind === 'bar') return spec.series.length * 14 + 14;
  if (spec.kind === 'stacked') return 34;
  return 40;
}

function drawStacked(f: Frame, yOf: (v: number) => number, xs: number[], band: number, placer: LabelPlacer): string {
  const { spec } = f;
  const barW = Math.max(1, Math.min(64, band * 0.58));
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
  const showDots = xs.length <= DOTTED_CATEGORIES_MAX;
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
          const highest = minOf(run.map((p) => p.y), y0);
          marks.push(box(first.x, highest, last.x - first.x, Math.abs(y0 - highest)));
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

function renderVertical(spec: HeldSpec, kind: Cartesian, size?: ChartBox): Drawing {
  const range = dataRange(spec);
  const pad = padOf(size);
  const top = pad + (spec.unit ? 18 : 6) + (spec.showValues ? 10 : 0);
  const domain = niceDomain(range.lo, range.hi, { min: spec.yMin, max: spec.yMax }, ticksFor(size && size.height - top - 30));
  const fmt = valueFormatter(spec.series, spec);
  const tickW = Math.max(...domain.ticks.map((t) => measure(fmtTick(domain, t), CHART_TEXT.tick)));
  const axisLeft = pad + Math.max(tickW, spec.unit ? measure(spec.unit, CHART_TEXT.unit) - 8 : 0) + (size ? 8 : 10);
  const n = spec.categories.length;
  const width = size ? size.width : Math.max(WIDTH, axisLeft + n * minBand(spec) + pad + 6);
  let band = (width - axisLeft - pad - 6) / n;
  const cats = categoriesFor(spec.categories, band, size);
  const overhang = cats.mode === 'tilt' ? measure(cats.lines[0]?.[0] ?? '', CHART_TEXT.cat) * Math.cos((TILT * Math.PI) / 180) - band / 2 : 0;
  const left = Math.max(axisLeft, pad + overhang);
  const plotW = width - left - pad - 6;
  band = plotW / n;
  const natural = top + PLOT_H + cats.height + pad;
  const height = size ? size.height : spec.aspect ? Math.round(Math.max(top + 120 + cats.height + pad, width / spec.aspect)) : natural;
  const plot: Box = { x: left, y: top, width: plotW, height: Math.max(10, height - top - cats.height - pad) };
  const f: Frame = { spec, domain, fmt, plot };
  const yOf = scaleY(domain, plot);
  const xs = spec.categories.map((_, i) => plot.x + band * (i + 0.5));
  const placer = new LabelPlacer({ x: 0, y: 0, width, height: plot.y + plot.height + 2 });

  let body = unitCaption(spec, pad, pad + 9, 'start') + drawGridY(f);
  if (kind === 'bar') body += drawBars(f, yOf, xs, band, placer);
  else if (kind === 'stacked') body += drawStacked(f, yOf, xs, band, placer);
  else body += drawLines(f, yOf, xs, placer);
  body += drawCategories(cats, xs, plot.y + plot.height);
  return { width, height, body };
}

/* ---------- Horizontal bars ---------- */

function renderHorizontal(spec: HeldSpec, size?: ChartBox): Drawing {
  const range = dataRange(spec);
  const domain = niceDomain(range.lo, range.hi, { min: spec.yMin, max: spec.yMax }, ticksFor(size && size.width / 2));
  const fmt = valueFormatter(spec.series, spec);
  const pad = padOf(size);
  const width = size ? size.width : WIDTH;
  const maxCatW = size ? Math.min(MAX_CAT_W, width * 0.3) : MAX_CAT_W;
  const st = CHART_TEXT.cat;
  const catLines = spec.categories.map((c) => (size ? [ellipsize(c, maxCatW, st)] : wrap(c, maxCatW, st).slice(0, 2).map((l) => ellipsize(l, maxCatW, st))));
  const labelW = maxOf(catLines.flat().map((l) => measure(l, st)), 0);
  const n = spec.series.length;
  const left = pad + labelW + (size ? 8 : 12);
  const valuesW = spec.showValues
    ? maxOf([...spec.series.flatMap((s) => s.values), ...(spec.hold?.y ?? [])].map((v) => measure(fmtValue(spec, fmt, v), CHART_TEXT.val)), 0) + 8
    : 0;
  const top = pad + (spec.unit ? 18 : 4);
  const minRow = maxOf(catLines.map((ls) => ls.length * 13 + 12), Math.max(30, n * 16 + 14));
  const axisH = size ? 20 : 24;
  const natural = top + spec.categories.length * minRow + axisH + pad;
  const height = size ? size.height : spec.aspect ? Math.round(Math.max(natural, width / spec.aspect)) : natural;
  const band = Math.max(1, height - top - axisH - pad) / spec.categories.length;
  const plot: Box = { x: left, y: top, width: width - left - pad - valuesW, height: band * spec.categories.length };
  const xOf = (v: number): number => plot.x + ((clamp(domain, v) - domain.min) / (domain.max - domain.min)) * plot.width;
  const x0 = xOf(0);

  let body = unitCaption(spec, width - pad, pad + 9, 'end');
  for (const t of domain.ticks) {
    const x = xOf(t);
    body += line(t === 0 ? 'ch-axis' : 'ch-grid', x, plot.y, x, plot.y + plot.height);
    body += text(x, plot.y + plot.height + 16, fmtTick(domain, t), 'ch-tick', 'middle');
  }
  if (!domain.ticks.includes(clamp(domain, 0))) body += line('ch-axis', x0, plot.y, x0, plot.y + plot.height);

  const gap = size && band < n * 8 ? 0 : BAR_GAP;
  const thick = Math.max(1, Math.min(22, (band * (n > 1 ? 0.78 : 0.56) - (n - 1) * gap) / n));
  const groupH = n * thick + (n - 1) * gap;
  const every = size ? Math.max(1, Math.ceil(12 / band)) : 1;
  const placer = new LabelPlacer();
  let labels = '';
  catLines.forEach((ls, i) => {
    if (i % every !== 0) return;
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
      const y = plot.y + band * (i + 0.5) - groupH / 2 + si * (thick + gap);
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
  return { width, height, body };
}

/* ---------- Legend ---------- */

function seriesMarks(spec: ChartSpec): LegendMark[] {
  if (spec.series.length < 2) return [];
  const lineKind = spec.kind === 'line' || spec.kind === 'area';
  return spec.series.map((s, i) => {
    const cls = seriesClass(s, i);
    const swatch = lineKind
      ? `<path class="ch-line ${cls}" d="M3 6H33"/><circle class="ch-dot ${cls}" cx="18" cy="6" r="3"/>`
      : `<rect class="ch-bar ${cls}" x="10" y="0" width="16" height="12" rx="2"/>`;
    return { swatch, label: s.name };
  });
}

function legendMarks(spec: ChartSpec): LegendMark[] {
  if (!spec.legend) return [];
  switch (spec.kind) {
    case 'pie':
    case 'donut':
      return pieMarks(spec);
    case 'scatter':
      return scatterMarks(spec);
    case 'radar':
      return radarMarks(spec);
    case 'combo':
      return [
        /* A query without `split` makes one series without a name. */
        ...spec.series.flatMap((s, i) => (s.name === '' ? [] : [{ swatch: `<rect class="ch-bar ${seriesClass(s, i)}" x="10" y="0" width="16" height="12" rx="2"/>`, label: s.name }])),
        accumulatedMark(),
      ];
    case 'funnel':
    case 'heatmap':
      return [];
    default:
      return seriesMarks(spec);
  }
}

function drawKind(spec: HeldSpec, size?: ChartBox): Drawing {
  switch (spec.kind) {
    case 'pie':
    case 'donut':
      return drawPie(spec, size);
    case 'hbar':
      return renderHorizontal(spec, size);
    case 'bar':
    case 'stacked':
    case 'line':
    case 'area':
      return renderVertical(spec, spec.kind, size);
    case 'combo':
      return drawCombo(spec, size);
    case 'scatter':
      return drawScatter(spec, size);
    case 'radar':
      return drawRadar(spec, size);
    case 'funnel':
      return drawFunnel(spec, size);
    case 'heatmap':
      return drawHeatmap(spec, size);
  }
}

export async function renderChart(spec: ChartSpec & { datasets?: Datasets }): Promise<RenderedDiagram> {
  const { spec: chart, warnings } = resolveChart(spec, spec.datasets);
  const { width, height, body } = drawKind(chart);
  const legend = legendHtml(legendMarks(chart).map((m) => ({ html: `<svg viewBox="0 0 36 12">${m.swatch}</svg>`, label: m.label })));
  const out: RenderedDiagram = { svg: svgDoc(width, height, body, { kind: 'chart' }), width, height, legend };
  return warnings.length > 0 ? { ...out, warnings: warnings.map(chartNotice) } : out;
}

/* ---------- A chart inside a box ---------- */

const TITLE_H = 18;
const LEGEND_ROW = 15;
const HOOKS = / data-(?:path|box)="[^"]*"| class="oak-node"| oak-node(?=")/g;

function legendRows(marks: readonly LegendMark[], width: number): { svg: string; height: number } {
  let x = 6;
  let y = 0;
  let svg = '';
  for (const m of marks) {
    const label = ellipsize(m.label, width - 40, CHART_TEXT.tick);
    const w = 24 + measure(label, CHART_TEXT.tick) + 10;
    if (x + w > width && x > 6) {
      x = 6;
      y += LEGEND_ROW;
    }
    svg += `<g transform="translate(${r(x)} ${r(y + 3)}) scale(0.6)">${m.swatch}</g>${text(x + 25, y + 10, label, 'ch-tick', 'start')}`;
    x += w;
  }
  return { svg, height: marks.length > 0 ? y + LEGEND_ROW : 0 };
}

export type BoxChart = Partial<Omit<ChartSpec, 'type' | 'kind'>> & Pick<ChartSpec, 'kind'>;

/** A resolved chart in exactly `size`, with its title and legend inside. `empty`: what a chart without data says. */
export function chartBody(spec: HeldSpec, { width, height }: ChartBox, empty?: string): string {
  const titleH = spec.title ? TITLE_H : 0;
  const title = spec.title ? text(6, 13, ellipsize(spec.title, width - 12, CHART_TEXT.name), 'ch-name', 'start') : '';
  const blank = isBlankChart({ ...spec, data: undefined });
  const marks = blank ? { svg: '', height: 0 } : legendRows(legendMarks(spec), width);
  const legend = marks.height <= (height - titleH) * 0.35 ? marks : { svg: '', height: 0 };
  const inner = { width, height: height - titleH - legend.height };
  const none = empty ?? chartTexts(drawLang()).noData;
  const body = blank
    ? wrap(none, width - 16, CHART_TEXT.cat)
        .map((row, i) => text(width / 2, titleH + inner.height / 2 + i * 14, row, 'ch-cat', 'middle'))
        .join('')
    : `<g transform="translate(0 ${titleH})">${drawKind(spec, inner).body}</g>`;
  const foot = legend.svg ? `<g transform="translate(0 ${r(height - legend.height)})">${legend.svg}</g>` : '';
  return title + body.replace(HOOKS, '') + foot;
}

/** The chart of a free shape: exactly the size of `size`, with its title and legend inside. */
export function drawChartAt(chart: BoxChart, size: ChartBox, datasets?: Datasets): { svg: string; width: number; height: number } {
  const full: ChartSpec = { type: 'chart', categories: [], series: [], showValues: true, legend: true, iconColor: 'theme', ...chart };
  const { spec } = resolveChart(full, datasets);
  const { width, height } = size;
  return { svg: svgDoc(width, height, chartBody(spec, size), { kind: 'chart' }), width, height };
}
