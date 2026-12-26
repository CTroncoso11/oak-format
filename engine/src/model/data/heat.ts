import { axisKind, clean, collectCategories, add } from './query.js';
import { columnAt } from './rows.js';
import type { Dataset, Heat } from './types.js';

export interface HeatResult {
  values: Map<string, number>;
  max: number;
  moments: (string | number)[];
  moment?: string | number;
}

const isMoment = (value: unknown): value is string | number => typeof value === 'string' || typeof value === 'number';

/** In the order a chart gives them: numbers and dates ascending, words as they appear. */
const momentsOf = (dataset: Dataset, at: number): (string | number)[] =>
  collectCategories(dataset, at, axisKind(dataset, at))
    .map((category) => category.value)
    .filter(isMoment);

function scaleMax(values: Map<string, number>, limit: number | undefined): number {
  if (limit !== undefined && Number.isFinite(limit)) return limit;
  if (values.size === 0) return 0;
  return Math.max(0, ...values.values());
}

export function heatAt(dataset: Dataset, heat: Heat, moment?: string | number): HeatResult {
  const onIndex = columnAt(dataset, heat.on);
  const metricIndex = columnAt(dataset, heat.metric);
  if (onIndex < 0 || metricIndex < 0) return { values: new Map(), max: scaleMax(new Map(), heat.max), moments: [] };

  const timeIndex = columnAt(dataset, heat.time);
  const moments = timeIndex < 0 ? [] : momentsOf(dataset, timeIndex);
  const chosen = moments.find((item) => String(item) === String(moment)) ?? moments[moments.length - 1];

  const totals = new Map<string, { sum: number; count: number }>();
  for (const row of dataset.rows) {
    if (chosen !== undefined && String(row[timeIndex]) !== String(chosen)) continue;
    const onCell = row[onIndex];
    const metric = row[metricIndex];
    if (onCell === null || onCell === undefined || typeof metric !== 'number' || !Number.isFinite(metric)) continue;
    const key = String(onCell);
    const total = totals.get(key) ?? { sum: 0, count: 0 };
    totals.set(key, { sum: add(total.sum, metric), count: total.count + 1 });
  }

  const values = new Map([...totals].map(([key, { sum, count }]) => [key, clean(sum / count)]));
  return { values, max: scaleMax(values, heat.max), moments, ...(chosen === undefined ? {} : { moment: chosen }) };
}
