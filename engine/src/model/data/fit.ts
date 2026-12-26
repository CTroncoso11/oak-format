import type { JsonObject } from '../model.js';
import { cellFor, isCell } from './cells.js';
import type { Cells, Column, Dataset } from './types.js';

/* The cells of an action, which are written without knowing their columns, with the type that their dataset gives them. */

export const datasetIn = (datasets: Readonly<Record<string, Dataset>> | undefined, name: unknown): Dataset | undefined =>
  datasets !== undefined && typeof name === 'string' && Object.hasOwn(datasets, name) ? datasets[name] : undefined;

const fitted = <T>(value: T, column: Column | undefined): T | ReturnType<typeof cellFor> => (column && isCell(value) ? cellFor(value, column.type) : value);

const fittedCells = (cells: object, { columns }: Dataset): JsonObject =>
  Object.fromEntries(Object.entries(cells as Cells).map(([name, value]) => [name, fitted(value, columns.find((column) => column.name === name))]));

/** The same action when it does not change rows, or its dataset does not exist. */
export function fitRowAction<T extends object>(action: T, datasets: Readonly<Record<string, Dataset>> | undefined): T {
  const found: { data?: unknown; row?: unknown; key?: unknown; cells?: unknown; where?: unknown } = action;
  const set = datasetIn(datasets, found.data);
  if (!set) return action;
  const isMap = (v: unknown): v is object => typeof v === 'object' && v !== null && !Array.isArray(v);
  return {
    ...action,
    ...(Array.isArray(found.row) ? { row: found.row.map((cell: unknown, i) => fitted(cell, set.columns[i])) } : {}),
    ...(found.key === undefined ? {} : { key: fitted(found.key, set.columns[0]) }),
    ...(isMap(found.cells) ? { cells: fittedCells(found.cells, set) } : {}),
    ...(isMap(found.where) ? { where: fittedCells(found.where, set) } : {}),
  };
}
