import { isObject, type Json, type JsonObject, type Patch } from './model.js';

/* JSON paths with dot-separated keys and array indexes (`steps.3.else.0.steps.1`); '' is the document itself. */

type Key = string | number;

const INDEX = /^\d+$/;

export const parsePath = (path: string): Key[] => (path === '' ? [] : path.split('.').map((k) => (INDEX.test(k) ? Number(k) : k)));

export const joinPath = (...parts: (string | number)[]): string => parts.filter((p) => p !== '').join('.');

export const isInside = (path: string, ancestor: string): boolean => ancestor === '' || path.startsWith(`${ancestor}.`);

/** The array holding the element at `path` and its index there; undefined when the last key is not an index. */
export function splitPath(path: string): { list: string; index: number } | undefined {
  const keys = path.split('.');
  const last = keys.pop();
  return last !== undefined && INDEX.test(last) ? { list: keys.join('.'), index: Number(last) } : undefined;
}

function child(v: Json | undefined, k: Key): Json | undefined {
  if (typeof k === 'number') return Array.isArray(v) ? v[k] : undefined;
  return isObject(v) ? v[k] : undefined;
}

export function getAt(doc: Json, path: string): Json | undefined {
  let v: Json | undefined = doc;
  for (const k of parsePath(path)) v = child(v, k);
  return v;
}

export function objectAt(doc: Json, path: string): JsonObject | undefined {
  const v = getAt(doc, path);
  return isObject(v) ? v : undefined;
}

export function listAt(doc: Json, path: string): Json[] | undefined {
  const v = getAt(doc, path);
  return Array.isArray(v) ? v : undefined;
}

export function produce(doc: JsonObject, fn: (draft: JsonObject) => void): JsonObject {
  const draft = structuredClone(doc);
  fn(draft);
  return draft;
}

/** Path of `target` (by identity) inside `root`, searched depth first. */
export function pathOf(root: Json, target: Json): string | undefined {
  if (root === target) return '';
  const entries: [Key, Json][] = Array.isArray(root) ? root.map((v, i) => [i, v]) : isObject(root) ? Object.entries(root) : [];
  for (const [k, v] of entries) {
    if (typeof v !== 'object' || v === null) continue;
    const sub = pathOf(v, target);
    if (sub !== undefined) return joinPath(k, sub);
  }
  return undefined;
}

/** `pathOf` for many objects, with one walk. */
export function pathsOf(root: Json, targets: ReadonlySet<Json>): Map<Json, string> {
  const found = new Map<Json, string>();
  const visit = (v: Json, path: string): void => {
    if (typeof v !== 'object' || v === null) return;
    if (targets.has(v) && !found.has(v)) found.set(v, path);
    const inside = path === '' ? '' : `${path}.`;
    if (Array.isArray(v)) v.forEach((child, i) => visit(child, `${inside}${i}`));
    else for (const key of Object.keys(v)) visit(v[key] ?? null, `${inside}${key}`);
  };
  visit(root, '');
  return found;
}

/** Sets a field whose name is data, such as an id: assigning `__proto__` would change the object itself. */
export function put<T>(obj: Record<string, T>, key: string, value: T): void {
  Object.defineProperty(obj, key, { value, enumerable: true, configurable: true, writable: true });
}

/** Empty strings, empty arrays and undefined delete the key, like the graph inspector does. */
export function applyPatch(o: JsonObject, patch: Patch): void {
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined || v === '' || (Array.isArray(v) && v.length === 0)) delete o[k];
    else o[k] = v;
  }
}

export function patchAt(doc: JsonObject, path: string, patch: Patch): JsonObject {
  if (!objectAt(doc, path)) return doc;
  return produce(doc, (d) => {
    const o = objectAt(d, path);
    if (o) applyPatch(o, patch);
  });
}

export function setAt(doc: JsonObject, path: string, value: Json): JsonObject {
  const at = splitPath(path) ?? parentKey(path);
  if (!at) return doc;
  return produce(doc, (d) => {
    const owner = getAt(d, at.list);
    if (Array.isArray(owner) && typeof at.index === 'number') owner[at.index] = value;
    else if (isObject(owner) && typeof at.index === 'string') owner[at.index] = value;
  });
}

function parentKey(path: string): { list: string; index: string } | undefined {
  const keys = path.split('.');
  const last = keys.pop();
  return last === undefined || last === '' ? undefined : { list: keys.join('.'), index: last };
}

/** Removes array elements; deeper and later paths go first so the remaining indexes stay valid. */
export function removeAll(doc: JsonObject, paths: readonly string[]): JsonObject {
  const order = [...new Set(paths)].sort((a, b) => comparePaths(b, a));
  const valid = order.filter((p) => splitPath(p) && getAt(doc, p) !== undefined);
  if (valid.length === 0) return doc;
  return produce(doc, (d) => {
    for (const p of valid) {
      const at = splitPath(p);
      const list = at && listAt(d, at.list);
      if (at && list) list.splice(at.index, 1);
    }
  });
}

/** Document order: parents before children, earlier siblings first. */
export function comparePaths(a: string, b: string): number {
  const x = parsePath(a);
  const y = parsePath(b);
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const p = x[i];
    const q = y[i];
    if (p === q) continue;
    if (typeof p === 'number' && typeof q === 'number') return p - q;
    return String(p) < String(q) ? -1 : 1;
  }
  return x.length - y.length;
}

/** Inserts `value` into the array at `list` (created when missing) and returns the new element's path. */
export function insertAt(doc: JsonObject, list: string, index: number, value: Json): { doc: JsonObject; path: string } | undefined {
  let path: string | undefined;
  const next = produce(doc, (d) => {
    let arr = listAt(d, list);
    if (!arr) {
      const key = parentKey(list);
      const parent = key && objectAt(d, key.list);
      if (!key || !parent) return;
      arr = [];
      parent[key.index] = arr;
    }
    const at = Math.max(0, Math.min(index, arr.length));
    arr.splice(at, 0, value);
    path = joinPath(list, at);
  });
  return path === undefined ? undefined : { doc: next, path };
}

/**
 * Moves the element at `from` into the array at `list`, before the element now at `index` (indexes refer to the document
 * before the move). Moving an element into itself or its own descendants is refused.
 */
export function moveTo(doc: JsonObject, from: string, list: string, index: number): { doc: JsonObject; path: string } | undefined {
  const src = splitPath(from);
  if (!src || getAt(doc, from) === undefined || list === from || isInside(list, from) || !listAt(doc, list)) return undefined;
  if (src.list === list && (index === src.index || index === src.index + 1)) return undefined;
  let path: string | undefined;
  const next = produce(doc, (d) => {
    const source = listAt(d, src.list);
    const dest = listAt(d, list);
    const item = source?.[src.index];
    if (!source || !dest || item === undefined) return;
    const anchor = dest[index];
    source.splice(src.index, 1);
    const at = anchor === undefined ? dest.length : dest.indexOf(anchor);
    dest.splice(at, 0, item);
    path = pathOf(d, item);
  });
  return path === undefined ? undefined : { doc: next, path };
}
