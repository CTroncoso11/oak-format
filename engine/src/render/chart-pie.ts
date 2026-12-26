import type { ChartSpec } from '../types.js';
import { r, text } from '../svg.js';
import { measure } from '../text.js';
import {
  CHART_TEXT,
  LabelPlacer,
  baseline,
  colorClass,
  decimalsOf,
  formatNumber,
  labelBox,
  part,
  seriesGroup,
  unionBox,
  valueFormatter,
  withUnit,
} from './chart-common.js';
import { percentages } from '../model/data/query.js';
import { DATA_LIMITS } from '../model/data/types.js';
import { chartTexts } from '../i18n/chart.js';
import type { ChartBox, Drawing, HeldSpec, LegendMark } from './chart-frame.js';
import { drawLang } from './lang.js';
import type { Box } from './geometry.js';

const PAD = 10;
const GAP = 40;
const OUTSIDE = 72;
const MIN_INSIDE = 0.34;
const HOLE = 0.6;

function pct(share: number): string {
  const p = share * 100;
  return `${formatNumber(p, p < 10 ? Math.min(1, decimalsOf(Math.round(p * 10) / 10)) : 0)} %`;
}

const positive = (values: readonly number[]): number[] => values.map((v) => (Number.isFinite(v) && v > 0 ? v : 0));

const isFormat3 = (spec: ChartSpec): boolean => (spec.format ?? 0) >= 3;

function sharesOf(spec: ChartSpec, values: readonly number[]): number[] {
  const clean = positive(values);
  const total = clean.reduce((a, b) => a + b, 0);
  if (total === 0) return clean;
  return isFormat3(spec) ? percentages(clean).map((p) => p / 100) : clean.map((v) => v / total);
}

interface Folded {
  spec: HeldSpec;
  /** Index in the file of each part drawn; none for the part that joins the rest. */
  source: (number | undefined)[];
}

/** With `format 3` a pie has at most 6 parts: the largest ones, in their order, and the rest together, with the category that already has the name of the rest. */
export function foldPie(spec: HeldSpec): Folded {
  const all = spec.categories.map((_, i) => i);
  if (!isFormat3(spec) || all.length <= DATA_LIMITS.pieSlices) return { spec, source: all };
  const weight = all.map((i) => spec.series.reduce((acc, s) => acc + Math.max(0, s.values[i] ?? 0), 0));
  const { other } = chartTexts(drawLang());
  const named = all.filter((i) => spec.categories[i] !== other);
  const largest = new Set(named.sort((a, b) => (weight[b] ?? 0) - (weight[a] ?? 0)).slice(0, DATA_LIMITS.pieSlices - 1));
  const kept = all.filter((i) => largest.has(i));
  const rest = all.filter((i) => !largest.has(i));
  const series = spec.series.map((s) => ({
    ...s,
    values: [...kept.map((i) => s.values[i] ?? 0), positive(rest.map((i) => s.values[i] ?? 0)).reduce((a, b) => a + b, 0)],
  }));
  const categories = [...kept.map((i) => spec.categories[i] ?? ''), other];
  return { spec: { ...spec, categories, series }, source: [...kept, undefined] };
}

const polar = (cx: number, cy: number, rad: number, a: number): { x: number; y: number } => ({
  x: cx + rad * Math.cos(a),
  y: cy + rad * Math.sin(a),
});

function slicePath(cx: number, cy: number, ro: number, ri: number, a0: number, a1: number): string {
  if (a1 - a0 >= Math.PI * 2 - 1e-6) {
    const ring = `M${r(cx + ro)} ${r(cy)}A${r(ro)} ${r(ro)} 0 1 1 ${r(cx - ro)} ${r(cy)}A${r(ro)} ${r(ro)} 0 1 1 ${r(cx + ro)} ${r(cy)}Z`;
    const hole = ri > 0 ? `M${r(cx + ri)} ${r(cy)}A${r(ri)} ${r(ri)} 0 1 0 ${r(cx - ri)} ${r(cy)}A${r(ri)} ${r(ri)} 0 1 0 ${r(cx + ri)} ${r(cy)}Z` : '';
    return ring + hole;
  }
  const large = a1 - a0 > Math.PI ? 1 : 0;
  const p0 = polar(cx, cy, ro, a0);
  const p1 = polar(cx, cy, ro, a1);
  if (ri <= 0) return `M${r(cx)} ${r(cy)}L${r(p0.x)} ${r(p0.y)}A${r(ro)} ${r(ro)} 0 ${large} 1 ${r(p1.x)} ${r(p1.y)}Z`;
  const q1 = polar(cx, cy, ri, a1);
  const q0 = polar(cx, cy, ri, a0);
  return `M${r(p0.x)} ${r(p0.y)}A${r(ro)} ${r(ro)} 0 ${large} 1 ${r(p1.x)} ${r(p1.y)}L${r(q1.x)} ${r(q1.y)}A${r(ri)} ${r(ri)} 0 ${large} 0 ${r(q0.x)} ${r(q0.y)}Z`;
}

