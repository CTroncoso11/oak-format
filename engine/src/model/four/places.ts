import { isObject, type Json, type JsonObject } from '../model.js';
import { expansionOf, type FourExpansion } from './expand.js';
import type { ActionPlace } from './actions.js';
import { classRefs } from './shelves.js';
import type { FourPath } from './types.js';

/* Where the person wrote what is wrong in the document that `expandFour` made. */

const childOf = (at: Json | undefined, key: string | number): Json | undefined => (Array.isArray(at) ? at[Number(key)] : isObject(at) && Object.hasOwn(at, key) ? at[key] : undefined);

export const valueAt = (owner: JsonObject, path: FourPath): Json | undefined => path.reduce<Json | undefined>(childOf, owner);

/** What says on which piece an effect runs. */
const TARGETS: readonly (string | number | undefined)[] = ['on', 'path', 'to'];

function actionPath({ path, effect, isOpened }: ActionPlace, rest: FourPath): FourPath {
  if (!isOpened) return [...path, ...rest];
  if (TARGETS.includes(rest[0])) return [...path, 'on'];
  // Of the whole action, as that there are too many, it is the `run` that has the fault.
  return effect && rest.length > 0 ? [...effect, ...rest] : path;
}

/** The path of a field that a template gives: that of the template when it is of this same diagram, or the `as` of the box. */
function templatePath(diagram: JsonObject, box: JsonObject, at: FourPath, rest: FourPath, { openElement }: FourExpansion): FourPath {
  const name = openElement(box).from.get(String(rest[0]));
  const isOwn = name !== undefined && valueAt(diagram, ['templates', name, rest[0] ?? '']) !== undefined;
  return isOwn ? ['templates', name, ...rest] : [...at, 'as'];
}

/** The same place in `diagram` of a path of the document that `expandFour` made with it. */
export function writtenPath(diagram: JsonObject, doc: JsonObject, path: FourPath): FourPath {
  const expansion = expansionOf(doc);
  if (!expansion) return path;
  let [raw, made]: (Json | undefined)[] = [diagram, doc];
  let action: { place: ActionPlace; rest: FourPath } | undefined;
  for (const [i, key] of path.entries()) {
    made = childOf(made, key);
    const place = isObject(made) ? expansion.places.get(made) : undefined;
    if (place) action = { place, rest: path.slice(i + 1) };
    if (action) continue;
    if (isObject(raw) && raw.as !== undefined) {
      if (raw[key] === undefined) return templatePath(diagram, raw, path.slice(0, i), path.slice(i), expansion);
      const own = classRefs(raw.class).length;
      if (key === 'class' && Number(path[i + 1] ?? 0) >= own) return [...path.slice(0, i), 'as'];
      if (key === 'class' && !Array.isArray(raw.class)) return path.slice(0, i + 1);
    }
    raw = childOf(raw, key);
  }
  return action ? actionPath(action.place, action.rest) : path;
}
