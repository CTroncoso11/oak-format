import type { ChartSpec } from '../types.js';
import { r, text } from '../svg.js';
import { measure } from '../text.js';
import { chartTexts } from '../i18n/chart.js';
import { maxOf, minOf } from './extremes.js';
import { CHART_TEXT, LabelPlacer, drawCategories, labelBox, niceDomain, part, valueFormatter, type Domain } from './chart-common.js';
import { drawBars } from './chart-bars.js';
import { WIDTH, box, categoriesFor, drawGridY, fmtTick, fmtValue, padOf, scaleY, ticksFor, type ChartBox, type Drawing, type Frame, type HeldSpec, type LegendMark } from './chart-frame.js';
import { drawLang } from './lang.js';

const LINE_H = 100;
const BARS_H = 200;
const HEAD = 16;
const DOT_R = 3.5;
const TICKS_ROOM = 40;

export const accumulated = (spec: ChartSpec): number[] => {
  let sum = 0;
  return spec.categories.map((_, i) => (sum += spec.series.reduce((acc, s) => acc + (s.values[i] ?? 0), 0)));
};

export const accumulatedMark = (): LegendMark => ({
  swatch: '<path class="ch-line ch-total-line" d="M3 6H33"/><circle class="ch-dot ch-total-line" cx="18" cy="6" r="3"/>',
  label: chartTexts(drawLang()).accumulated,
});

export function drawCombo(spec: HeldSpec, size?: ChartBox): Drawing {
  const pad = padOf(size);
  const n = spec.categories.length;
  const sums = accumulated(spec);
  const bars = spec.series.flatMap((s) => s.values.slice(0, n));
  const free = size ? Math.max(60, size.height - pad * 2 - HEAD * 2 - 22) : undefined;
  const lineH = free === undefined ? LINE_H : free * 0.38;
  const barsH = free === undefined ? BARS_H : free - lineH;
  const domainOf = (values: number[], h: number): Domain =>
    niceDomain(minOf(values, 0), maxOf(values, 0), {}, ticksFor(size ? h : undefined));
  const full = domainOf([...sums, ...(spec.hold?.total ?? [])], lineH);
  /* A panel too low for its ticks keeps those of its ends. */
  const top = lineH < TICKS_ROOM ? { ...full, ticks: [full.min, full.max] } : full;
  const reach = [...bars, ...(spec.hold?.y ?? [])];
  const low = niceDomain(minOf(reach, 0), maxOf(reach, 0), { min: spec.yMin, max: spec.yMax }, ticksFor(size ? barsH : undefined));
  const tickW = Math.max(...[top, low].flatMap((d) => d.ticks.map((t) => measure(fmtTick(d, t), CHART_TEXT.tick))));
  const left = pad + tickW + (size ? 8 : 10);
  const width = size ? size.width : Math.max(WIDTH, left + n * (spec.series.length * 14 + 14) + pad + 6);
  const band = (width - left - pad - 6) / Math.max(1, n);
  const cats = categoriesFor(spec.categories, band, size);
  const xs = spec.categories.map((_, i) => left + band * (i + 0.5));
  const fmt = valueFormatter(spec.series, spec);
  const lineTop = pad + HEAD;
  const barsTop = lineTop + lineH + HEAD;
  const height = size ? size.height : barsTop + barsH + cats.height + pad;
  const linePlot = box(left, lineTop, width - left - pad - 6, lineH);
  const barsPlot = box(left, barsTop, linePlot.width, barsH);
  const frame = (domain: Domain, plot: typeof linePlot): Frame => ({ spec, domain, fmt, plot });
  const yTop = scaleY(top, linePlot);
  const placer = new LabelPlacer();

  const caption = chartTexts(drawLang()).accumulated;
  let body = text(pad, pad + 9, spec.unit ? `${caption} · ${spec.unit}` : caption, 'ch-unit', 'start');
  body += drawGridY(frame(top, linePlot)) + drawGridY(frame(low, barsPlot));
  body += drawBars(frame(low, barsPlot), scaleY(low, barsPlot), xs, band, placer);

  const path = sums.map((v, i) => `${i === 0 ? 'M' : 'L'}${r(xs[i] ?? 0)} ${r(yTop(v))}`).join('');
  body += `<path class="ch-line ch-total-line" d="${path}"/>`;
  sums.forEach((v, i) => {
    const x = xs[i] ?? 0;
    const y = yTop(v);
    body += part(`categories.${i}`, box(x - 7, y - 7, 14, 14), `<circle class="ch-dot ch-total-line" cx="${r(x)}" cy="${r(y)}" r="${DOT_R}"/>`);
    if (!spec.showValues) return;
    const label = fmtValue(spec, fmt, v);
    if (placer.tryPlace(labelBox(x, y - 8, label, CHART_TEXT.val, 'middle'))) body += text(x, y - 8, label, 'ch-val ch-val-halo', 'middle');
  });
  body += drawCategories(cats, xs, barsPlot.y + barsPlot.height);
  return { width, height, body };
}
