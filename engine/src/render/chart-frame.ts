import type { ChartSeries, ChartSpec } from '../types.js';
import { r, text, type Anchor } from '../svg.js';
import { CHART_TEXT, baseline, ellipsize, formatNumber, layoutCategories, withUnit, type CatLayout, type Domain, type SaidDecimals } from './chart-common.js';
import { measure } from '../text.js';
import { maxOf } from './extremes.js';
import type { Box } from './geometry.js';

export const WIDTH = 760;
const SHORT_UNIT = 2;

/** A chart inside a given box (a free shape); without one it takes the size of a page. */
export interface ChartBox {
  width: number;
  height: number;
}

export type Span = readonly [number, number];

/** The values that the scale has to hold besides those drawn: the ones a chart takes during a whole scene. */
export interface ScaleHold {
  x?: Span;
  y?: Span;
  /** The accumulated line of a combo. */
  total?: Span;
}

export type HeldSpec = ChartSpec & { hold?: ScaleHold } & SaidDecimals;

export interface Drawing {
  width: number;
  height: number;
  body: string;
}

/** `swatch` is drawn in a 36 × 12 box. */
export interface LegendMark {
  swatch: string;
  label: string;
}

export interface Frame {
  spec: ChartSpec;
  domain: Domain;
  fmt: (v: number) => string;
  plot: Box;
}

export const padOf = (size: ChartBox | undefined): number => (size ? 6 : 10);

/** How many ticks an axis of `length` pixels takes; the page size keeps 5. */
export const ticksFor = (length: number | undefined): number => (length === undefined ? 5 : Math.min(5, Math.max(2, Math.floor(length / 40))));

export const fmtTick = (d: Domain, v: number): string => formatNumber(v, d.decimals);

export function fmtValue(spec: ChartSpec, fmt: (v: number) => string, v: number): string {
  const s = fmt(v);
  return spec.unit && spec.unit.length <= SHORT_UNIT ? withUnit(s, spec.unit) : s;
}

export const clamp = (d: Domain, v: number): number => Math.min(d.max, Math.max(d.min, v));
export const valueAt = (s: ChartSeries, i: number): number | undefined => s.values[i];
export const scaleY = (d: Domain, plot: Box) => (v: number): number => plot.y + ((d.max - v) / (d.max - d.min)) * plot.height;

export function rect(cls: string, x: number, y: number, w: number, h: number, rx = 2): string {
  return `<rect class="${cls}" x="${r(x)}" y="${r(y)}" width="${r(Math.max(0, w))}" height="${r(Math.max(0, h))}" rx="${Math.max(0, Math.min(rx, w / 2, h / 2))}"/>`;
}

export const box = (x: number, y: number, width: number, height: number): Box => ({ x, y, width: Math.max(0, width), height: Math.max(0, height) });

export const line = (cls: string, x1: number, y1: number, x2: number, y2: number): string =>
  `<path class="${cls}" d="M${r(x1)} ${r(y1)}L${r(x2)} ${r(y2)}"/>`;

export function unitCaption(spec: ChartSpec, x: number, y: number, anchor: Anchor): string {
  return spec.unit ? text(x, y, spec.unit, 'ch-unit', anchor) : '';
}

export function drawGridY(f: Frame): string {
  const { plot, domain } = f;
  const yOf = scaleY(domain, plot);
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

/** In a small box the names never tilt: one in every `step` is written, cut to the room it has. */
export function thinCategories(cats: readonly string[], band: number): CatLayout {
  const widest = maxOf(cats.map((c) => measure(c, CHART_TEXT.cat)), 0);
  const step = Math.max(1, Math.ceil((Math.min(widest, 40) + 4) / band));
  const lines = cats.map((c, i) => [i % step === 0 ? ellipsize(c, band * step - 4, CHART_TEXT.cat) : '']);
  return { mode: 'flat', lines, height: 22 };
}

export const categoriesFor = (cats: string[], band: number, size: ChartBox | undefined): CatLayout =>
  size ? thinCategories(cats, band) : layoutCategories(cats, band);
