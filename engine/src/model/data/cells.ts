import type { Cell, Cells, ColumnType } from './types.js';

/* A cell as a person writes it where the type of its column is not known, and as its column wants it. */

export const isCell = (v: unknown): v is Cell => v === null || typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v));
export const isCells = (v: unknown): v is Cells => typeof v === 'object' && v !== null && !Array.isArray(v) && Object.values(v).every(isCell);

export const NONE_WORD = 'none';

/** Whether a word means this number and nothing is lost: `007` and `1.50` stay texts. */
export const isExactNumber = (word: string): boolean => word.trim() !== '' && Number.isFinite(Number(word)) && String(Number(word)) === word;

/** A word without quotes. */
export function cellOfWord(word: string): Cell {
  if (word === NONE_WORD) return null;
  if (word === 'true' || word === 'false') return word === 'true';
  return isExactNumber(word) ? Number(word) : word;
}

const DECIMAL = /^-?\d+(\.\d+)?([eE][+-]?\d+)?$/;

/** The same cell with the type of its column, or as it was when it does not fit. */
export function cellFor(cell: Cell, type: ColumnType): Cell {
  if (cell === null) return cell;
  if (type === 'text') return String(cell);
  if (type === 'number') return typeof cell === 'string' && DECIMAL.test(cell) && Number.isFinite(Number(cell)) ? Number(cell) + 0 : cell;
  return cell === 'true' || cell === 'false' ? cell === 'true' : cell;
}

/** What a person wrote in a cell; an empty one is `none`. A text that does not fit its column stays, so it is refused. */
export const typedCell = (text: string, type: ColumnType): Cell => (text === '' ? null : cellFor(type === 'text' ? text : text.trim(), type));

export const fitsColumn = (cell: Cell, type: ColumnType): boolean => {
  const own = cellFor(cell, type);
  return own === null || typeof own === (type === 'text' ? 'string' : type === 'bool' ? 'boolean' : 'number');
};
