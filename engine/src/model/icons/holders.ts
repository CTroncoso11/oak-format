import { isObject, type Json, type JsonObject } from '../model.js';

/** What a diagram has beside its pieces. The icons of the packets are not here: they are definitions, and each use of them goes apart. */
export const NOT_PIECES: ReadonlySet<string> = new Set(['colors', 'styles', 'motions', 'packets', 'icons', 'animate', 'comments', 'positions']);

export interface IconHolder {
  holder: JsonObject;
  path: (string | number)[];
}

/** Every object of a diagram with an icon, of any type of diagram: also the parts of the drawings without boxes. */
export function iconHolders(value: Json, path: IconHolder['path'] = []): IconHolder[] {
  if (Array.isArray(value)) return value.flatMap((item, i) => iconHolders(item, [...path, i]));
  if (!isObject(value)) return [];
  const inside = Object.entries(value).flatMap(([key, child]) => (path.length === 0 && NOT_PIECES.has(key) ? [] : iconHolders(child, [...path, key])));
  return typeof value.icon === 'string' ? [{ holder: value, path }, ...inside] : inside;
}
