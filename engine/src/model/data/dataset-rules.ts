import { sceneTexts } from '../../i18n/scene.js';
import { problem, type LookProblem } from '../look/rules.js';
import { words } from '../look/table.js';
import { fieldProblems, isFields, text, within } from '../scene/checks.js';
import { isCell } from './cells.js';
import { rowProblems, type RowProblem } from './rows.js';
import { COLUMN_TYPES, DATA_LIMITS, type Dataset } from './types.js';

/* What is wrong with the table of a file. Without Zod: the text and the schemas share it. */

const isColumnList = (v: unknown): v is unknown[] => Array.isArray(v) && v.length > 0;
const isRowList = (v: unknown): v is unknown[][] => Array.isArray(v) && v.every((row) => Array.isArray(row));

const columnProblems = (column: unknown): LookProblem[] =>
  isFields(column) ? fieldProblems(column, { name: text('name'), type: words('type', COLUMN_TYPES) }, ['name', 'type']) : problem([], sceneTexts().data.columns(DATA_LIMITS.columns));

function rowMessage(set: Dataset, { code, path, row, column = '' }: RowProblem): string {
  const texts = sceneTexts().data;
  const type = set.columns.find(({ name }) => name === column)?.type ?? 'text';
  const cell = row === undefined ? undefined : set.rows[row]?.[Number(path[2])];
  switch (code) {
    case 'cells':
      return texts.cells(set.columns.length, set.rows[row ?? 0]?.length ?? 0);
    case 'type':
      return texts.cellType(column, type);
    case 'column':
      return texts.repeatedColumn(column);
    case 'key':
      return cell === null || cell === undefined ? texts.emptyKey(column) : texts.repeatedKey(String(cell));
    case 'limit':
      return path[0] === 'columns' ? texts.columns(DATA_LIMITS.columns) : texts.tooManyRows(DATA_LIMITS.rows);
  }
}

export function datasetProblems(id: string, value: unknown): LookProblem[] {
  if (id === '') return problem([], sceneTexts().text('dataset'));
  if (!isFields(value)) return problem([], sceneTexts().notObject('dataset'));
  const { columns, rows } = value;
  const shape = [
    ...fieldProblems(
      value,
      {
        title: text('title'),
        columns: (v) => (isColumnList(v) ? undefined : sceneTexts().data.columns(DATA_LIMITS.columns)),
        rows: (v) => (isRowList(v) ? undefined : sceneTexts().data.rows),
      },
      ['columns', 'rows'],
    ),
    ...(isColumnList(columns) ? columns.flatMap((column, i) => within(['columns', i], columnProblems(column))) : []),
    ...(isRowList(rows) ? rows.flatMap((row, r) => row.flatMap((cell, c) => problem(['rows', r, c], isCell(cell) ? undefined : sceneTexts().data.cell))) : []),
  ];
  if (shape.length > 0) return shape;
  const set = value as Dataset;
  return rowProblems(set).map((found) => ({ path: found.path, message: rowMessage(set, found) }));
}

