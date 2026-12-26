import { columnAt } from './rows.js';
import type { Cell, DataQuery, Dataset } from './types.js';

export type SeriesResult = {
  categories: string[];
  ordered: boolean;
  series: { name: string; values: number[] }[];
};

export type QueryPoint = { x: number; y: number; group?: string; size?: number; label: string };

export type MatrixResult = { xs: string[]; ys: string[]; values: (number | null)[][]; max: number };

export type FlowsResult = {
  nodes: { id: string; title: string; level: number }[];
  links: { from: string; to: string; value: number }[];
};

export type QueryProblem = { key: string; column?: string; code: 'missing' | 'notNumber' | 'noColumn' };

type AxisKind = 'number' | 'date' | 'text';
type Stat = { sum: number; count: number };
type Category = { label: string; value: Cell };

const ISO_DATE = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;

/** Label of the rows without a value. */
const NO_VALUE = '—';
const ZONE = /(?:Z|[+-]\d{2}:?\d{2})$/;
const TEXT_ORDER = new Intl.Collator('es', { numeric: true });

export const clean = (value: number): number => Number(value.toPrecision(15)) || 0;

const decimalPlaces = (value: number): number => {
  const [, fraction = '', exponent = '0'] = /(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(value)) ?? [];
  return Math.min(100, Math.max(0, fraction.length - Number(exponent)));
};

/** A sum with no more decimals than its terms: 100.1 - 100 is 0.1. */
export const add = (a: number, b: number): number => Number((a + b).toFixed(Math.max(decimalPlaces(a), decimalPlaces(b)))) || 0;

const labelOf = (cell: Cell | undefined): string => (cell === null || cell === undefined || cell === '' ? NO_VALUE : String(cell));

const numeric = (cell: Cell | undefined): number | undefined =>
  typeof cell === 'number' && Number.isFinite(cell) ? cell : undefined;

const isIsoDate = (text: string): boolean => ISO_DATE.test(text) && !Number.isNaN(Date.parse(text));

/** A time without a zone is read as UTC, so it compares with a date alone. */
const instant = (text: string): number => Date.parse(text.length > 10 && !ZONE.test(text) ? `${text.replace(' ', 'T')}Z` : text);

export function axisKind(set: Dataset, index: number): AxisKind {
  const column = set.columns[index];
  if (!column) return 'text';
  if (column.type === 'number') return 'number';
  if (column.type !== 'text') return 'text';
  let seen = false;
  for (const row of set.rows) {
    const cell = row[index];
    if (cell === null || cell === undefined || cell === '') continue;
    seen = true;
    if (typeof cell !== 'string' || !isIsoDate(cell)) return 'text';
  }
  return seen ? 'date' : 'text';
}

function compareCategories(a: Category, b: Category, kind: AxisKind): number {
  const blankA = a.value === null || a.value === '';
  const blankB = b.value === null || b.value === '';
  if (blankA || blankB) return Number(blankA) - Number(blankB);
  if (kind === 'number') return Number(a.value) - Number(b.value);
  if (kind === 'date') return instant(a.label) - instant(b.label);
  return TEXT_ORDER.compare(a.label, b.label);
}

export function collectCategories(set: Dataset, index: number, kind: AxisKind): Category[] {
  const found = new Map<string, Category>();
  for (const row of set.rows) {
    const cell = row[index] ?? null;
    const label = labelOf(cell);
    if (!found.has(label)) found.set(label, { label, value: cell });
  }
  const list = [...found.values()];
  if (kind !== 'text') list.sort((a, b) => compareCategories(a, b, kind));
  return list;
}

type Measure = { mode: 'count' } | { mode: 'sum' | 'avg'; at: number };

function measureOf(set: Dataset, q: DataQuery): Measure | undefined {
  if (q.sum !== undefined) {
    const at = columnAt(set, q.sum);
    return at < 0 ? undefined : { mode: 'sum', at };
  }
  if (q.avg !== undefined) {
    const at = columnAt(set, q.avg);
    return at < 0 ? undefined : { mode: 'avg', at };
  }
  return { mode: 'count' };
}

