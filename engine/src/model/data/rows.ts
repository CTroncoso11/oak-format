import { cellFor, typedCell } from './cells.js';
import { DATA_LIMITS } from './types.js';
import type { Cell, Cells, ColumnType, Dataset, RowChange } from './types.js';

export type RowProblem = {
  path: (string | number)[];
  code: 'cells' | 'type' | 'column' | 'key' | 'limit';
  row?: number;
  column?: string;
};

const fits = (value: Cell, type: ColumnType): boolean => {
  if (value === null) return true;
  if (type === 'text') return typeof value === 'string';
  if (type === 'number') return typeof value === 'number' && Number.isFinite(value);
  return typeof value === 'boolean';
};

/** The same for two cells that are the same key: `7` and `"7"`. */
export const cellKey = (cell: Cell): string => {
  if (cell === null) return 'null';
  if (typeof cell === 'number') return `n:${String(cell)}`;
  if (typeof cell === 'boolean') return `b:${cell}`;
  return cell !== '' && String(Number(cell)) === cell ? `n:${cell}` : `s:${cell}`;
};

const sameCell = (a: Cell, b: Cell): boolean => cellKey(a) === cellKey(b);

/** -1 when the dataset has no column of that name. */
export const columnAt = (set: Dataset, name: string | undefined): number => set.columns.findIndex((column) => column.name === name);

const rowAt = (set: Dataset, key: Cell): number => set.rows.findIndex((row) => row.length > 0 && sameCell(row[0] ?? null, key));

export function matches(set: Dataset, row: Cell[], where: Cells): boolean {
  return Object.entries(where).every(([name, expected]) => {
    const cell = row[columnAt(set, name)];
    return cell !== undefined && sameCell(cell, expected);
  });
}

export function rowProblems(set: Dataset): RowProblem[] {
  const problems: RowProblem[] = [];
  if (set.columns.length > DATA_LIMITS.columns) {
    problems.push({ path: ['columns', DATA_LIMITS.columns], code: 'limit' });
  }
  if (set.columns.length === 0) problems.push({ path: ['columns'], code: 'column' });
  const names = new Set<string>();
  set.columns.forEach((column, index) => {
    if (names.has(column.name)) problems.push({ path: ['columns', index, 'name'], code: 'column', column: column.name });
    else names.add(column.name);
  });
  if (set.rows.length > DATA_LIMITS.rows) {
    problems.push({ path: ['rows', DATA_LIMITS.rows], code: 'limit', row: DATA_LIMITS.rows });
  }
  const keys = new Set<string>();
  set.rows.forEach((row, r) => {
    if (row.length !== set.columns.length) problems.push({ path: ['rows', r], code: 'cells', row: r });
    const width = Math.min(row.length, set.columns.length);
    for (let c = 0; c < width; c++) {
      const column = set.columns[c];
      const cell = row[c];
      if (!column || cell === undefined) continue;
      if (c === 0 && cell === null) problems.push({ path: ['rows', r, 0], code: 'key', row: r, column: column.name });
      else if (!fits(cell, column.type)) problems.push({ path: ['rows', r, c], code: 'type', row: r, column: column.name });
    }
    const key = row.length > 0 ? row[0] : undefined;
    if (key !== undefined && key !== null) {
      const code = cellKey(key);
      if (keys.has(code)) problems.push({ path: ['rows', r, 0], code: 'key', row: r, column: set.columns[0]?.name });
      else keys.add(code);
    }
  });
  return problems;
}

/** A key that no row has: the next number, or `id-2` and on for a text key. */
export function freshKey(set: Dataset, taken: ReadonlySet<string> = new Set(set.rows.map((row) => String(row[0])))): Cell {
  if (set.columns[0]?.type === 'bool') return taken.has('false');
  if (set.columns[0]?.type === 'number') {
    let next = set.rows.reduce((most, row) => Math.max(most, typeof row[0] === 'number' ? Math.floor(row[0]) : 0), 0) + 1;
    while (taken.has(String(next))) next++;
    return next;
  }
  let n = set.rows.length + 1;
  while (taken.has(`id-${n}`)) n++;
  return `id-${n}`;
}

/**
 * Writes a block of cells from one place, as a paste does: it changes the rows that are there and adds those it needs, each
 * one with a free key. What passes the last column is left out. A text is read as its column wants it.
 */
export function writeBlock(set: Dataset, from: { row: number; column: number }, block: readonly (readonly Cell[])[]): Dataset {
  const written = block.map((values) =>
    set.columns.map((column, c) => {
      const value = values[c - from.column];
      return value === undefined ? undefined : typeof value === 'string' ? typedCell(value, column.type) : cellFor(value, column.type);
    }),
  );
  const rows = set.rows.map((row) => row.slice());
  const taken = new Set([...rows, ...written].flatMap((row) => (row[0] === undefined || row[0] === null ? [] : [String(row[0])])));
  for (const [r, cells] of written.entries()) {
    const row = rows[from.row + r];
    if (row) {
      cells.forEach((value, c) => {
        if (value !== undefined) row[c] = value;
      });
      continue;
    }
    /* One row more than the limit is enough for the table to be refused. */
    if (rows.length > DATA_LIMITS.rows) break;
    const key = cells[0] ?? freshKey({ columns: set.columns, rows }, taken);
    taken.add(String(key));
    rows.push(set.columns.map((_, c) => (c === 0 ? key : (cells[c] ?? null))));
  }
  return { ...set, rows };
}

const fitsAt = (set: Dataset, index: number, value: Cell): boolean => {
  const column = set.columns[index];
  return column !== undefined && fits(value, column.type) && !(index === 0 && value === null);
};

export function applyChange(set: Dataset, change: RowChange): Dataset {
  if (change.do === 'select') return set;
  if (change.do === 'insert') {
    const { row } = change;
    if (row.length === 0 || row.length !== set.columns.length || set.rows.length >= DATA_LIMITS.rows) return set;
    if (!row.every((cell, index) => fitsAt(set, index, cell)) || rowAt(set, row[0] ?? null) >= 0) return set;
    return { ...set, rows: [...set.rows, row.slice()] };
  }
  const index = rowAt(set, change.key);
  const current = set.rows[index];
  if (!current) return set;
  if (change.do === 'delete') return { ...set, rows: set.rows.filter((_, at) => at !== index) };
  const next = current.slice();
  for (const [name, value] of Object.entries(change.cells)) {
    const at = columnAt(set, name);
    if (at < 0) continue;
    if (!fitsAt(set, at, value)) return set;
    next[at] = value;
  }
  if (next.every((cell, at) => sameCell(cell, current[at] ?? null))) return set;
  const key = next[0] ?? null;
  if (!sameCell(key, current[0] ?? null) && rowAt(set, key) >= 0) return set;
  return { ...set, rows: set.rows.map((row, at) => (at === index ? next : row)) };
}
