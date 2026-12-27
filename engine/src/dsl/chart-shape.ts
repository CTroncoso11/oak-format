import { dslTexts } from '../i18n/dsl.js';
import { QUERY_SORTS, queryRuleProblems } from '../model/data/query-rules.js';
import { CHART_KINDS } from '../model/parts/chart.js';
import { attrItems, type AttrItem, type Path } from './context.js';
import type { DocParser } from './document.js';
import { placeFields } from './families/shared.js';
import { formatWord, type SourceLine } from './lexer.js';
import { DATA_WORD, QUERY_FIELDS } from './query.js';
import { isObject, type FieldTable, type JsonObject } from './values.js';
import { includes } from './vocab.js';

/**
 * A chart next to a diagram. What it asks of its dataset goes in the same brackets, so its place is only after the @:
 *   shape ventas chart "Ventas" [chart: stacked, data: pedidos, by: producto, sum: total, width: 420] @ 400,0
 */
const QUERY: FieldTable = { from: 'str', ...QUERY_FIELDS };

const isOfQuery = ({ key, flag }: AttrItem): boolean => (key === undefined ? flag === 'count' || includes(QUERY_SORTS, flag) : key === DATA_WORD || Object.hasOwn(QUERY_FIELDS, key));

/** What a chart takes of the fields of a free shape. */
const chartFields = (shape: FieldTable): FieldTable => ({ chart: { enum: CHART_KINDS }, ...Object.fromEntries(Object.entries(shape).filter(([key]) => key !== DATA_WORD && !Object.hasOwn(QUERY_FIELDS, key))) });

export function readChartShape(doc: DocParser, line: SourceLine, shape: JsonObject, path: Path, fields: FieldTable): void {
  const tail = doc.tail(line, 3, true);
  const text = doc.text(line, 3, tail.end);
  if (text !== undefined) {
    shape.text = text;
    doc.mark([...path, 'text'], line, line.tokens[3], line.tokens[tail.end - 1]);
  }
  const what = dslTexts().what.shape;
  doc.applyAttrs(line, tail.attrs.filter((item) => !isOfQuery(item)), chartFields(fields), shape, path, what);
  const query: JsonObject = {};
  const items = tail.attrs.filter(isOfQuery).map((item) => (item.key === DATA_WORD ? { ...item, key: 'from' } : item));
  doc.applyAttrs(line, items, QUERY, query, [...path, DATA_WORD], what);
  if (items.length > 0) {
    shape.data = query;
    doc.mark([...path, DATA_WORD], line, items[0]?.start ?? items[0]?.first, items[0]?.last);
  }
  placeFields(doc, line, tail, shape, path, what);
}

/** Whether a line can hold a chart: its colours are those of its series. */
export const isWritableChart = ({ chart, data, x, y, color }: Record<string, unknown>): boolean =>
  includes(CHART_KINDS, chart) && queryRuleProblems(data).length === 0 && typeof x === 'number' && typeof y === 'number' && color === undefined;

/** The first items of the brackets of a chart; its other fields are those of any shape. */
export function chartItems({ chart, data }: Record<string, unknown>): string[] {
  const { from, ...query } = isObject(data) ? data : {};
  return [`chart: ${String(chart)}`, `${DATA_WORD}: ${formatWord(String(from))}`, ...attrItems(query, QUERY_FIELDS)];
}