const emptyStat = (): Stat => ({ sum: 0, count: 0 });

function addRow(stat: Stat, row: Cell[], measure: Measure): void {
  if (measure.mode === 'count') {
    stat.sum += 1;
    stat.count += 1;
    return;
  }
  const value = numeric(row[measure.at]);
  if (value === undefined) return;
  stat.sum = add(stat.sum, value);
  stat.count += 1;
}

const statValue = (stat: Stat, mode: Measure['mode']): number => {
  if (mode !== 'avg') return stat.sum;
  return stat.count > 0 ? clean(stat.sum / stat.count) : 0;
};

const combineStats = (stats: readonly Stat[]): Stat =>
  stats.reduce((out, stat) => ({ sum: add(out.sum, stat.sum), count: out.count + stat.count }), emptyStat());

type Shown = { category: Category; cells: Stat[] };

/** Keeps the `top` biggest categories in their order; the others go together at the end. */
function fold(columns: Shown[], top: number, other: string, total: (column: Shown) => number): Shown[] {
  const ranked = columns.filter((column) => column.category.label !== other).sort((a, b) => total(b) - total(a));
  const kept = new Set(ranked.slice(0, top));
  const rest = columns.filter((column) => !kept.has(column));
  const cells = (rest[0]?.cells ?? []).map((_, series) => combineStats(rest.map((column) => column.cells[series] ?? emptyStat())));
  return [...columns.filter((column) => kept.has(column)), { category: { label: other, value: null }, cells }];
}

export function series(set: Dataset, q: DataQuery, other = 'Otros'): SeriesResult {
  const none: SeriesResult = { categories: [], ordered: false, series: [] };
  const byAt = columnAt(set, q.by);
  const splitAt = columnAt(set, q.split);
  const measure = measureOf(set, q);
  if (byAt < 0 || (q.split !== undefined && splitAt < 0) || !measure) return none;
  const byKind = axisKind(set, byAt);
  const categories = collectCategories(set, byAt, byKind);
  if (categories.length === 0) return { ...none, ordered: byKind !== 'text' };
  const splitNames = splitAt < 0 ? [''] : collectCategories(set, splitAt, axisKind(set, splitAt)).map((category) => category.label);
  const catAt = new Map(categories.map((category, index) => [category.label, index]));
  const splitIndex = new Map(splitNames.map((name, index) => [name, index]));
  const stats: Stat[][] = splitNames.map(() => categories.map(emptyStat));
  for (const row of set.rows) {
    const category = catAt.get(labelOf(row[byAt]));
    const split = splitAt < 0 ? 0 : splitIndex.get(labelOf(row[splitAt]));
    if (category === undefined || split === undefined) continue;
    const stat = stats[split]?.[category];
    if (stat) addRow(stat, row, measure);
  }
  let shown: Shown[] = categories.map((category, index) => ({
    category,
    cells: stats.map((line) => line[index] ?? emptyStat()),
  }));
  const total = (column: Shown): number => statValue(combineStats(column.cells), measure.mode);
  const top = q.top !== undefined && Number.isFinite(q.top) ? Math.floor(q.top) : 0;
  const folded = top > 0 && shown.length > top;
  if (folded) shown = fold(shown, top, other, total);
  if (q.sort) {
    const regular = folded ? shown.slice(0, -1) : shown;
    regular.sort(q.sort === 'value' ? (a, b) => total(b) - total(a) : (a, b) => compareCategories(a.category, b.category, byKind));
    shown = folded ? [...regular, ...shown.slice(-1)] : regular;
  }
  return {
    categories: shown.map((column) => column.category.label),
    ordered: byKind !== 'text' && q.sort !== 'value' && !folded,
    series: splitNames.map((name, index) => ({
      name,
      values: shown.map((column) => statValue(column.cells[index] ?? emptyStat(), measure.mode)),
    })),
  };
}

