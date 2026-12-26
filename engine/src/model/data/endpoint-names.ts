import { isObject, type Json } from '../model.js';
import type { PieceIndex } from '../scene/targets.js';

/** One name for each pair of ends. */
export const endsKey = (from: Json | undefined, to: Json | undefined): string => JSON.stringify([from, to]);

/** The box of a row: `api` of `api.crear`; an empty text when the name has no box. */
export const boxOfRow = (name: string): string => name.slice(0, Math.max(0, name.lastIndexOf('.')));

/** The other names of a connection that goes to a row: it joins its box too. */
export function boxKeys(from: string, to: string, isRow: (name: string) => boolean): string[] {
  const namesOf = (end: string): string[] => (isRow(end) ? [end, boxOfRow(end)] : [end]);
  return namesOf(from).flatMap((start) => namesOf(to).map((end) => endsKey(start, end))).slice(1);
}

/** The end of a connection with the new name of its box, also when it goes to one of its rows; undefined when the box has none. */
export function endWith(end: Json | undefined, nameOf: (box: string) => string | undefined): string | undefined {
  if (typeof end !== 'string') return undefined;
  const box = boxOfRow(end);
  const name = nameOf(box);
  return nameOf(end) ?? (name === undefined ? undefined : `${name}${end.slice(box.length)}`);
}

export interface MissingRow {
  box: string;
  id: string;
  /** The ones that the box has. */
  known: string[];
}

/** What `caja.fila` names when the box is there and the row is not. */
export function missingRowOf(name: Json | undefined, pieces: PieceIndex): MissingRow | undefined {
  if (typeof name !== 'string' || pieces.piece(name)) return undefined;
  const dot = name.lastIndexOf('.');
  const box = boxOfRow(name);
  const found = pieces.piece(box);
  if (found?.role !== 'node' || found.path.includes('endpoints')) return undefined;
  const { endpoints } = found.element;
  const known = (Array.isArray(endpoints) ? endpoints : []).flatMap((row) => (isObject(row) && typeof row.id === 'string' ? [row.id] : []));
  return { box, id: name.slice(dot + 1), known };
}
