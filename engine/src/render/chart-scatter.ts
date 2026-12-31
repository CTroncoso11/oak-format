import type { ChartPoint, ChartSpec } from '../types.js';
import { r, text } from '../svg.js';
import { measure } from '../text.js';
import { maxOf, minOf } from './extremes.js';
import { CHART_TEXT, LabelPlacer, baseline, colorClass, drawable, labelBox, niceDomain, part } from './chart-common.js';
import { WIDTH, box, drawGridY, fmtTick, line, padOf, scaleY, ticksFor, unitCaption, type ChartBox, type Drawing, type HeldSpec, type LegendMark } from './chart-frame.js';

const HEIGHT = 340;
const RADIUS = 4.5;

const polygon = (cx: number, cy: number, rad: number, sides: number, turn: number): string =>
  `${Array.from({ length: sides }, (_, k) => {
    const a = turn + (k / sides) * Math.PI * 2;
    return `${k === 0 ? 'M' : 'L'}${r(cx + rad * Math.sin(a))} ${r(cy - rad * Math.cos(a))}`;
  }).join('')}Z`;

const star = (cx: number, cy: number, rad: number, arms: number, inner: number): string =>
  `${Array.from({ length: arms * 2 }, (_, k) => {
    const a = (k / (arms * 2)) * Math.PI * 2;
    const len = k % 2 === 0 ? rad : rad * inner;
    return `${k === 0 ? 'M' : 'L'}${r(cx + len * Math.sin(a))} ${r(cy - len * Math.cos(a))}`;
  }).join('')}Z`;

/** One outline per group, so that the colour is never the only sign. */
const SHAPES: ((cx: number, cy: number, rad: number) => string)[] = [
  (x, y, s) => polygon(x, y, s, 16, 0),
  (x, y, s) => polygon(x, y, s * 1.2, 4, Math.PI / 4),
  (x, y, s) => polygon(x, y, s * 1.3, 3, 0),
  (x, y, s) => polygon(x, y, s * 1.25, 4, 0),
  (x, y, s) => polygon(x, y, s * 1.3, 3, Math.PI),
  (x, y, s) => star(x, y, s * 1.45, 4, 0.45),
  (x, y, s) => polygon(x, y, s * 1.1, 6, 0),
  (x, y, s) => star(x, y, s * 1.45, 5, 0.5),
];

export const markPath = (group: number, cx: number, cy: number, rad: number): string => (SHAPES[group % SHAPES.length] ?? SHAPES[0])?.(cx, cy, rad) ?? '';

export function groupsOf(points: readonly ChartPoint[]): string[] {
  return [...new Set(points.flatMap((p) => (p.group === undefined ? [] : [p.group])))];
}

export function scatterMarks(spec: ChartSpec): LegendMark[] {
  return groupsOf(spec.points ?? []).map((label, i) => ({
    swatch: `<path class="ch-mark ${colorClass(i)}" d="${markPath(i, 18, 6, 4)}"/>`,
    label,
  }));
}

export function drawScatter(spec: HeldSpec, size?: ChartBox): Drawing {
  const points = spec.points ?? [];
  const pad = padOf(size);
  const width = size ? size.width : WIDTH;
  const height = size ? size.height : spec.aspect ? Math.round(Math.max(200, width / spec.aspect)) : HEIGHT;
  const yName = spec.data?.y;
  const xName = spec.data?.x;
  const top = pad + (spec.unit || yName ? 18 : 8);
  const bottom = pad + (xName ? 34 : 20);
  const plotH = Math.max(20, height - top - bottom);
  const extent = (values: number[]): [number, number] => (values.length === 0 ? [0, 1] : [minOf(values), maxOf(values)]);
  const yDomain = niceDomain(...extent([...points.map((p) => p.y), ...(spec.hold?.y ?? [])]), { min: spec.yMin, max: spec.yMax }, ticksFor(size ? plotH : undefined));
  const tickW = Math.max(...yDomain.ticks.map((t) => measure(fmtTick(yDomain, t), CHART_TEXT.tick)));
  const left = pad + tickW + (size ? 8 : 10);
  const plot = box(left, top, width - left - pad - 10, plotH);
  const nice = niceDomain(...extent([...points.map((p) => p.x), ...(spec.hold?.x ?? [])]), {}, size ? ticksFor(plot.width / 2) : 8);
  /* Whole numbers, as hours or units, have no ticks between them. */
  const whole = points.every((p) => Number.isInteger(p.x)) && nice.ticks.some(Number.isInteger);
  const xDomain = whole ? { ...nice, ticks: nice.ticks.filter(Number.isInteger), decimals: 0 } : nice;
  const yOf = scaleY(yDomain, plot);
  const xOf = (v: number): number => plot.x + ((drawable(v) - xDomain.min) / (xDomain.max - xDomain.min)) * plot.width;

  let body = yName ? text(pad, pad + 9, spec.unit ? `${yName} · ${spec.unit}` : yName, 'ch-unit', 'start') : unitCaption(spec, pad, pad + 9, 'start');
  body += drawGridY({ spec, domain: yDomain, fmt: String, plot });
  for (const t of xDomain.ticks) {
    body += line('ch-grid', xOf(t), plot.y, xOf(t), plot.y + plot.height);
    body += text(xOf(t), plot.y + plot.height + 16, fmtTick(xDomain, t), 'ch-tick', 'middle');
  }
  if (xName) body += text(plot.x + plot.width, plot.y + plot.height + 30, xName, 'ch-unit', 'end');

  const groups = groupsOf(points);
  const biggest = maxOf(points.map((p) => p.size ?? 0), 0);
  const placer = new LabelPlacer({ x: 0, y: 0, width, height });
  let labels = '';
  points.forEach((p, i) => {
    const g = p.group === undefined ? 0 : groups.indexOf(p.group);
    const rad = p.size === undefined || biggest <= 0 ? RADIUS : 3 + 6 * Math.sqrt(Math.max(0, p.size) / biggest);
    const x = xOf(p.x);
    const y = Math.min(plot.y + plot.height, Math.max(plot.y, yOf(p.y)));
    body += part(`points.${i}`, box(x - rad, y - rad, rad * 2, rad * 2), `<path class="ch-mark ${colorClass(g)}" d="${markPath(g, x, y, rad)}"/>`);
    if (!spec.showValues || p.label === undefined) return;
    const yb = baseline(y - rad - 7, CHART_TEXT.val);
    const half = measure(p.label, CHART_TEXT.val) / 2 + 1;
    const lx = Math.max(half, Math.min(width - half, x));
    if (placer.tryPlace(labelBox(lx, yb, p.label, CHART_TEXT.val, 'middle'))) labels += text(lx, yb, p.label, 'ch-val ch-val-halo', 'middle');
  });
  return { width, height, body: body + labels };
}
