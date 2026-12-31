import { sizeTexts } from '../i18n/size.js';
import { DOTTED_CATEGORIES_MAX, DRAWN_MARKS_MAX, LINE_VALUES_PER_MARK, WIREFRAME_HEIGHT_MAX } from '../model/limits.js';
import { isQuery } from '../model/data/names.js';
import { axisKind, collectCategories, matrixQuery } from '../model/data/query.js';
import { columnAt } from '../model/data/rows.js';
import type { DataQuery, Dataset } from '../model/data/types.js';
import { definitionsIn } from '../model/look/definitions.js';
import type { LookIssue } from '../model/look/issues.js';
import { isObject, type JsonObject } from '../model/model.js';
import { CHART_KINDS, type ChartKind } from '../model/parts/chart.js';
import type { ChartSpec, DiagramSpec, GanttSpec, WireElement, WireframeSpec } from '../types.js';
import { calendarOf, dayIn, resolveTasks } from './gantt-calendar.js';
import { pixelsPerDay, unitOf } from './gantt-scale.js';
import { maxOf, minOf } from './extremes.js';

/* How big a drawing would be, worked out from the data and before it is drawn. */

const RADAR_AXES_DRAWN = 8;
/** A cell of the load narrower than this is not drawn. */
const LEAST_CELL_W = 4;
const OWN_ITEMS: ReadonlySet<ChartKind> = new Set(['pie', 'donut', 'funnel']);

const notice = (path: LookIssue['path'], message: string): LookIssue => ({ path, message, isHint: true, isSize: true });

function marksOf(kind: ChartKind, categories: number, series: number): number {
  if (OWN_ITEMS.has(kind)) return categories;
  if (kind === 'radar') return Math.min(categories, RADAR_AXES_DRAWN) * series;
  const values = categories * series;
  return (kind === 'line' || kind === 'area') && categories > DOTTED_CATEGORIES_MAX ? values / LINE_VALUES_PER_MARK : values;
}

/** The different values of a column: to count them does not make the table of all of them. */
function valuesIn(set: Dataset, name: string | undefined): number {
  const at = columnAt(set, name);
  return at < 0 ? 0 : collectCategories(set, at, axisKind(set, at)).length;
}

function queryMarks(kind: ChartKind, set: Dataset | undefined, q: DataQuery): number {
  if (!set) return 0;
  if (kind === 'scatter') return set.rows.length;
  if (kind === 'heatmap') {
    const { x, y } = matrixQuery(q);
    return valuesIn(set, x) * valuesIn(set, y);
  }
  const all = valuesIn(set, q.by);
  const categories = q.top !== undefined && q.top > 0 ? Math.min(all, Math.floor(q.top) + 1) : all;
  return marksOf(kind, categories, q.split === undefined ? 1 : valuesIn(set, q.split));
}

type Datasets = ReturnType<typeof definitionsIn>['datasets'];
const datasetOf = (sets: Datasets, { from }: DataQuery): Dataset | undefined => (sets && Object.hasOwn(sets, from) ? sets[from] : undefined);

function chartMarks({ kind, categories, series, points, matrix, data }: ChartSpec, sets: Datasets): { marks: number; key: string } {
  if (data) return { marks: queryMarks(kind, datasetOf(sets, data), data), key: 'data' };
  if (kind === 'scatter') return { marks: points?.length ?? 0, key: 'points' };
  if (kind === 'heatmap' && matrix) return { marks: matrix.x.length * matrix.y.length, key: 'matrix' };
  return { marks: marksOf(kind, categories.length, series.length), key: OWN_ITEMS.has(kind) ? 'categories' : 'series' };
}

const chartNotices = (path: LookIssue['path'], marks: number): LookIssue[] => (marks > DRAWN_MARKS_MAX ? [notice(path, sizeTexts().chart(marks, DRAWN_MARKS_MAX))] : []);

