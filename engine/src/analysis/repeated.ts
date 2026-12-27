import { serverTexts } from '../i18n/server.js';
import { isObject, type Json } from '../model/model.js';
import { valueAt } from './drawable.js';
import type { DataIssue, Path } from './issues.js';
import type { ReadText } from './reading.js';

/* An id that is there twice goes on the second one that the person wrote. The data has another order: the boxes of a zone go after those of the diagram. */

/** The lists whose elements share their ids. */
const SHARED: readonly (readonly string[])[] = [['nodes', 'zones']];

/** The places of an id in these lists, at any depth. */
function placesOf(id: string, value: Json, path: Path, lists: readonly string[]): Path[] {
  if (!isObject(value)) return [];
  const own = value.id === id && typeof path.at(-1) === 'number' ? [[...path, 'id']] : [];
  return [
    ...own,
    ...lists.flatMap((key) => {
      const list: Json | undefined = value[key];
      return Array.isArray(list) ? list.flatMap((child, i) => placesOf(id, child, [...path, key, i], lists)) : [];
    }),
  ];
}

export function onSecondOne(read: ReadText, data: Json, issues: readonly DataIssue[]): DataIssue[] {
  const seen = new Map<string, Path[]>();
  return issues.map((issue) => {
    const { path, message, isName } = issue;
    const id = isName && path.at(-1) === 'id' ? valueAt(data, path) : undefined;
    if (typeof id !== 'string' || message !== serverTexts().render.duplicateId(id)) return issue;
    const root = path[0] === 'pages' ? path.slice(0, 3) : [];
    const list = String(path.at(-3));
    const key = [...root, list, id].join('\0');
    const places =
      seen.get(key) ??
      placesOf(id, valueAt(data, root) ?? null, root, SHARED.find((lists) => lists.includes(list)) ?? [list])
        .map((place) => ({ place, span: read.spanOf(place, message) }))
        .sort((a, b) => a.span.line - b.span.line || a.span.col - b.span.col)
        .slice(1)
        .map(({ place }) => place);
    const [next = path, ...rest] = places;
    seen.set(key, rest);
    return { ...issue, path: next };
  });
}
