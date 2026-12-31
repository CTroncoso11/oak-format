import type { ChartSeries } from '../types.js';
import { dataBox, r, text } from '../svg.js';
import { ellipsize, measure, wrap, type TextStyle } from '../text.js';
import { maxOf, minOf } from './extremes.js';
import type { Box } from './geometry.js';
import { drawLang } from './lang.js';
import type { Anchor } from './pen.js';

export { ellipsize };

export const PALETTE_SIZE = 8;

export const CHART_TEXT = {
  tick: { size: 10 },
  cat: { size: 11 },
  val: { size: 9.5, weight: 700 },
  unit: { size: 9.5, weight: 600, letterSpacing: 0.08, upper: true },
  total: { size: 22, weight: 900 },
  caption: { size: 9.5, weight: 600, letterSpacing: 0.12, upper: true },
  name: { size: 12, weight: 600 },
} satisfies Record<string, TextStyle>;

export const baseline = (yc: number, style: TextStyle): number => yc + style.size * 0.35;

export function colorClass(index: number): string {
  return `ch-c${index % PALETTE_SIZE}`;
}

export function seriesClass(series: ChartSeries, index: number): string {
  if (series.status === 'prop') return 'ch-prop';
  if (series.status === 'risk') return 'ch-risk';
  return colorClass(index);
}

/** Text on a proposed bar goes on its pale fill; every series colour takes white. */
export const isPale = (series: ChartSeries): boolean => series.status === 'prop';

/* ---------- Numbers (es: 1.234,5 · en: 1,234.5) ---------- */

export function decimalsOf(n: number): number {
  for (let d = 0; d < 6; d++) {
    const scaled = n * 10 ** d;
    if (Math.abs(Math.round(scaled) - scaled) < 1e-7 * Math.max(1, Math.abs(scaled))) return d;
  }
  return 6;
}

/** From here on `toFixed` writes an exponent with all the digits of the machine's number. */
const POWERS_FROM = 1e21;
/** More decimals than these are no longer read one by one. */
const MOST_DECIMALS = 12;

/** `5e24`: what is too large, or too near zero, to write all of its digits. */
function powerText(size: number, point: string): string {
  if (!Number.isFinite(size)) return '∞';
  const [digits = '', power = ''] = size.toExponential(14).split('e');
  return `${digits.replace(/\.?0+$/, '').replace('.', point)}e${Number(power)}`;
}

export function formatNumber(v: number, decimals: number): string {
  const [thousands, point] = drawLang() === 'en' ? [',', '.'] : ['.', ','];
  const size = Math.abs(v);
  const isFar = size >= POWERS_FROM || (size > 0 && size < 1e-6 && decimals > MOST_DECIMALS);
  if (isFar) return `${v < 0 ? '−' : ''}${powerText(size, point ?? '.')}`;
  const fixed = size.toFixed(Math.min(100, decimals));
  const [int = '0', frac] = fixed.split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, thousands);
  const negative = v < 0 && Number(fixed) !== 0;
  return `${negative ? '−' : ''}${grouped}${frac ? `${point}${frac}` : ''}`;
}

const PREFIX_UNIT = /^([A-Z]{0,3}\$|€)$/;

export function withUnit(value: string, unit: string | undefined): string {
  if (!unit) return value;
  if (PREFIX_UNIT.test(unit)) return value.startsWith('−') ? `−${unit}${value.slice(1)}` : `${unit}${value}`;
  return `${value} ${unit}`;
}

/** The decimals that the texts say of numbers on their way to others; the shapes keep all of them. */
export interface SaidDecimals {
  decimals?: number;
}

export const saidOf = ({ decimals }: SaidDecimals): ((v: number) => number) => (decimals === undefined ? (v) => v : (v) => Number(v.toFixed(decimals)));

export function valueFormatter(series: ChartSeries[], on: SaidDecimals = {}): (v: number) => string {
  const said = saidOf(on);
  const values = series.flatMap((s) => s.values.map(said));
  const big = values.some((v) => Math.abs(v) >= 100);
  const shared = Math.min(2, maxOf(values.map(decimalsOf), 0));
  return (v) => formatNumber(said(v), big ? Math.min(1, decimalsOf(said(v))) : shared);
}

