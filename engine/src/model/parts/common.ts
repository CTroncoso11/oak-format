import { modelTexts } from '../../i18n/model.js';
import { ID_PATTERN } from '../ids.js';
import { isObject, type Json, type JsonObject } from '../model.js';
import { comparePaths, getAt, insertAt, listAt, pathOf, produce, removeAll, splitPath } from '../path.js';
import type { PartEdit } from './types.js';

export const str = (v: Json | undefined): string => (typeof v === 'string' ? v : '');
export const objects = (v: Json | undefined): JsonObject[] => (Array.isArray(v) ? v.filter(isObject) : []);
export const strings = (v: Json | undefined): string[] => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []);

/** The names that a new part with an id cannot take: those of its list and those of the free shapes. */
export const takenBeside = (doc: JsonObject, ids: readonly string[]): Set<string> => new Set([...ids, ...objects(doc.shapes).map(({ id }) => str(id))]);

/** Paths without those nested inside another selected path (deleting a parent already takes its children). */
export function outermost(paths: readonly string[]): string[] {
  const sorted = [...new Set(paths)].sort(comparePaths);
  return sorted.filter((p, i) => !sorted.slice(0, i).some((q) => p.startsWith(`${q}.`)));
}

/** Copies each element right after itself; `fresh` adjusts the copy (new id, …) and sees the copies made so far. */
export function duplicateAfter(doc: JsonObject, paths: readonly string[], fresh: (copy: JsonObject, draft: JsonObject) => void = () => undefined): PartEdit | undefined {
  const list = outermost(paths).filter((p) => splitPath(p) && isObject(getAt(doc, p)));
  if (list.length === 0) return undefined;
  const copies: JsonObject[] = [];
  const next = produce(doc, (d) => {
    for (const p of [...list].reverse()) {
      const at = splitPath(p);
      const arr = at && listAt(d, at.list);
      const src = at && arr?.[at.index];
      if (!at || !arr || !isObject(src)) continue;
      const copy = structuredClone(src);
      fresh(copy, d);
      arr.splice(at.index + 1, 0, copy);
      copies.unshift(copy);
    }
  });
  const out = copies.flatMap((c) => pathOf(next, c) ?? []);
  return out.length > 0 ? { doc: next, paths: out } : undefined;
}

/** Removes the elements unless that would leave one of `required` arrays empty (the schema needs at least one). */
export function removeGuarded(doc: JsonObject, paths: readonly string[], required: readonly string[]): JsonObject {
  const next = removeAll(doc, outermost(paths));
  return required.some((r) => (listAt(doc, r)?.length ?? 0) > 0 && (listAt(next, r)?.length ?? 0) === 0) ? doc : next;
}

/** Appends after the selected sibling (same array) or at the end of `list`; selects the new element. */
export function insertNear(doc: JsonObject, list: string, after: string | undefined, value: Json): PartEdit | undefined {
  const at = after === undefined ? undefined : splitPath(after);
  const index = at && at.list === list ? at.index + 1 : (listAt(doc, list)?.length ?? 0);
  const r = insertAt(doc, list, index, value);
  return r && { doc: r.doc, paths: [r.path] };
}

/** Validates a new id against the pattern and the ids already in use; undefined when it is fine. */
export function idProblem(next: string, current: string, taken: readonly string[]): string | undefined {
  if (next === current) return undefined;
  if (!ID_PATTERN.test(next)) return modelTexts().ids.invalid;
  return taken.includes(next) ? modelTexts().ids.taken(next) : undefined;
}

/** Visits every object in the document (depth first), so references can be rewritten wherever they live. */
export function eachObject(v: Json, fn: (o: JsonObject) => void): void {
  if (Array.isArray(v)) for (const x of v) eachObject(x, fn);
  else if (isObject(v)) {
    fn(v);
    for (const x of Object.values(v)) eachObject(x, fn);
  }
}
