import { modelTexts } from '../../i18n/model.js';
import type { Json, JsonObject } from '../model.js';
import { getAt, listAt, objectAt, produce, removeAll } from '../path.js';
import { insertNear, objects, str, strings } from './common.js';
import type { PartDescriptor, PartEdit } from './types.js';

/** What a chart path points at: a whole series, one value (series × category) or a category column. */
export type ChartPart = { role: 'series'; s: number } | { role: 'value'; s: number; c: number } | { role: 'category'; c: number };

const SERIES = /^series\.(\d+)$/;
const VALUE = /^series\.(\d+)\.values\.(\d+)$/;
const CATEGORY = /^categories\.(\d+)$/;
const POINT = /^points\.(\d+)$/;

/** The index of the point of a scatter at `path`, when there is one. */
const pointIn = (doc: JsonObject, path: string): number | undefined => {
  const at = POINT.exec(path);
  return at && getAt(doc, path) !== undefined ? Number(at[1]) : undefined;
};

export function chartPart(path: string): ChartPart | undefined {
  const v = VALUE.exec(path);
  if (v) return { role: 'value', s: Number(v[1]), c: Number(v[2]) };
  const s = SERIES.exec(path);
  if (s) return { role: 'series', s: Number(s[1]) };
  const c = CATEGORY.exec(path);
  return c ? { role: 'category', c: Number(c[1]) } : undefined;
}

const seriesCount = (doc: JsonObject): number => objects(doc.series).length;
const categoryCount = (doc: JsonObject): number => strings(doc.categories).length;

function partIn(doc: JsonObject, path: string): ChartPart | undefined {
  const p = chartPart(path);
  if (!p) return undefined;
  const rowOk = p.role === 'category' || objectAt(doc, `series.${p.s}`) !== undefined;
  const colOk = p.role === 'series' || p.c < categoryCount(doc);
  return rowOk && colOk ? p : undefined;
}

const partsIn = (doc: JsonObject, paths: readonly string[]): ChartPart[] => paths.flatMap((p) => partIn(doc, p) ?? []);
const uniq = (xs: readonly number[]): number[] => [...new Set(xs)].sort((a, b) => a - b);
const rowOf = (p: ChartPart): number[] => (p.role === 'category' ? [] : [p.s]);
const columnOf = (p: ChartPart): number[] => (p.role === 'series' ? [] : [p.c]);
/** Series removed / copied as a whole (only `series.S` selects a row; a value stands for its column). */
const rowsOf = (parts: readonly ChartPart[]): number[] => uniq(parts.flatMap((p) => (p.role === 'series' ? [p.s] : [])));
const columnsOf = (parts: readonly ChartPart[]): number[] => uniq(parts.flatMap(columnOf));

export const seriesName = (doc: JsonObject, s: number): string => str(objectAt(doc, `series.${s}`)?.name) || `${modelTexts().chart.series} ${s + 1}`;
export const categoryName = (doc: JsonObject, c: number): string => str(getAt(doc, `categories.${c}`)) || `${modelTexts().chart.category} ${c + 1}`;
export const pointName = (doc: JsonObject, s: number, c: number): string => `${seriesName(doc, s)} · ${categoryName(doc, c)}`;

