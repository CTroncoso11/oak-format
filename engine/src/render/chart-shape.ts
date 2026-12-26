import type { ChartSpec } from '../types.js';
import { chartTexts } from '../i18n/chart.js';
import { queryRuleProblems } from '../model/data/query-rules.js';
import { applyChange } from '../model/data/rows.js';
import type { DataQuery, Dataset, RowChange } from '../model/data/types.js';
import { definitionsIn } from '../model/look/definitions.js';
import { isObject, type JsonObject } from '../model/model.js';
import { CHART_KINDS, type ChartKind } from '../model/parts/chart.js';
import { stepsWithActions } from '../model/scene/groups.js';
import { walkJsonActions } from '../model/scene/walk.js';
import { langOf } from '../size/node.js';
import { chartShapeSize } from '../size/shape.js';
import { r } from '../svg.js';
import { chartBody } from './chart.js';
import { accumulated } from './chart-combo.js';
import { decimalsOf } from './chart-common.js';
import { resolveChart, type ResolvedChart } from './chart-data.js';
import type { HeldSpec, ScaleHold, Span } from './chart-frame.js';
import type { Box } from './geometry.js';
import { drawLang, wordsIn } from '../words.js';
import { chartBackdrop, chartFrame } from './nodes/shape.js';

/* The chart of a free shape: its drawing, and what keeps it comparable while a scene changes its rows. */

const PAD = 6;
const OPEN_ENDED: ReadonlySet<ChartKind> = new Set(['bar', 'hbar', 'line', 'area']);

interface ChartShape {
  kind: ChartKind;
  data?: DataQuery;
  title?: string;
  fill?: boolean;
  radius?: number;
  weight?: 'thin' | 'normal' | 'thick' | number;
}

interface Axes {
  categories: string[];
  series: string[];
}

export interface ChartPlan {
  shape: ChartShape;
  /** The dataset that the chart reads, as the file has it. */
  set?: Dataset;
  /** Whether a scene changes what it reads. */
  moves: boolean;
  /** With the rows of `set`, on the axes and the scale of the whole scene. */
  resolve: (set: Dataset | undefined) => ResolvedChart & { spec: HeldSpec };
}

const isQuery = (v: unknown): v is DataQuery => queryRuleProblems(v).length === 0;
const WEIGHTS = ['thin', 'normal', 'thick'] as const;

function readShape({ chart, data, text, fill, radius, weight }: JsonObject): ChartShape {
  const width = typeof weight === 'number' ? weight : WEIGHTS.find((name) => name === weight);
  return {
    kind: CHART_KINDS.find((kind) => kind === chart) ?? 'bar',
    ...(isQuery(data) ? { data } : {}),
    ...(typeof text === 'string' && text !== '' ? { title: text } : {}),
    ...(fill === true ? { fill } : {}),
    ...(typeof radius === 'number' ? { radius } : {}),
    ...(width !== undefined ? { weight: width } : {}),
  };
}

const isChange = (action: unknown): action is RowChange =>
  isObject(action) && typeof action.data === 'string' && (action.do === 'insert' ? Array.isArray(action.row) : action.do === 'delete' || (action.do === 'update' && isObject(action.cells)));

/** The dataset at the start and after each change of the scene, of its scenarios and of its taps. */
function statesOf(diagram: JsonObject, name: string, start: Dataset): Dataset[] {
  const runs = new Map<string, RowChange[]>();
  for (const { step } of stepsWithActions(diagram)) {
    for (const { action } of walkJsonActions(step)) {
      const change: unknown = action;
      if (!isChange(change) || change.data !== name) continue;
      /* The steps of `animate` follow one another; each scenario and each tap starts again. */
      const run = runOf(diagram, step);
      runs.set(run, [...(runs.get(run) ?? []), change]);
    }
  }
  const states = [start];
  for (const changes of runs.values()) {
    let now = start;
    for (const change of changes) {
      const next = applyChange(now, change);
      if (next !== now) states.push(next);
      now = next;
    }
  }
  return states;
}