/** The charts among the free shapes, which any diagram can have. */
const shapeNotices = (shapes: readonly unknown[], sets: Datasets): LookIssue[] =>
  shapes.flatMap((shape, i) => {
    if (!isObject(shape) || shape.kind !== 'chart' || !isQuery(shape.data)) return [];
    const kind = CHART_KINDS.find((known) => known === shape.chart) ?? 'bar';
    return chartNotices(['shapes', i, 'data'], queryMarks(kind, datasetOf(sets, shape.data), shape.data));
  });

const daysOf = (dates: readonly string[]): number[] => dates.map(dayIn).filter((day) => typeof day === 'number');

function ganttNotices(spec: GanttSpec): LookIssue[] {
  let tasks;
  try {
    tasks = [...resolveTasks(spec.sections, calendarOf(spec.workdays, spec.holidays)).values()];
  } catch {
    // The drawing says better what is wrong with the dates.
    return [];
  }
  const around = daysOf([...spec.markers.map(({ date }) => date), ...Object.values(spec.baseline ?? {}).flatMap(({ start, end }) => [start, end])]);
  const from = minOf([...tasks.map(({ start }) => start), ...around]);
  const days = maxOf([...tasks.map(({ start, end }) => Math.max(end, start + 1)), ...around.map((day) => day + 1)]) - from;
  if (!(days > 0)) return [];
  const unit = unitOf(spec.scale, days);
  const perColumn = unit === 'day' ? 1 : unit === 'week' ? 7 : 30.4;
  const columns = days / perColumn;
  if (columns > DRAWN_MARKS_MAX) return [notice(['sections'], sizeTexts().gantt(columns, DRAWN_MARKS_MAX))];
  if (!spec.workload || pixelsPerDay(unit, days) * perColumn < LEAST_CELL_W) return [];
  const owners = new Set(tasks.flatMap(({ task: { owner, milestone } }) => (owner && !milestone ? [owner] : [])));
  const marks = columns * owners.size;
  return marks > DRAWN_MARKS_MAX ? [notice(['workload'], sizeTexts().ganttLoad(marks, DRAWN_MARKS_MAX))] : [];
}

interface Tall {
  height: number;
  /** The element that asks for most of it. */
  path: LookIssue['path'];
}

const tallest = (all: readonly Tall[]): Tall | undefined => all.reduce<Tall | undefined>((most, one) => (most && most.height >= one.height ? most : one), undefined);

/** The height that the file asks for. What has no `height` is as high as its text, so it does not count. */
function heightOf({ kind, height = 0, children }: WireElement, path: LookIssue['path']): Tall {
  const inside = children.map((child, i) => heightOf(child, [...path, 'children', i]));
  const most = tallest(inside);
  const sum = kind === 'row' ? (most?.height ?? 0) : inside.reduce((all, one) => all + one.height, 0);
  return most && sum > height ? { height: sum, path: most.path } : { height, path: [...path, 'height'] };
}

const wireframeNotices = ({ screens }: WireframeSpec): LookIssue[] =>
  screens.flatMap(({ elements }, s) => {
    const all = elements.map((element, i) => heightOf(element, ['screens', s, 'elements', i]));
    const height = all.reduce((sum, one) => sum + one.height, 0);
    const most = tallest(all);
    return most && height > WIREFRAME_HEIGHT_MAX ? [notice(most.path, sizeTexts().wireframe(height, WIREFRAME_HEIGHT_MAX))] : [];
  });

function ownNotices(spec: DiagramSpec, sets: Datasets): LookIssue[] {
  switch (spec.type) {
    case 'chart': {
      const { marks, key } = chartMarks(spec, sets);
      return chartNotices([key], marks);
    }
    case 'gantt':
      return ganttNotices(spec);
    case 'wireframe':
      return wireframeNotices(spec);
    default:
      return [];
  }
}

const isJson = (value: unknown): value is JsonObject => isObject(value);

/** What makes a drawing too big to make at each key: it draws, and whoever draws it says it. */
export function sizeNotices(spec: DiagramSpec): LookIssue[] {
  const sets = isJson(spec) ? definitionsIn(spec).datasets : undefined;
  return [...ownNotices(spec, sets), ...shapeNotices(spec.shapes ?? [], sets)];
}

export const isTooBig = (notices: readonly LookIssue[]): boolean => notices.some(({ isSize }) => isSize);
