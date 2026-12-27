import type { Json, JsonObject } from '../model/model.js';
import { isObject } from '../model/model.js';
import { put } from '../model/path.js';
import { definitionAt, stoppersIn, type DataIssue, type Path } from './issues.js';

/* What can be drawn of a file while the person writes it: the wrong fields go, then the elements that do not stand without them, and then what named those elements. */

/** Each round takes away what the one before left without a sense: a field, its element, the connections of that element. */
const ROUNDS = 10;

/** Without them there is no element, so nothing is gained by taking away only the field. */
const NEEDED = new Set<Path[number]>(['id', 'from', 'to']);

const childOf = (value: Json | undefined, key: Path[number]): Json | undefined => {
  if (typeof key === 'number') return Array.isArray(value) ? value[key] : undefined;
  return isObject(value) && Object.hasOwn(value, key) ? value[key] : undefined;
};

export const valueAt = (data: Json, path: Path): Json | undefined => path.reduce<Json | undefined>(childOf, data);

/** The element or the definition that has a field; undefined for a field of the file. */
function elementOf(path: Path): Path | undefined {
  const { length = 0 } = definitionAt(path) ?? [];
  const inList = path.slice(0, -1).reduce<number>((last, key, i) => (typeof key === 'number' ? i + 1 : last), 0);
  const end = Math.max(inList, length < path.length ? length : 0);
  return end > 0 ? path.slice(0, end) : undefined;
}

/** What goes for an issue: the field, or its element when it is nothing without it. */
export function wrongPart(data: Json, path: Path): Path | undefined {
  const [key = '', owner] = [...path].reverse();
  const isCell = typeof key === 'number' && typeof owner === 'number';
  return NEEDED.has(key) || isCell || valueAt(data, path) === undefined ? elementOf(path) : path;
}

/** A copy without these parts; what does not change is the same object. */
export function without(value: Json, paths: readonly Path[]): Json {
  const inside = new Map<Path[number], Path[]>();
  for (const [key, ...rest] of paths) {
    const others = key === undefined ? undefined : inside.get(key);
    if (others) others.push(rest);
    else if (key !== undefined) inside.set(key, [rest]);
  }
  const kept = (key: Path[number], child: Json): Json[] => {
    const wrong = inside.get(key);
    if (!wrong) return [child];
    return wrong.some(({ length }) => length === 0) ? [] : [without(child, wrong)];
  };
  if (Array.isArray(value)) return value.flatMap((child, i) => kept(i, child));
  if (!isObject(value)) return value;
  const out: JsonObject = {};
  for (const [name, child] of Object.entries(value)) for (const left of kept(name, child)) put(out, name, left);
  return out;
}

/** The data without what stops its drawing; undefined when too little is left. `issues` are those of the data as it is. */
export function drawableOf(data: Json, issues: readonly DataIssue[]): Json | undefined {
  let now = data;
  let wrong = issues.filter(({ isNotice }) => !isNotice);
  for (let round = 0; wrong.length > 0; round++) {
    const parts = wrong.flatMap(({ path }) => {
      const part = wrongPart(now, path);
      return part && part.length > 0 ? [part] : [];
    });
    if (parts.length < wrong.length || round === ROUNDS) return undefined;
    now = without(now, parts);
    wrong = stoppersIn(now);
  }
  return now;
}