function freshName(base: string, taken: readonly string[]): string {
  let n = taken.length + 1;
  while (taken.includes(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

/** The values array of a series in a draft, padded with zeros up to `length`. */
function valuesIn(series: JsonObject, length: number): Json[] {
  const values = Array.isArray(series.values) ? series.values : [];
  series.values = values;
  while (values.length < length) values.push(0);
  return values;
}

function eachSeries(draft: JsonObject, fn: (series: JsonObject) => void): void {
  objects(draft.series).forEach(fn);
}

/** Inserts a category column at `at`: the name in `categories` and a 0 in every series. */
export function insertColumn(doc: JsonObject, at: number, name: string): PartEdit | undefined {
  const cats = listAt(doc, 'categories');
  if (!cats) return undefined;
  const index = Math.max(0, Math.min(at, cats.length));
  const next = produce(doc, (d) => {
    listAt(d, 'categories')?.splice(index, 0, name);
    eachSeries(d, (s) => valuesIn(s, index).splice(index, 0, 0));
  });
  return { doc: next, paths: [`categories.${index}`] };
}

/** Appends a series with its values (padded with zeros to the category count). */
export function insertSeries(doc: JsonObject, name: string, values: readonly number[]): PartEdit {
  const filled = Array.from({ length: categoryCount(doc) }, (_, i) => values[i] ?? 0);
  const index = objects(doc.series).length;
  const next = produce(doc, (d) => {
    if (Array.isArray(d.series)) d.series.push({ name, values: filled });
    else d.series = [{ name, values: filled }];
  });
  return { doc: next, paths: [`series.${index}`] };
}

/** Removes category columns and series; refused (doc unchanged) when it would leave no category or no series. */
export function removeChartParts(doc: JsonObject, rows: readonly number[], columns: readonly number[]): JsonObject {
  const ss = uniq(rows).filter((s) => s < seriesCount(doc));
  const cs = uniq(columns).filter((c) => c < categoryCount(doc));
  if ((ss.length === 0 && cs.length === 0) || ss.length >= seriesCount(doc) || cs.length >= categoryCount(doc)) return doc;
  return produce(doc, (d) => {
    for (const c of [...cs].reverse()) {
      listAt(d, 'categories')?.splice(c, 1);
      eachSeries(d, (s) => {
        if (Array.isArray(s.values) && c < s.values.length) s.values.splice(c, 1);
      });
    }
    const list = listAt(d, 'series');
    for (const s of [...ss].reverse()) list?.splice(s, 1);
  });
}

/** Sets one value, padding the series with zeros when it is shorter than the categories. */
export function setValue(doc: JsonObject, s: number, c: number, value: number): JsonObject | undefined {
  if (!objectAt(doc, `series.${s}`) || c >= categoryCount(doc)) return undefined;
  return produce(doc, (d) => {
    const series = objectAt(d, `series.${s}`);
    if (series) valuesIn(series, c + 1)[c] = value;
  });
}

/** Where a selected path lands after removing series `s` or column `c` (undefined: it was removed). */
export function pathAfterRemoval(path: string, removed: { s: number } | { c: number }): string | undefined {
  const p = chartPart(path);
  if (!p) return path;
  if ('s' in removed) {
    if (p.role === 'category') return path;
    if (p.s === removed.s) return undefined;
    const s = p.s > removed.s ? p.s - 1 : p.s;
    return p.role === 'series' ? `series.${s}` : `series.${s}.values.${p.c}`;
  }
  if (p.role === 'series') return path;
  if (p.c === removed.c) return undefined;
  const c = p.c > removed.c ? p.c - 1 : p.c;
  return p.role === 'category' ? `categories.${c}` : `series.${p.s}.values.${c}`;
}

/** «Serie N» after the selected series (copying its values) or at the end with zeros. */
function addSeries(doc: JsonObject, selected: readonly string[]): PartEdit | undefined {
  const from = partsIn(doc, selected).flatMap(rowOf)[0];
  const after = from === undefined ? undefined : `series.${from}`;
  const src = after === undefined ? undefined : objectAt(doc, after);
  const values: Json = src && Array.isArray(src.values) ? structuredClone(src.values) : strings(doc.categories).map(() => 0);
  const name = freshName(modelTexts().chart.series, objects(doc.series).map((s) => str(s.name)));
  return insertNear(doc, 'series', after, { name, values });
}

/** «Categoría N» after the selected column or at the end. */
function addCategory(doc: JsonObject, selected: readonly string[]): PartEdit | undefined {
  const col = partsIn(doc, selected).flatMap(columnOf)[0];
  return insertColumn(doc, col === undefined ? categoryCount(doc) : col + 1, freshName(modelTexts().chart.category, strings(doc.categories)));
}

function duplicate(doc: JsonObject, paths: readonly string[]): PartEdit | undefined {
  const parts = partsIn(doc, paths);
  const ss = rowsOf(parts);
  const cs = columnsOf(parts);
  if (parts.length === 0) return undefined;
  const next = produce(doc, (d) => {
    for (const c of [...cs].reverse()) {
      listAt(d, 'categories')?.splice(c + 1, 0, modelTexts().parts.copy(categoryName(doc, c)));
      eachSeries(d, (s) => {
        if (Array.isArray(s.values) && c < s.values.length) s.values.splice(c + 1, 0, s.values[c] ?? 0);
      });
    }
    const list = listAt(d, 'series');
    for (const s of [...ss].reverse()) {
      const copy = objectAt(d, `series.${s}`);
      if (!copy || !list) continue;
      list.splice(s + 1, 0, { ...structuredClone(copy), name: modelTexts().parts.copy(str(copy.name)) });
    }
  });
  const row = (s: number): number => s + ss.filter((x) => x < s).length;
  const col = (c: number): number => c + cs.filter((x) => x < c).length;
  const out = parts.map((p) => {
    if (p.role === 'series') return `series.${row(p.s) + 1}`;
    if (p.role === 'category') return `categories.${col(p.c) + 1}`;
    return `series.${row(p.s)}.values.${col(p.c) + 1}`;
  });
  return { doc: next, paths: [...new Set(out)] };
}

export const CHART_KINDS = ['bar', 'hbar', 'stacked', 'line', 'area', 'pie', 'donut', 'combo', 'scatter', 'radar', 'funnel', 'heatmap'] as const;
export type ChartKind = (typeof CHART_KINDS)[number];

export const chartKind = (doc: JsonObject): ChartKind => CHART_KINDS.find((k) => k === doc.kind) ?? 'bar';
export const isPieKind = (kind: ChartKind): boolean => kind === 'pie' || kind === 'donut';
/** Kinds whose marks move along one vertical value axis (bars, line and area points). */
export const isVerticalKind = (kind: ChartKind): boolean => kind === 'bar' || kind === 'line' || kind === 'area';

/** The numbers of a series (anything else counts as 0). */
export function valuesOf(doc: JsonObject, s: number): number[] {
  const values = objectAt(doc, `series.${s}`)?.values;
  return Array.isArray(values) ? values.map((v) => (typeof v === 'number' ? v : 0)) : [];
}

export const hasOnlyIntegers = (doc: JsonObject): boolean => objects(doc.series).every((_, s) => valuesOf(doc, s).every(Number.isInteger));

/** Sets one value as an undoable edit; undefined when nothing would change. */
export function editValue(doc: JsonObject, s: number, c: number, value: number): PartEdit | undefined {
  if (valuesOf(doc, s)[c] === value) return undefined;
  const next = setValue(doc, s, c, value);
  return next && { doc: next, paths: [`series.${s}.values.${c}`] };
}

/* ---------- Value math of the canvas gestures ---------- */

/** The new values of two neighbouring slices (`a` before `b`). */
export interface Transfer {
  a: number;
  b: number;
}

/** Writes the two slices of a pie after moving value between them. */
export function editTransfer(doc: JsonObject, s: number, at: Transfer, to: Transfer): PartEdit | undefined {
  const values = valuesOf(doc, s);
  if (at.a === at.b || (values[at.a] === to.a && values[at.b] === to.b)) return undefined;
  const next = setValue(doc, s, at.a, to.a);
  const done = next && setValue(next, s, at.b, to.b);
  return done && { doc: done, paths: [`series.${s}.values.${at.a}`, `series.${s}.values.${at.b}`] };
}

export function decimalsOf(n: number): number {
  for (let d = 0; d < 6; d++) {
    const scaled = n * 10 ** d;
    if (Math.abs(Math.round(scaled) - scaled) < 1e-7 * Math.max(1, Math.abs(scaled))) return d;
  }
  return 6;
}

export const roundTo = (v: number, decimals: number): number => Number(v.toFixed(decimals));
export const clampTo = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

export const snapValue = (v: number, step: number): number => roundTo(Math.round(v / step) * step, decimalsOf(step));

/** Value span of a pixel rounded down to a power of ten: what Alt-drag rounds to. */
export const freeStep = (perPx: number): number => (perPx > 0 && Number.isFinite(perPx) ? 10 ** Math.floor(Math.log10(perPx)) : 1);

/** Snap step for a value axis whose gridlines are `tickStep` apart: a tenth of it, whole numbers when the data is whole. */
export function valueStep(tickStep: number, integers: boolean): number {
  const tenth = roundTo(tickStep / 10, decimalsOf(tickStep) + 1);
  return integers ? Math.max(1, Math.floor(tenth)) : tenth;
}

/** The dragged value on its grid; a drag that stays within the grid cell of `from` keeps `from` untouched. */
export function settle(from: number, raw: number, step: number): number {
  const to = snapValue(raw, step);
  return to === snapValue(from, step) ? from : to;
}

/** A pie's snap step: a nice fraction of the total (whole numbers when the data is whole). */
export function pieStep(total: number, integers: boolean): number {
  const step = freeStep(total / 100);
  return integers ? Math.max(1, step) : step;
}

/** Moves `delta` from slice b to slice a (negative: the other way) without leaving either below 0; the pair's sum stays. */
export function transfer(va: number, vb: number, delta: number, step: number): Transfer {
  const sum = va + vb;
  const a = clampTo(settle(va, clampTo(va + delta, 0, sum), step), 0, sum);
  const decimals = Math.max(decimalsOf(va), decimalsOf(vb), decimalsOf(step));
  const rounded = roundTo(a, decimals);
  return { a: rounded, b: roundTo(sum - rounded, decimals) };
}

const shown = (v: number | undefined): v is number => v !== undefined && Number.isFinite(v) && v > 0;
export const pieTotal = (values: readonly number[]): number => values.reduce((acc, v) => acc + (shown(v) ? v : 0), 0);

/** Pairs of neighbouring drawn slices (zero slices are not drawn): each pair shares a movable boundary. */
export function pieBoundaries(values: readonly number[]): Transfer[] {
  const drawn = values.flatMap((v, i) => (shown(v) ? [i] : []));
  return drawn.slice(1).map((b, k) => ({ a: drawn[k] ?? 0, b }));
}

export const PIE_START = -Math.PI / 2;

/** Angle where slice `index` starts, clockwise from 12 o'clock as the renderer draws. */
export function pieAngleAt(values: readonly number[], index: number): number {
  const total = pieTotal(values);
  return total > 0 ? PIE_START + (pieTotal(values.slice(0, index)) / total) * Math.PI * 2 : PIE_START;
}

export const chart: PartDescriptor = {
  kind: 'chart',
  role: (doc, path) => (path === '' ? 'root' : pointIn(doc, path) === undefined ? partIn(doc, path)?.role : 'point'),
  name: (doc, path) => {
    const point = pointIn(doc, path);
    if (point !== undefined) return str(objects(doc.points)[point]?.label) || `${modelTexts().chart.series} ${point + 1}`;
    const p = partIn(doc, path);
    if (!p) return str(doc.title);
    if (p.role === 'series') return seriesName(doc, p.s);
    return p.role === 'category' ? categoryName(doc, p.c) : pointName(doc, p.s, p.c);
  },
  get palette() {
    const t = modelTexts().chart;
    return [
      { key: 'series', label: t.series, thumb: 'chart-series' as const },
      { key: 'category', label: t.category, thumb: 'chart-category' as const },
    ];
  },
  add: (doc, key, selected) => {
    if (doc.data !== undefined) return undefined;
    return key === 'series' ? addSeries(doc, selected) : key === 'category' ? addCategory(doc, selected) : undefined;
  },
  remove: (doc, paths) => {
    const points = paths.filter((path) => pointIn(doc, path) !== undefined);
    if (points.length > 0) return removeAll(doc, points);
    const parts = partsIn(doc, paths);
    return removeChartParts(doc, rowsOf(parts), columnsOf(parts));
  },
  duplicate,
  rename: (doc) => doc,
  refs: () => [],
};
