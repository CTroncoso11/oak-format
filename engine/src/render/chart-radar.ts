import type { ChartSpec } from '../types.js';
import { r, text, type Anchor } from '../svg.js';
import { chartTexts } from '../i18n/chart.js';
import { CHART_TEXT, baseline, ellipsize, niceDomain, part, seriesClass, seriesGroup, valueFormatter } from './chart-common.js';
import { WIDTH, box, fmtTick, fmtValue, line, padOf, ticksFor, type ChartBox, type Drawing, type HeldSpec, type LegendMark } from './chart-frame.js';
import { drawLang } from './lang.js';
import { maxOf } from './extremes.js';
import type { Box } from './geometry.js';

export const RADAR_AXES = { min: 3, max: 8 } as const;
const HEIGHT = 360;
const DASHES = ['', '7 4', '2 3', '10 3 2 3', '14 5', '4 2 1 2'];

const dash = (i: number): string => {
  const value = DASHES[i % DASHES.length];
  return value ? ` stroke-dasharray="${value}"` : '';
};

export function radarMarks(spec: ChartSpec): LegendMark[] {
  if (spec.series.length < 2) return [];
  return spec.series.map((s, i) => ({ swatch: `<path class="ch-line ${seriesClass(s, i)}" d="M2 6H34"${dash(i)}/>`, label: s.name }));
}

export function drawRadar(spec: HeldSpec, size?: ChartBox): Drawing {
  const width = size ? size.width : WIDTH;
  const height = size ? size.height : spec.aspect ? Math.round(Math.max(240, width / spec.aspect)) : HEIGHT;
  const names = spec.categories.slice(0, RADAR_AXES.max);
  const n = names.length;
  if (n < RADAR_AXES.min) return { width, height, body: text(width / 2, height / 2, chartTexts(drawLang()).radarAxes, 'ch-cat', 'middle') };

  const pad = padOf(size);
  const side = size ? Math.min(70, width * 0.2) : 140;
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.max(16, Math.min(height / 2 - pad - 18, width / 2 - pad - side));
  const all = [...spec.series.flatMap((s) => s.values.slice(0, n)), ...(spec.hold?.y ?? [])];
  const domain = niceDomain(0, maxOf(all, 0), { min: 0, max: spec.yMax }, ticksFor(size ? radius : undefined));
  const fmt = valueFormatter(spec.series, spec);
  const at = (i: number, share: number): { x: number; y: number } => {
    const a = (i / n) * Math.PI * 2;
    return { x: cx + Math.sin(a) * radius * share, y: cy - Math.cos(a) * radius * share };
  };
  const polygon = (shares: number[]): string => `${shares.map((v, i) => `${i === 0 ? 'M' : 'L'}${r(at(i, v).x)} ${r(at(i, v).y)}`).join('')}Z`;
  const shareOf = (v: number): number => Math.min(1, Math.max(0, v / domain.max));

  let body = '';
  for (const t of domain.ticks.filter((v) => v > 0)) body += `<path class="ch-web" d="${polygon(names.map(() => shareOf(t)))}"/>`;
  names.forEach((name, i) => {
    const end = at(i, 1);
    const out = at(i, 1 + 10 / radius);
    const anchor: Anchor = out.x > cx + 8 ? 'start' : out.x < cx - 8 ? 'end' : 'middle';
    const room = anchor === 'middle' ? width / 2 : anchor === 'start' ? width - out.x - 2 : out.x - 2;
    const label = ellipsize(name, room, CHART_TEXT.cat);
    const y = baseline(out.y + (anchor === 'middle' ? (out.y < cy ? -4 : 4) : 0), CHART_TEXT.cat);
    body += line('ch-grid', cx, cy, end.x, end.y) + part(`categories.${i}`, box(out.x - 20, y - 11, 40, 14), text(out.x, y, label, 'ch-cat', anchor));
  });
  spec.series.forEach((s, si) => {
    const cls = seriesClass(s, si);
    const values = names.map((_, i) => s.values[i] ?? 0);
    const boxes: Box[] = [];
    let g = `<path class="ch-radar ${cls}" d="${polygon(values.map(shareOf))}"${dash(si)}/>`;
    values.forEach((v, i) => {
      const p = at(i, shareOf(v));
      const b = box(p.x - 6, p.y - 6, 12, 12);
      boxes.push(b);
      g += part(`series.${si}.values.${i}`, b, `<circle class="ch-dot ${cls}" cx="${r(p.x)}" cy="${r(p.y)}" r="3"/>`);
      if (spec.showValues && spec.series.length === 1) g += text(p.x, p.y - 8, fmtValue(spec, fmt, v), 'ch-val ch-val-halo', 'middle');
    });
    body += seriesGroup(si, boxes, g);
  });
  for (const t of domain.ticks.filter((v) => v > 0)) body += text(cx + 4, cy - radius * shareOf(t) + 11, fmtTick(domain, t), 'ch-tick', 'start');
  return { width, height, body };
}
