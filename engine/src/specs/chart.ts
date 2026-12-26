import { z } from 'zod';
import { dslTexts } from '../i18n/dsl.js';
import { Base, StatusSchema } from './common.js';

/* ---------- Chart ---------- */

export const ChartKindSchema = z.enum(['bar', 'hbar', 'stacked', 'line', 'area', 'pie', 'donut']);
export type ChartKind = z.infer<typeof ChartKindSchema>;

export const ChartSeriesSchema = z.object({
  name: z.string(),
  values: z.array(z.number()),
  status: StatusSchema.optional(),
});
export type ChartSeries = z.infer<typeof ChartSeriesSchema>;

export const ChartSpecSchema = Base.extend({
  type: z.literal('chart'),
  kind: ChartKindSchema.default('bar'),
  categories: z.array(z.string(), { error: ({ input }) => (input === undefined ? dslTexts().spec.missingCategories : undefined) }),
  series: z.array(ChartSeriesSchema),
  unit: z.string().optional(),
  yMin: z.number().optional(),
  yMax: z.number().optional(),
  showValues: z.boolean().default(true),
});
export type ChartSpec = z.infer<typeof ChartSpecSchema>;