export function points(set: Dataset, q: DataQuery): QueryPoint[] {
  const xAt = columnAt(set, q.x);
  const yAt = columnAt(set, q.y);
  if (xAt < 0 || yAt < 0) return [];
  const colorAt = columnAt(set, q.color);
  const sizeAt = columnAt(set, q.size);
  if ((q.color !== undefined && colorAt < 0) || (q.size !== undefined && sizeAt < 0)) return [];
  const result: QueryPoint[] = [];
  for (const row of set.rows) {
    const x = numeric(row[xAt]);
    const y = numeric(row[yAt]);
    if (x === undefined || y === undefined) continue;
    const point: QueryPoint = { x, y, label: String(row[0] ?? '') };
    if (colorAt >= 0) {
      const group = row[colorAt];
      if (group !== undefined && group !== null && group !== '') point.group = String(group);
    }
    if (sizeAt >= 0) {
      const size = numeric(row[sizeAt]);
      if (size !== undefined) point.size = size;
    }
    result.push(point);
  }
  return result;
}

/** The query of a heatmap in one form: `by` and `split` are its columns and its rows without `x` or `y`, and `color` is an average. */
export function matrixQuery({ by, split, color, sum, avg, count, ...q }: DataQuery): DataQuery {
  const x = q.x ?? by;
  const y = q.y ?? split;
  const measure = color === undefined ? { ...(sum !== undefined && { sum }), ...(avg !== undefined && { avg }), ...(count !== undefined && { count }) } : { avg: color };
  return { ...q, ...(x !== undefined && { x }), ...(y !== undefined && { y }), ...measure };
}

const hasMeasure = ({ sum, avg, count }: DataQuery): boolean => sum !== undefined || avg !== undefined || count === true;

export function matrix(set: Dataset, query: DataQuery): MatrixResult {
  const q = matrixQuery(query);
  const xAt = columnAt(set, q.x);
  const yAt = columnAt(set, q.y);
  const measure = hasMeasure(q) ? measureOf(set, q) : undefined;
  if (xAt < 0 || yAt < 0 || !measure) return { xs: [], ys: [], values: [], max: 0 };
  const xs = collectCategories(set, xAt, axisKind(set, xAt));
  const ys = collectCategories(set, yAt, axisKind(set, yAt));
  const xIndex = new Map(xs.map((category, index) => [category.label, index]));
  const yIndex = new Map(ys.map((category, index) => [category.label, index]));
  const cells: Stat[][] = ys.map(() => xs.map(emptyStat));
  for (const row of set.rows) {
    const xi = xIndex.get(labelOf(row[xAt]));
    const yi = yIndex.get(labelOf(row[yAt]));
    if (xi === undefined || yi === undefined) continue;
    const stat = cells[yi]?.[xi];
    if (stat) addRow(stat, row, measure);
  }
  const values = cells.map((line) => line.map((stat) => (stat.count > 0 ? statValue(stat, measure.mode) : null)));
  let computed = 0;
  for (const line of values) for (const value of line) if (value !== null && value > computed) computed = value;
  const max = q.max !== undefined && Number.isFinite(q.max) ? q.max : computed;
  return { xs: xs.map((category) => category.label), ys: ys.map((category) => category.label), values, max };
}

export function flows(set: Dataset, q: DataQuery): FlowsResult {
  const steps = q.steps && q.steps.length > 0 ? q.steps : q.by !== undefined && q.split !== undefined ? [q.by, q.split] : [];
  if (steps.length === 0) return { nodes: [], links: [] };
  const ats: number[] = [];
  for (const step of steps) {
    const at = columnAt(set, step);
    if (at < 0) return { nodes: [], links: [] };
    ats.push(at);
  }
  const measure = measureOf(set, q);
  if (!measure) return { nodes: [], links: [] };
  const nodes: FlowsResult['nodes'] = ats.flatMap((at, level) =>
    collectCategories(set, at, axisKind(set, at)).map(({ label }) => ({ id: `${level}:${label}`, title: label, level })),
  );
  const links = new Map<string, { from: string; to: string; stat: Stat }>();
  for (const row of set.rows) {
    const ids = ats.map((at, level) => `${level}:${labelOf(row[at])}`);
    ids.slice(1).forEach((to, level) => {
      const from = ids[level] ?? '';
      const key = JSON.stringify([from, to]);
      const link = links.get(key) ?? { from, to, stat: emptyStat() };
      links.set(key, link);
      addRow(link.stat, row, measure);
    });
  }
  const out = [...links.values()]
    .map(({ from, to, stat }) => ({ from, to, value: statValue(stat, measure.mode) }))
    .filter((link) => link.value > 0);
  const linked = new Set(out.flatMap((link) => [link.from, link.to]));
  return { nodes: ats.length > 1 ? nodes.filter((node) => linked.has(node.id)) : nodes, links: out };
}

