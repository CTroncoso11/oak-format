import { dslTexts } from '../i18n/dsl.js';
import { cellFor } from '../model/data/cells.js';
import { datasetProblems } from '../model/data/dataset-rules.js';
import { COLUMN_TYPES, type Column, type ColumnType, type Dataset } from '../model/data/types.js';
import { formatCell, formatTextCell, readCells, splitAtCommas } from './cells.js';
import { suggest, type Out, type Path } from './context.js';
import { isFree, report } from './definition.js';
import type { DocParser } from './document.js';
import { idOf, readDeclTail } from './families/shared.js';
import { nearHint } from './hints.js';
import { formatWord, quote, type SourceLine } from './lexer.js';
import { put, record, type JsonObject, type JsonValue } from './values.js';
import { includes } from './vocab.js';

/**
 * A table of data. The first column is the key of its rows:
 *   dataset pedidos "Pedidos de prueba"
 *     columns id number, producto text, pagado bool
 *     row 1001, "Polera, azul", none
 */
const COLUMNS = 'columns';
const ROW = 'row';
const DEFAULT_TYPE: ColumnType = 'text';

const wordOf = (line: SourceLine): string | undefined => (line.tokens[0]?.kind === 'word' ? line.tokens[0].value : undefined);

function readColumns(doc: DocParser, line: SourceLine, path: Path): Column[] {
  doc.mark(path, line);
  return splitAtCommas(line.tokens, 1, line.tokens.length).flatMap((group, i): Column[] => {
    const [name, type] = group;
    const written = type?.kind === 'word' ? type.value : undefined;
    if (!name || name.kind === 'punct' || group.length > 2 || (type && !includes(COLUMN_TYPES, written))) {
      doc.error(line, dslTexts().data.badColumns(COLUMN_TYPES.join(', ')), group[2] ?? type ?? name ?? line.tokens[0], undefined, path, [nearHint(group.length === 2 ? type : undefined, COLUMN_TYPES)]);
      return [];
    }
    doc.mark([...path, i], line, name, type);
    return [{ name: name.value, type: includes(COLUMN_TYPES, written) ? written : DEFAULT_TYPE }];
  });
}

function readRow(doc: DocParser, line: SourceLine, columns: readonly Column[], path: Path): JsonValue[] {
  doc.mark(path, line);
  return readCells(doc, line, 1, line.tokens.length).map(({ cell, first, last }, i) => {
    doc.mark([...path, i], line, first, last);
    return cellFor(cell, columns[i]?.type ?? DEFAULT_TYPE);
  });
}

export function readDataset(doc: DocParser, line: SourceLine): void {
  const id = idOf(line.tokens[1]);
  if (id === undefined || id === '') {
    doc.error(line, dslTexts().data.badDataset, line.tokens[0]);
    return;
  }
  const path: Path = ['datasets', id];
  const free = isFree(doc, line, 'datasets', id, line.tokens[1]);
  if (free) doc.mark(path, line);
  const set: JsonObject = {};
  readDeclTail(doc, line, 2, set, path, 'title', { title: 'str' }, dslTexts().data.dataset);
  for (const child of line.children) {
    doc.consume(child);
    if (child.children[0]) doc.error(child.children[0], dslTexts().data.noChildren);
  }
  const heads = line.children.filter((child) => wordOf(child) === COLUMNS);
  const [head, again] = heads;
  if (again) doc.error(again, dslTexts().data.repeatedLine(COLUMNS), again.tokens[0]);
  if (!head) doc.error(line, dslTexts().data.noColumns, line.tokens[1], undefined, [...path, 'columns']);
  const before = doc.errors.length;
  const columns = head ? readColumns(doc, head, [...path, 'columns']) : [];
  const isRight = head !== undefined && doc.errors.length === before;
  const rows: JsonValue[] = [];
  for (const child of line.children) {
    const word = wordOf(child);
    if (word === ROW) rows.push(readRow(doc, child, columns, [...path, 'rows', rows.length]));
    else if (word !== COLUMNS) doc.error(child, dslTexts().data.datasetLine(child.tokens[0]?.value ?? '', suggest(child.tokens[0]?.value ?? '', [COLUMNS, ROW])), child.tokens[0]);
  }
  if (!free) return;
  const { title, ...rest } = set;
  const made: JsonObject = { ...(title === undefined ? {} : { title }), ...rest, columns, rows };
  put(record(doc.data, 'datasets'), id, made);
  if (isRight) report(doc, line, path, datasetProblems(id, made));
}

export function writeDataset(out: Out, id: string, { title, columns, rows }: Dataset): void {
  out.line(0, 'dataset', formatWord(id), title === undefined ? undefined : quote(title));
  out.line(1, COLUMNS, columns.map(({ name, type }) => `${formatWord(name)} ${type}`).join(', '));
  for (const row of rows) out.line(1, ROW, row.map((cell, i) => (columns[i]?.type === 'text' ? formatTextCell(cell) : formatCell(cell))).join(', '));
}
