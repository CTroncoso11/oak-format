import type { ChartSpec } from '../types.js';
import type { DataQuery, Dataset } from '../model/data/types.js';
import { matrix, points, series } from '../model/data/query.js';
import { chartTexts } from '../i18n/chart.js';
import { RADAR_AXES } from './chart-radar.js';
import { heatMatrix } from './chart-heatmap.js';
import { drawLang } from './lang.js';

export type ChartWarning = keyof ReturnType<typeof chartTexts>['warnings'];
export type Datasets = Record<string, Dataset>;

export interface ResolvedChart {
  spec: ChartSpec;
  warnings: ChartWarning[];
  /** What a query says of its axis; without one the categories are read. */
  ordered?: boolean;
}

const MONTH = '(ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic|jan|apr|aug|dec)[a-z]*\\.?';
const ORDERED = new RegExp(`^(-?\\d+([.,]\\d+)?( ?h)?|\\d{4}-\\d{2}(-\\d{2}([T ][\\d:.]+Z?)?)?|\\d{1,2}[/:-]\\d{1,2}([/-]\\d{2,4})?|[QT][1-4]( \\d{4})?|${MONTH}( \\d{2,4})?)$`, 'i');

export const isOrderedAxis = (categories: readonly string[]): boolean => categories.every((c) => ORDERED.test(c.trim()));

/** The stages of a funnel that names them: values of the column `by`, in that order. */
function stages(set: Dataset, { steps: _steps, split: _split, sort: _sort, top: _top, ...q }: DataQuery, names: readonly string[]): Pick<ChartSpec, 'categories' | 'series'> {
  const made = series(set, q);
  const [all] = made.series;
  if (!all) return { categories: [], series: [] };
  return { categories: [...names], series: [{ name: all.name, values: names.map((name) => all.values[made.categories.indexOf(name)] ?? 0) }] };
}

function fromData(spec: ChartSpec, datasets: Datasets | undefined): ResolvedChart {
  const q = spec.data;
  if (!q) return { spec, warnings: [] };
  const set = datasets && Object.hasOwn(datasets, q.from) ? datasets[q.from] : undefined;
  if (!set) return { spec: { ...spec, categories: [], series: [] }, warnings: ['chart-unknown-dataset'] };
  /* The label of a queried point is the key of its row: too many to write. */
  if (spec.kind === 'scatter') return { spec: { ...spec, points: points(set, q).map(({ label: _key, ...point }) => point) }, warnings: [] };
  if (spec.kind === 'heatmap') {
    const { xs, ys, values } = matrix(set, q);
    return { spec: { ...spec, matrix: { x: xs, y: ys, values } }, warnings: [] };
  }
  if (spec.kind === 'funnel' && q.steps && q.by !== undefined) return { spec: { ...spec, ...stages(set, q, q.steps) }, warnings: [], ordered: true };
  const made = series(set, q, chartTexts(drawLang()).other);
  return { spec: { ...spec, categories: made.categories, series: made.series }, warnings: [], ordered: made.ordered };
}

/** The chart that is drawn: a `data` query becomes categories and series, points or a matrix. */
export function resolveChart(spec: ChartSpec, datasets?: Datasets): ResolvedChart {
  const out = fromData(spec, datasets);
  const { kind, categories } = out.spec;
  const warnings = [...out.warnings];
  if ((spec.format ?? 0) >= 3 && (kind === 'line' || kind === 'area') && !(out.ordered ?? isOrderedAxis(categories))) warnings.push('chart-unordered-axis');
  if (kind === 'radar' && categories.length > 0 && (categories.length < RADAR_AXES.min || categories.length > RADAR_AXES.max)) warnings.push('chart-radar-axes');
  if (kind === 'funnel' && out.spec.series.length > 1) warnings.push('chart-funnel-series');
  if ((kind === 'radar' || kind === 'funnel') && out.spec.series.some((s) => s.values.some((v) => v < 0))) warnings.push('chart-negative-values');
  return { spec: out.spec, warnings };
}

export function isBlankChart(spec: ChartSpec): boolean {
  if (spec.data) return false;
  if (spec.kind === 'scatter') return !spec.points?.length;
  if (spec.kind === 'heatmap') {
    const m = heatMatrix(spec);
    return m.x.length === 0 || m.y.length === 0;
  }
  return spec.categories.length === 0 || spec.series.length === 0;
}
