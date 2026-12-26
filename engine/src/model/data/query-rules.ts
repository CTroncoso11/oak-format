import { sceneTexts } from '../../i18n/scene.js';
import { problem, type LookProblem } from '../look/rules.js';
import { words } from '../look/table.js';
import { fieldProblems, isFields, isText, text, whole, yesNo, type Check, type Checks } from '../scene/checks.js';
import { DATA_LIMITS } from './types.js';

export const QUERY_SORTS = ['value', 'name'] as const;

export const positive = (key: string): Check => (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? undefined : sceneTexts().data.positive(key));

const QUERY: Checks = {
  from: text('from'),
  by: text('by'),
  sum: text('sum'),
  avg: text('avg'),
  count: yesNo('count'),
  split: text('split'),
  x: text('x'),
  y: text('y'),
  color: text('color'),
  size: text('size'),
  max: positive('max'),
  steps: (v) => (Array.isArray(v) && v.length >= 2 && v.length <= DATA_LIMITS.columns && v.every(isText) ? undefined : sceneTexts().data.steps),
  sort: words('sort', QUERY_SORTS),
  top: whole('top', 1, DATA_LIMITS.rows),
};
/** The fields that name a column. */
export const QUERY_COLUMNS = ['by', 'sum', 'avg', 'split', 'x', 'y', 'color', 'size'] as const;

/** What is wrong with how a chart reads a dataset, without looking at the dataset (`queryProblems` does). */
export function queryRuleProblems(query: unknown): LookProblem[] {
  if (!isFields(query)) return problem([], sceneTexts().notObject('data'));
  const measures = [query.sum, query.avg, query.count === true ? true : undefined].filter((v) => v !== undefined);
  return [...fieldProblems(query, QUERY, ['from']), ...(measures.length > 1 ? problem([], sceneTexts().data.oneMeasure) : [])];
}