/* ---------- Nice axis ---------- */

export interface Domain {
  min: number;
  max: number;
  ticks: number[];
  decimals: number;
}

export function niceStep(raw: number): number {
  const exp = Math.floor(Math.log10(raw));
  const base = 10 ** exp;
  const f = raw / base;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * base;
}

/** A `target` is about 5: only a step smaller than the precision of its numbers would give more ticks than these. */
const MOST_TICKS = 50;
/** The ends of an axis stay inside this, so that neither the axis nor its steps go over the largest number there is. */
const LARGEST = 4e307;
/** Two ends nearer than this have no step between them. */
const LEAST_SPAN = 1e-290;

export const drawable = (v: number): number => Math.max(-LARGEST, Math.min(LARGEST, v));

/** The decimals of a step of `niceStep`; those below a hundred thousandth are taken from its power of ten. */
function stepDecimals(step: number): number {
  if (step >= 1e-5) return decimalsOf(step);
  const power = Math.floor(Math.log10(step) + 1e-9);
  return -power + (Math.abs(step / 10 ** power - 2.5) < 0.01 ? 1 : 0);
}

export function niceDomain(lo: number, hi: number, override: { min?: number; max?: number }, target = 5): Domain {
  let a = drawable(override.min ?? lo);
  let b = drawable(override.max ?? hi);
  if (a > b) [a, b] = [b, a];
  if (a === b) {
    if (a === 0) b = 1;
    else if (a > 0) a = 0;
    else b = 0;
  }
  if (b - a < LEAST_SPAN) b = a + 1;
  const ends = [a, b] as const;
  const step = niceStep((b - a) / target);
  const decimals = stepDecimals(step);
  const round = (v: number): number => (decimals > 100 ? v : Number(v.toFixed(decimals)));
  if (override.min === undefined) a = round(Math.floor(a / step + 1e-9) * step);
  if (override.max === undefined) b = round(Math.ceil(b / step - 1e-9) * step);
  if (!(b > a)) [a, b] = ends;
  const ticks: number[] = [];
  /* Its own small counter: over 2^53 adding one to a number leaves it as it was. */
  const first = Math.ceil(a / step - 1e-9);
  for (let i = 0; i < MOST_TICKS && (first + i) * step <= b + step * 1e-9; i++) {
    const tick = round((first + i) * step);
    if (tick !== ticks.at(-1)) ticks.push(tick);
  }
  return { min: a, max: b, ticks, decimals };
}

/* ---------- Label collision ---------- */

const CELL = 64;
/** A box over more cells than these goes in a list that all the others look at. */
const MOST_CELLS = 64;

const touch = (a: Box, b: Box): boolean => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** The cells of the grid that a box touches, or nothing when there are too many. Two cells with the same key only cost more checks. */
function cellsOf(b: Box): number[] | undefined {
  const [left, right] = [Math.floor(b.x / CELL), Math.floor((b.x + b.width) / CELL)];
  const [top, bottom] = [Math.floor(b.y / CELL), Math.floor((b.y + b.height) / CELL)];
  if (!((right - left + 1) * (bottom - top + 1) <= MOST_CELLS)) return undefined;
  const out: number[] = [];
  for (let x = left; x <= right; x++) for (let y = top; y <= bottom; y++) out.push(x * 65_536 + y);
  return out;
}

/** Keeps the labels in a grid: a chart can have thousands, and each one only looks at those near it. */
export class LabelPlacer {
  private readonly cells = new Map<number, Box[]>();
  private readonly wide: Box[] = [];
  private readonly all: Box[] = [];

  constructor(private readonly bounds?: Box) {}

  fits(b: Box): boolean {
    if (this.bounds) {
      const o = this.bounds;
      if (b.x < o.x || b.y < o.y || b.x + b.width > o.x + o.width || b.y + b.height > o.y + o.height) return false;
    }
    const isTaken = (p: Box): boolean => touch(p, b);
    const cells = cellsOf(b);
    if (!cells) return !this.all.some(isTaken);
    return !this.wide.some(isTaken) && !cells.some((cell) => this.cells.get(cell)?.some(isTaken));
  }

