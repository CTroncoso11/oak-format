import { z } from 'zod';
import { chartTexts } from '../i18n/chart.js';
import { dslTexts } from '../i18n/dsl.js';
import { uiLang } from '../i18n/lang.js';
import { Base, StatusSchema } from './common.js';
import { TransitionsShape } from './four.js';
import { QuerySchema } from './data.js';

/* ---------- Chart ---------- */

export const ChartKindSchema = z.enum(['bar', 'hbar', 'stacked', 'line', 'area', 'pie', 'donut', 'combo', 'scatter', 'radar', 'funnel', 'heatmap']);
export type ChartKind = z.infer<typeof ChartKindSchema>;

export const ChartSeriesSchema = z.object({
  name: z.string(),
  values: z.array(z.number()),
  status: StatusSchema.optional(),
});
export type ChartSeries = z.infer<typeof ChartSeriesSchema>;

export const ChartPointSchema = z.object({
  x: z.number(),
  y: z.number(),
  group: z.string().optional(),
  size: z.number().optional(),
  label: z.string().optional(),
});
export type ChartPoint = z.infer<typeof ChartPointSchema>;

/** `values[row][column]`: rows are `y`, columns are `x`. */
export const ChartMatrixSchema = z.object({
  x: z.array(z.string()),
  y: z.array(z.string()),
  values: z.array(z.array(z.number().nullable())),
});
export type ChartMatrix = z.infer<typeof ChartMatrixSchema>;

/* The lists a file left out: their default is one of these, so a `[]` that was written stays valid. */
const absent = new WeakSet<readonly unknown[]>();
const missing = <T>(): T[] => {
  const list: T[] = [];
  absent.add(list);
  return list;
};

export const ChartSpecSchema = Base.extend({
  type: z.literal('chart'),
  ...TransitionsShape,
  kind: ChartKindSchema.default('bar'),
  categories: z.array(z.string()).default(() => missing<string>()),
  series: z.array(ChartSeriesSchema).default(() => missing<ChartSeries>()),
  points: z.array(ChartPointSchema).optional(),
  matrix: ChartMatrixSchema.optional(),
  data: QuerySchema.optional(),
  unit: z.string().optional(),
  yMin: z.number().optional(),
  yMax: z.number().optional(),
  showValues: z.boolean().default(true),
}).superRefine((spec, ctx) => {
  if (spec.data) {
    const written = spec.categories.length > 0 || spec.series.length > 0 || spec.points !== undefined || spec.matrix !== undefined;
    if (written) ctx.addIssue({ code: 'custom', path: ['data'], message: chartTexts(uiLang()).dataWithValues });
    return;
  }
  if (spec.kind === 'scatter' || (spec.kind === 'heatmap' && spec.matrix)) return;
  if (absent.has(spec.categories)) ctx.addIssue({ code: 'custom', path: ['categories'], message: dslTexts().spec.missingCategories });
  if (absent.has(spec.series)) ctx.addIssue({ code: 'invalid_type', expected: 'array', path: ['series'] });
});
export type ChartSpec = z.infer<typeof ChartSpecSchema>;