/** Bounding box of a slice: arc samples on both radii (the centre for a full pie). */
function sliceBox(cx: number, cy: number, ro: number, ri: number, a0: number, a1: number): Box {
  const steps = Math.max(2, Math.ceil(((a1 - a0) / Math.PI) * 16));
  const pts = Array.from({ length: steps + 1 }, (_, k) => a0 + ((a1 - a0) * k) / steps).flatMap((a) => [polar(cx, cy, ro, a), polar(cx, cy, ri, a)]);
  const x = Math.min(...pts.map((p) => p.x));
  const y = Math.min(...pts.map((p) => p.y));
  return { x, y, width: Math.max(...pts.map((p) => p.x)) - x, height: Math.max(...pts.map((p) => p.y)) - y };
}

interface PieOut {
  svg: string;
  boxes: Box[];
}

function drawOne({ spec, source }: Folded, si: number, cx: number, cy: number, ro: number, name: string | undefined, compact: boolean): PieOut {
  const values = spec.series[si]?.values ?? [];
  const donut = spec.kind === 'donut';
  const ri = donut ? ro * HOLE : 0;
  const total = positive(values).reduce((a, b) => a + b, 0);
  const shares = sharesOf(spec, values);
  const sweeps = positive(values).map((v) => (total > 0 ? v / total : 0));
  const path = (i: number, of: (index: number) => string): string => {
    const at = source[i];
    return at === undefined ? '' : of(at);
  };
  const hook = (i: number, b: Box | undefined, inner: string, of: (index: number) => string): string => part(path(i, of), source[i] === undefined ? undefined : b, inner);
  const placer = new LabelPlacer();
  if (compact && name) placer.reserve(labelBox(cx, cy + ro + 14, name, CHART_TEXT.name, 'middle'));
  let slices = '';
  let labels = '';
  let a = -Math.PI / 2;

  if (total === 0) {
    slices = `<path class="ch-empty" d="${slicePath(cx, cy, ro, ri, 0, Math.PI * 2)}"/>`;
  }
  sweeps.forEach((sweep, i) => {
    if (sweep <= 0) return;
    const share = shares[i] ?? 0;
    const a1 = a + sweep * Math.PI * 2;
    const slice = `<path class="ch-slice ${colorClass(i)}" d="${slicePath(cx, cy, ro, ri, a, a1)}"/>`;
    slices += hook(i, sliceBox(cx, cy, ro, ri, a, a1), slice, (at) => `series.${si}.values.${at}`);
    if (spec.showValues) {
      const mid = (a + a1) / 2;
      const label = pct(share);
      const inside = polar(cx, cy, donut ? (ro + ri) / 2 : ro * 0.64, mid);
      const yb = baseline(inside.y, CHART_TEXT.val);
      const box = labelBox(inside.x, yb, label, CHART_TEXT.val, 'middle');
      const room = a1 - a >= MIN_INSIDE && (!compact || measure(label, CHART_TEXT.val) < ro * 0.6) && (donut ? measure(label, CHART_TEXT.val) < (ro - ri) * 1.6 : true);
      if (room && placer.tryPlace(box)) {
        const cls = 'ch-val ch-val-in';
        labels += hook(i, box, text(inside.x, yb, label, cls, 'middle'), (at) => `categories.${at}`);
      } else {
        const right = Math.cos(mid) >= 0;
        const p0 = polar(cx, cy, ro + 2, mid);
        const p1 = polar(cx, cy, ro + 12, mid);
        const lx = p1.x + (right ? 8 : -8);
        const lb = baseline(p1.y, CHART_TEXT.val);
        const outside = labelBox(lx + (right ? 2 : -2), lb, label, CHART_TEXT.val, right ? 'start' : 'end');
        if (placer.tryPlace(outside)) {
          const leader = `<path class="ch-leader" d="M${r(p0.x)} ${r(p0.y)}L${r(p1.x)} ${r(p1.y)}H${r(lx)}"/>`;
          const span = unionBox([outside, { x: Math.min(p0.x, p1.x, lx), y: Math.min(p0.y, p1.y), width: Math.abs(Math.max(p0.x, p1.x, lx) - Math.min(p0.x, p1.x, lx)), height: Math.abs(p1.y - p0.y) }]);
          labels += hook(i, span, leader + text(lx + (right ? 2 : -2), lb, label, 'ch-val', right ? 'start' : 'end'), (at) => `categories.${at}`);
        }
      }
    }
    a = a1;
  });

  let centre = '';
  if (donut) {
    const sum = withUnit(valueFormatter(spec.series, spec)(total), spec.unit);
    const roomy = !compact || (measure(sum, CHART_TEXT.total) <= ri * 1.8 && ri >= 26);
    centre += text(cx, cy + 4, sum, roomy ? 'ch-total' : 'ch-val ch-val-total', 'middle');
    if (roomy) centre += text(cx, cy + 20, compact ? chartTexts(drawLang()).total : 'Total', 'ch-caption', 'middle');
  }
  const nameY = cy + ro + (compact ? 14 : spec.showValues ? 34 : 24);
  const caption = name ? text(cx, nameY, name, 'ch-name', 'middle') : '';
  const boxes: Box[] = [{ x: cx - ro, y: cy - ro, width: ro * 2, height: ro * 2 }];
  if (name) boxes.push(labelBox(cx, nameY, name, CHART_TEXT.name, 'middle'));
  return { svg: `<g class="ch-pie">${slices}${labels}${centre}${caption}</g>`, boxes };
}