  reserve(b: Box): void {
    this.all.push(b);
    const cells = cellsOf(b);
    if (!cells) this.wide.push(b);
    for (const cell of cells ?? []) {
      const there = this.cells.get(cell);
      if (there) there.push(b);
      else this.cells.set(cell, [b]);
    }
  }

  tryPlace(b: Box): boolean {
    if (!this.fits(b)) return false;
    this.reserve(b);
    return true;
  }
}

export function labelBox(x: number, yBase: number, label: string, style: TextStyle, anchor: Anchor): Box {
  const w = measure(label, style);
  const left = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
  return { x: left - 1, y: yBase - style.size, width: w + 2, height: style.size + 3 };
}

/* ---------- Edit hooks (live panel: groups keyed by their JSON path in the spec) ---------- */

export function unionBox(boxes: readonly Box[]): Box | undefined {
  if (boxes.length === 0) return undefined;
  const x = minOf(boxes.map((b) => b.x));
  const y = minOf(boxes.map((b) => b.y));
  const right = maxOf(boxes.map((b) => b.x + b.width));
  const bottom = maxOf(boxes.map((b) => b.y + b.height));
  return { x, y, width: right - x, height: bottom - y };
}

/** Wraps `inner` in a selectable group for `path`; without a box the markup is returned as is. */
export function part(path: string, box: Box | undefined, inner: string): string {
  return box ? `<g class="oak-node" data-path="${path}" ${dataBox(box)}>${inner}</g>` : inner;
}

/** The `ch-series` group of series `si`, selectable as `series.si` over the union of its marks. */
export function seriesGroup(si: number, boxes: readonly Box[], inner: string): string {
  const box = unionBox(boxes);
  const hook = box ? ` data-path="series.${si}" ${dataBox(box)}` : '';
  return `<g class="ch-series${box ? ' oak-node' : ''}" data-series="${si}"${hook}>${inner}</g>`;
}

/* ---------- Category labels (vertical charts) ---------- */

export const TILT = 35;

export interface CatLayout {
  mode: 'flat' | 'wrap' | 'tilt';
  lines: string[][];
  height: number;
}

export function layoutCategories(cats: string[], band: number): CatLayout {
  const st = CHART_TEXT.cat;
  const max = band - 6;
  if (cats.every((c) => measure(c, st) <= max)) return { mode: 'flat', lines: cats.map((c) => [c]), height: 24 };
  const wrapped = cats.map((c) => wrap(c, max, st));
  if (wrapped.every((ls) => ls.length <= 2 && ls.every((l) => measure(l, st) <= max))) return { mode: 'wrap', lines: wrapped, height: 38 };
  const lines = cats.map((c) => [ellipsize(c, 150, st)]);
  const longest = maxOf(lines.map((ls) => measure(ls[0] ?? '', st)));
  const rad = (TILT * Math.PI) / 180;
  return { mode: 'tilt', lines, height: Math.ceil(longest * Math.sin(rad) + st.size * Math.cos(rad) + 16) };
}

function tiltBox(x: number, yb: number, label: string): Box {
  const rad = (TILT * Math.PI) / 180;
  const w = measure(label, CHART_TEXT.cat);
  const size = CHART_TEXT.cat.size;
  return { x: x - w * Math.cos(rad) - 2, y: yb - size, width: w * Math.cos(rad) + size * Math.sin(rad) + 4, height: w * Math.sin(rad) + size + 4 };
}

export function drawCategories(cl: CatLayout, xs: number[], y: number): string {
  let out = '';
  cl.lines.forEach((ls, i) => {
    const x = xs[i] ?? 0;
    const path = `categories.${i}`;
    if (cl.mode === 'tilt') {
      const yb = y + 14;
      const label = ls[0] ?? '';
      out += part(path, tiltBox(x, yb, label), `<g transform="rotate(-${TILT} ${r(x)} ${r(yb)})">${text(x, yb, label, 'ch-cat', 'end')}</g>`);
      return;
    }
    const boxes = ls.map((l, k) => labelBox(x, y + 16 + k * 13, l, CHART_TEXT.cat, 'middle'));
    out += part(path, unionBox(boxes), ls.map((l, k) => text(x, y + 16 + k * 13, l, 'ch-cat', 'middle')).join(''));
  });
  return out;
}
