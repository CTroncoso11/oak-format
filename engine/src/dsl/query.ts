import { dslTexts } from '../i18n/dsl.js';
import { QUERY_SORTS, queryRuleProblems } from '../model/data/query-rules.js';
import { writeAttrs, type Out, type Path } from './context.js';
import { report } from './definition.js';
import type { DocParser } from './document.js';
import { idOf } from './families/shared.js';
import { formatWord, type SourceLine } from './lexer.js';
import { formatAny, isObject, type FieldTable, type JsonObject } from './values.js';

/**
 * How a drawing reads a dataset. `data` is the word of the line and the key of the JSON:
 *   data pedidos [by: producto, sum: total, split: estado]
 */
export const DATA_WORD = 'data';

export const QUERY_FIELDS: FieldTable = {
  by: 'str',
  sum: 'str',
  avg: 'str',
  count: 'bool',
  split: 'str',
  x: 'str',
  y: 'str',
  color: 'str',
  size: 'str',
  max: 'num',
  steps: 'strs',
  sort: { enum: QUERY_SORTS },
  top: 'num',
};

/** Reads a `data` line and says what is wrong with it in the key `data` of the diagram. */
export function readQuery(doc: DocParser, line: SourceLine): JsonObject | undefined {
  doc.consume(line);
  if (line.children[0]) doc.error(line.children[0], dslTexts().data.noChildren);
  const from = idOf(line.tokens[1]);
  const tail = doc.tail(line, 1, false);
  if (from === undefined || tail.end !== 2) {
    doc.error(line, dslTexts().data.badQuery, from === undefined ? line.tokens[0] : line.tokens[2]);
    return undefined;
  }
  const path: Path = [DATA_WORD];
  doc.mark(path, line);
  doc.mark([...path, 'from'], line, line.tokens[1]);
  const query: JsonObject = { from };
  doc.applyAttrs(line, tail.attrs, QUERY_FIELDS, query, path, dslTexts().data.query);
  report(doc, line, path, queryRuleProblems(query));
  return query;
}

/** The line, or `set data: {…}` for what the line cannot say. */
export function writeQuery(out: Out, query: unknown): void {
  if (query === undefined) return;
  if (!isObject(query) || queryRuleProblems(query).length > 0) {
    out.line(0, `set ${DATA_WORD}: ${formatAny(query)}`);
    return;
  }
  const { from, ...fields } = query;
  out.line(0, DATA_WORD, formatWord(String(from)), writeAttrs(fields, QUERY_FIELDS));
}