export function percentages(values: readonly number[]): number[] {
  const safe = values.map((value) => (Number.isFinite(value) && value > 0 ? value : 0));
  const largest = safe.reduce((max, value) => Math.max(max, value), 0);
  if (largest === 0) return safe;
  /* Over the largest first: a sum of huge values does not overflow. */
  const shares = safe.map((value) => value / largest);
  const total = shares.reduce((sum, value) => sum + value, 0);
  const raw = shares.map((value) => Number(((value * 100) / total).toFixed(9)));
  const out = raw.map(Math.floor);
  const left = 100 - out.reduce((sum, value) => sum + value, 0);
  const order = raw
    .map((value, index) => ({ index, rest: Number((value % 1).toFixed(9)) }))
    .sort((a, b) => b.rest - a.rest || a.index - b.index);
  for (const { index } of order.slice(0, left)) out[index] = (out[index] ?? 0) + 1;
  return out;
}

/** What a kind of chart cannot be drawn without: the columns of its axes and the numbers of its marks. */
export function kindProblems(set: Dataset, query: DataQuery, kind: string | undefined): QueryProblem[] {
  if (kind !== 'scatter' && kind !== 'heatmap') return [];
  const missing = (key: string, isThere: boolean): QueryProblem[] => (isThere ? [] : [{ key, code: 'missing' }]);
  const notNumber = (key: 'x' | 'y' | 'color'): QueryProblem[] => {
    const column = set.columns.find(({ name }) => name === query[key]);
    return column && column.type !== 'number' ? [{ key, column: column.name, code: 'notNumber' }] : [];
  };
  const asked = kind === 'heatmap' ? matrixQuery(query) : query;
  const axes = [...missing('x', asked.x !== undefined), ...missing('y', asked.y !== undefined)];
  return kind === 'heatmap' ? [...axes, ...missing('sum', hasMeasure(asked)), ...notNumber('color')] : [...axes, ...notNumber('x'), ...notNumber('y')];
}

export function queryProblems(set: Dataset, q: DataQuery): QueryProblem[] {
  const problems: QueryProblem[] = [];
  const check = (key: string, column: string | undefined, numeric = false): void => {
    if (column === undefined) return;
    if (column === '') {
      problems.push({ key, code: 'missing' });
      return;
    }
    const found = set.columns.find((item) => item.name === column);
    if (!found) problems.push({ key, column, code: 'noColumn' });
    else if (numeric && found.type !== 'number') problems.push({ key, column, code: 'notNumber' });
  };
  if (q.from === '') problems.push({ key: 'from', code: 'missing' });
  check('by', q.by);
  check('sum', q.sum, true);
  check('avg', q.avg, true);
  check('split', q.split);
  check('x', q.x);
  check('y', q.y);
  check('color', q.color);
  check('size', q.size, true);
  if (q.steps !== undefined) {
    if (q.steps.length === 0) problems.push({ key: 'steps', code: 'missing' });
    for (const step of q.steps) check('steps', step);
  }
  if (q.x !== undefined && q.y === undefined) problems.push({ key: 'y', code: 'missing' });
  if (q.y !== undefined && q.x === undefined) problems.push({ key: 'x', code: 'missing' });
  if (q.by === undefined && q.x === undefined && q.y === undefined && q.steps === undefined) {
    problems.push({ key: 'by', code: 'missing' });
  }
  return problems;
}