function runOf({ animate, scenarios }: JsonObject, step: JsonObject): string {
  if (isObject(animate) && Array.isArray(animate.steps) && animate.steps.includes(step)) return 'animate';
  const list = Array.isArray(scenarios) ? scenarios : [];
  const at = list.findIndex((one) => isObject(one) && Array.isArray(one.steps) && one.steps.includes(step));
  return at >= 0 ? `scenario ${at}` : 'tap';
}

const isNumberName = (name: string): boolean => name.trim() !== '' && Number.isFinite(Number(name));

/** Those of the start in their order and the new ones after them; numbers and dates stay in theirs. */
function union(lists: readonly (readonly string[])[], last: string): string[] {
  const all = [...new Set(lists.flat())];
  if (all.every(isNumberName)) return all.sort((a, b) => Number(a) - Number(b));
  if (all.every((name) => /^\d{4}-\d{2}/.test(name))) return all.sort();
  return [...all.filter((name) => name !== last), ...all.filter((name) => name === last)];
}

function align(spec: ChartSpec, axes: Axes): ChartSpec {
  if (spec.kind === 'heatmap') {
    const from = spec.matrix;
    const at = (y: string, x: string): number | null => from?.values[from.y.indexOf(y)]?.[from.x.indexOf(x)] ?? null;
    return { ...spec, matrix: { x: axes.categories, y: axes.series, values: axes.series.map((y) => axes.categories.map((x) => at(y, x))) } };
  }
  if (spec.kind === 'scatter') return spec;
  const value = (name: string, category: string): number => spec.series.find((one) => one.name === name)?.values[spec.categories.indexOf(category)] ?? 0;
  /* What has no rows yet at the end of the axis is left out, not drawn as 0. */
  const known = OPEN_ENDED.has(spec.kind) ? axes.categories.reduce((last, category, i) => (spec.categories.includes(category) ? i + 1 : last), 0) : axes.categories.length;
  return { ...spec, categories: axes.categories, series: axes.series.map((name) => ({ name, values: axes.categories.slice(0, known).map((category) => value(name, category)) })) };
}

function axesOf(specs: readonly ChartSpec[]): Axes {
  const other = chartTexts(drawLang()).other;
  return {
    categories: union(specs.map((spec) => spec.matrix?.x ?? spec.categories), other),
    series: union(specs.map((spec) => spec.matrix?.y ?? spec.series.map((one) => one.name)), other),
  };
}

const spanOf = (values: readonly number[]): Span | undefined => (values.length === 0 ? undefined : [values.reduce((a, b) => Math.min(a, b)), values.reduce((a, b) => Math.max(a, b))]);

function reachOf(spec: ChartSpec): number[] {
  if (spec.kind === 'scatter') return (spec.points ?? []).map((point) => point.y);
  if (spec.kind === 'heatmap') return (spec.matrix?.values ?? []).flat().filter((v): v is number => v !== null);
  if (spec.kind !== 'stacked') return spec.series.flatMap((one) => one.values);
  return spec.categories.flatMap((_, i) => {
    const column = spec.series.map((one) => one.values[i] ?? 0);
    return [column.filter((v) => v > 0).reduce((a, b) => a + b, 0), column.filter((v) => v < 0).reduce((a, b) => a + b, 0)];
  });
}

function holdOf(specs: readonly ChartSpec[]): ScaleHold {
  const y = spanOf(specs.flatMap(reachOf));
  const x = spanOf(specs.flatMap((spec) => (spec.points ?? []).map((point) => point.x)));
  const total = spanOf(specs.flatMap((spec) => (spec.kind === 'combo' ? accumulated(spec) : [])));
  return { ...(x ? { x } : {}), ...(y ? { y } : {}), ...(total ? { total } : {}) };
}