export function pieMarks(source: HeldSpec): LegendMark[] {
  const { spec } = foldPie(source);
  const multi = spec.series.length > 1;
  const fmt = valueFormatter(spec.series, spec);
  const shares = sharesOf(spec, spec.series[0]?.values ?? []);
  return spec.categories.map((cat, i) => {
    const swatch = `<rect class="ch-slice ${colorClass(i)}" x="10" y="0" width="16" height="12" rx="2"/>`;
    const v = spec.series[0]?.values[i] ?? 0;
    const share = pct(shares[i] ?? 0);
    const label = multi ? cat : spec.unit === '%' ? `${cat} · ${share}` : `${cat} · ${withUnit(fmt(v), spec.unit)} (${share})`;
    return { swatch, label };
  });
}

export function drawPie(source: HeldSpec, size?: ChartBox): Drawing {
  const folded = foldPie(source);
  const { spec } = folded;
  const n = spec.series.length;
  const multi = n > 1;
  const nameH = multi ? (size ? 18 : 34) : 0;
  const full = multi ? 100 : 130;
  const cell = size ? (size.width - PAD * 2) / n : 2 * full + 2 * OUTSIDE;
  const tall = size ? size.height - PAD * 2 - nameH - (spec.showValues ? 16 : 0) : 0;
  const ro = size ? Math.max(12, Math.min(cell / 2 - (spec.showValues ? 40 : 4), tall / 2)) : full;
  const gap = size ? 0 : GAP;
  const width = size ? size.width : PAD * 2 + n * cell + (n - 1) * GAP;
  const natural = PAD * 2 + 2 * ro + (spec.showValues ? 40 : 16) + nameH;
  const height = size ? size.height : spec.aspect ? Math.max(natural, width / spec.aspect) : natural;
  const cy = size ? (height - nameH) / 2 : PAD + (spec.showValues ? 20 : 8) + ro + (height - natural) / 2;

  let body = '';
  spec.series.forEach((s, i) => {
    const cx = PAD + i * (cell + gap) + cell / 2;
    const out = drawOne(folded, i, cx, cy, ro, multi ? s.name : undefined, size !== undefined);
    body += seriesGroup(i, out.boxes, out.svg);
  });
  return { width, height, body };
}
