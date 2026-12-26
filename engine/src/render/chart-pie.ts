import type { ChartSpec, RenderedDiagram } from '../types.js';
import { legendHtml, r, svgDoc, text, type LegendItem } from '../svg.js';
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
  shares: number[];
  boxes: Box[];
}

function drawPie(spec: ChartSpec, si: number, cx: number, cy: number, ro: number, name: string | undefined): PieOut {
  const values = spec.series[si]?.values ?? [];
  const donut = spec.kind === 'donut';
  const ri = donut ? ro * HOLE : 0;
  const clean = values.map((v) => (Number.isFinite(v) && v > 0 ? v : 0));
  const total = clean.reduce((a, b) => a + b, 0);
  const shares = clean.map((v) => (total > 0 ? v / total : 0));
  const placer = new LabelPlacer();
  let slices = '';
  let labels = '';
  let a = -Math.PI / 2;

  if (total === 0) {
    slices = `<path class="ch-empty" d="${slicePath(cx, cy, ro, ri, 0, Math.PI * 2)}"/>`;
  }
  shares.forEach((share, i) => {
    if (share <= 0) return;
    const a1 = a + share * Math.PI * 2;
    const slice = `<path class="ch-slice ${colorClass(i)}" d="${slicePath(cx, cy, ro, ri, a, a1)}"/>`;
    slices += part(`series.${si}.values.${i}`, sliceBox(cx, cy, ro, ri, a, a1), slice);
    if (spec.showValues) {
      const mid = (a + a1) / 2;
      const label = pct(share);
      const inside = polar(cx, cy, donut ? (ro + ri) / 2 : ro * 0.64, mid);
      const yb = baseline(inside.y, CHART_TEXT.val);
      const box = labelBox(inside.x, yb, label, CHART_TEXT.val, 'middle');
      const room = a1 - a >= MIN_INSIDE && (donut ? measure(label, CHART_TEXT.val) < (ro - ri) * 1.6 : true);
      if (room && placer.tryPlace(box)) {
        const cls = 'ch-val ch-val-in';
        labels += part(`categories.${i}`, box, text(inside.x, yb, label, cls, 'middle'));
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
          labels += part(`categories.${i}`, span, leader + text(lx + (right ? 2 : -2), lb, label, 'ch-val', right ? 'start' : 'end'));
        }
      }
    }
    a = a1;
  });

  let centre = '';
  if (donut) {
    centre += text(cx, cy + 4, withUnit(valueFormatter(spec.series)(total), spec.unit), 'ch-total', 'middle');
    centre += text(cx, cy + 20, 'Total', 'ch-caption', 'middle');
  }
  const nameY = cy + ro + (spec.showValues ? 34 : 24);
  const caption = name ? text(cx, nameY, name, 'ch-name', 'middle') : '';
  const boxes: Box[] = [{ x: cx - ro, y: cy - ro, width: ro * 2, height: ro * 2 }];
  if (name) boxes.push(labelBox(cx, nameY, name, CHART_TEXT.name, 'middle'));
  return { svg: `<g class="ch-pie">${slices}${labels}${centre}${caption}</g>`, shares, boxes };
}

export function renderPie(spec: ChartSpec): RenderedDiagram {
  const n = spec.series.length;
  const multi = n > 1;
  const ro = multi ? 100 : 130;
  const cell = 2 * ro + 2 * OUTSIDE;
  const width = PAD * 2 + n * cell + (n - 1) * GAP;
  const nameH = multi ? 34 : 0;
  const natural = PAD * 2 + 2 * ro + (spec.showValues ? 40 : 16) + nameH;
  const height = spec.aspect ? Math.max(natural, width / spec.aspect) : natural;
  const cy = PAD + (spec.showValues ? 20 : 8) + ro + (height - natural) / 2;

  let body = '';
  let first: number[] = [];
  spec.series.forEach((s, i) => {
    const cx = PAD + i * (cell + GAP) + cell / 2;
    const out = drawPie(spec, i, cx, cy, ro, multi ? s.name : undefined);
    if (i === 0) first = out.shares;
    body += seriesGroup(i, out.boxes, out.svg);
  });

  const fmt = valueFormatter(spec.series);
  const items: LegendItem[] = spec.categories.map((cat, i) => {
    const swatch = `<svg viewBox="0 0 36 12"><rect class="ch-slice ${colorClass(i)}" x="10" y="0" width="16" height="12" rx="2"/></svg>`;
    const v = spec.series[0]?.values[i] ?? 0;
    const share = pct(first[i] ?? 0);
    const label = multi ? cat : spec.unit === '%' ? `${cat} · ${share}` : `${cat} · ${withUnit(fmt(v), spec.unit)} (${share})`;
    return { html: swatch, label };
  });
  const legend = spec.legend ? legendHtml(items) : '';
  return { svg: svgDoc(width, height, body, { kind: 'chart' }), width, height, legend };
}