export function planChart(diagram: JsonObject, shape: JsonObject): ChartPlan {
  const read = readShape(shape);
  const from = read.data?.from;
  const sets = definitionsIn(diagram).datasets;
  const set = from !== undefined && sets && Object.hasOwn(sets, from) ? sets[from] : undefined;
  const at = (rows: Dataset | undefined): ResolvedChart => {
    const spec: ChartSpec = { type: 'chart', format: 3, kind: read.kind, categories: [], series: [], showValues: true, legend: true, iconColor: 'theme', ...(read.title ? { title: read.title } : {}), ...(read.data ? { data: read.data } : {}) };
    return resolveChart(spec, rows && from !== undefined ? { [from]: rows } : undefined);
  };
  const states = set && from !== undefined ? statesOf(diagram, from, set) : [];
  const moves = states.length > 1;
  const fixed = (): ((rows: Dataset | undefined) => ResolvedChart & { spec: HeldSpec }) => {
    const specs = states.map((state) => at(state).spec);
    const axes = axesOf(specs);
    const hold = holdOf(specs.map((spec) => align(spec, axes)));
    return (rows) => {
      const { spec, warnings } = at(rows);
      return { spec: { ...align(spec, axes), hold }, warnings };
    };
  };
  let resolve: ChartPlan['resolve'] | undefined;
  return {
    shape: read,
    ...(set ? { set } : {}),
    moves,
    resolve: (rows) => (resolve ??= moves ? fixed() : at)(rows),
  };
}

export const inDiagramLang = <T>(diagram: JsonObject, draw: () => T): T => wordsIn(langOf(diagram), draw);

const number = (v: unknown): number | undefined => (typeof v === 'number' ? v : undefined);

export function chartShapeBox({ x, y, width, height }: JsonObject): Box {
  const { w, h } = chartShapeSize(number(width), number(height));
  return { x: number(x) ?? 0, y: number(y) ?? 0, width: w, height: h };
}

/** What goes inside the frame, in the units of the drawing: it is all that a scene changes. */
export function chartContent(shape: ChartShape, { spec, warnings }: ResolvedChart, box: Box): string {
  const empty = warnings.includes('chart-unknown-dataset') ? chartTexts(drawLang()).warnings['chart-unknown-dataset'] : undefined;
  const size = { width: box.width - 2 * PAD, height: box.height - 2 * PAD };
  return `${chartBackdrop({ ...shape, kind: 'chart' }, box)}<g transform="translate(${r(box.x + PAD)} ${r(box.y + PAD)})">${chartBody(spec, size, empty)}</g>`;
}

const lerp = (a: number, b: number, share: number): number => a + (b - a) * share;
const valuesOf = ({ series, matrix }: ChartSpec): number[] => [...series.flatMap((one) => one.values), ...(matrix?.values.flat() ?? []).filter((v) => v !== null)];

/** Part of the way from one chart to another with the same axes: bars and points move to their new values. */
export function between(a: HeldSpec, b: HeldSpec, share: number): HeldSpec {
  const cell = (from: number | null | undefined, to: number | null): number | null => (to === null || from === null || from === undefined ? to : lerp(from, to, share));
  const { matrix, points } = b;
  return {
    ...b,
    decimals: Math.max(0, ...[...valuesOf(a), ...valuesOf(b)].map(decimalsOf)),
    series: b.series.map((one, s) => ({ ...one, values: one.values.map((v, i) => lerp(a.series[s]?.values[i] ?? 0, v, share)) })),
    ...(matrix ? { matrix: { ...matrix, values: matrix.values.map((row, y) => row.map((v, x) => cell(a.matrix?.values[y]?.[x], v))) } } : {}),
    ...(points ? { points: points.map((p, i) => ({ ...p, x: lerp(a.points?.[i]?.x ?? p.x, p.x, share), y: lerp(a.points?.[i]?.y ?? p.y, p.y, share) })) } : {}),
  };
}

/** The frame and the chart of a shape, with the notices of its data. */
export function drawChartShape(diagram: JsonObject, shape: JsonObject, box: Box): { svg: string; warnings: string[] } {
  return inDiagramLang(diagram, () => {
    const plan = planChart(diagram, shape);
    const resolved = plan.resolve(plan.set);
    const texts = chartTexts(drawLang()).warnings;
    const name = typeof shape.id === 'string' ? shape.id : '';
    return {
      svg: `${chartFrame({ ...plan.shape, kind: 'chart' }, box)}<g data-slot="chart">${chartContent(plan.shape, resolved, box)}</g>`,
      warnings: resolved.warnings.map((code) => `${code}: ${texts[code]} (${name})`),
    };
  });
}
