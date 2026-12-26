import type { JsonObject, Patch } from './model.js';
import { findShape, patchShape } from './shapes.js';

const TABLE_KINDS: ReadonlySet<string> = new Set(['table', 'list']);

export interface TableLike {
  kind?: unknown;
  rows?: unknown;
  colWidths?: unknown;
  rowHeights?: unknown;
}

function defaultRows(shape: TableLike): string[][] {
  if (shape.kind === 'list') return [['']];
  return [
    ['', ''],
    ['', ''],
  ];
}

/** Rows of a table or list as a rectangular grid of at least one cell. */
export function tableRows(shape: TableLike): string[][] {
  const raw: readonly unknown[] = Array.isArray(shape.rows) ? shape.rows : [];
  const rows = raw
    .filter((row): row is readonly unknown[] => Array.isArray(row))
    .map((row) => row.map((cell) => (typeof cell === 'string' ? cell : '')));
  if (rows.length === 0) return defaultRows(shape);
  const cols = Math.max(1, ...rows.map((row) => row.length));
  return rows.map((row) => [...row, ...Array.from({ length: cols - row.length }, () => '')]);
}

function weightsFor(raw: unknown, count: number): number[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const values: readonly unknown[] = raw;
  return Array.from({ length: count }, (_, i) => {
    const value = values[i];
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 1;
  });
}

interface Grid {
  rows: string[][];
  colWidths: number[] | undefined;
  rowHeights: number[] | undefined;
}

function editGrid(doc: JsonObject, id: string, fn: (grid: Grid) => boolean): JsonObject {
  const shape = findShape(doc, id);
  if (!shape || typeof shape.kind !== 'string' || !TABLE_KINDS.has(shape.kind)) return doc;
  const rows = tableRows(shape);
  const cols = rows[0]?.length ?? 1;
  const grid: Grid = {
    rows,
    colWidths: weightsFor(shape.colWidths, cols),
    rowHeights: weightsFor(shape.rowHeights, rows.length),
  };
  if (!fn(grid)) return doc;
  const patch: Patch = { rows: grid.rows };
  if (grid.colWidths) patch.colWidths = grid.colWidths;
  if (grid.rowHeights) patch.rowHeights = grid.rowHeights;
  return patchShape(doc, id, patch);
}

const inRange = (value: number | undefined, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < max;

export function addRow(doc: JsonObject, id: string, at?: number): JsonObject {
  return editGrid(doc, id, (grid) => {
    const index = at ?? grid.rows.length;
    if (!inRange(index, grid.rows.length + 1)) return false;
    const cols = grid.rows[0]?.length ?? 1;
    grid.rows.splice(index, 0, Array.from({ length: cols }, () => ''));
    grid.rowHeights?.splice(index, 0, 1);
    return true;
  });
}

export function addColumn(doc: JsonObject, id: string, at?: number): JsonObject {
  return editGrid(doc, id, (grid) => {
    const cols = grid.rows[0]?.length ?? 1;
    const index = at ?? cols;
    if (!inRange(index, cols + 1)) return false;
    for (const row of grid.rows) row.splice(index, 0, '');
    grid.colWidths?.splice(index, 0, 1);
    return true;
  });
}

export function removeRow(doc: JsonObject, id: string, at: number): JsonObject {
  return editGrid(doc, id, (grid) => {
    if (grid.rows.length <= 1 || !inRange(at, grid.rows.length)) return false;
    grid.rows.splice(at, 1);
    grid.rowHeights?.splice(at, 1);
    return true;
  });
}

export function removeColumn(doc: JsonObject, id: string, at: number): JsonObject {
  return editGrid(doc, id, (grid) => {
    const cols = grid.rows[0]?.length ?? 1;
    if (cols <= 1 || !inRange(at, cols)) return false;
    for (const row of grid.rows) row.splice(at, 1);
    grid.colWidths?.splice(at, 1);
    return true;
  });
}

export function setCell(doc: JsonObject, id: string, row: number, col: number, text: string): JsonObject {
  return editGrid(doc, id, (grid) => {
    const cols = grid.rows[0]?.length ?? 1;
    if (!inRange(row, grid.rows.length) || !inRange(col, cols)) return false;
    const line = grid.rows[row];
    if (!line || line[col] === text) return false;
    line[col] = text;
    return true;
  });
}
