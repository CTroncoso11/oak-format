import { takeId } from './ids.js';
import { isObject, type Box, type Json, type JsonObject, type Point } from './model.js';
import { produce } from './path.js';
import { addShape, allDocIds, findShape, shapeBox, shapeIdBase, shapeKind, shapesOf } from './shapes.js';

/* Free arrows tied to elements (`from`, `to`): what joins a free shape with anything, in every diagram type. */

const ENDS = ['from', 'to'] as const;

export interface TieOptions {
  label?: string | undefined;
  /** Look of the arrow (start, end, line, route…). */
  fields?: JsonObject;
}

export const isTied = (shape: JsonObject): boolean => shapeKind(shape) === 'arrow' && ENDS.some((end) => typeof shape[end] === 'string');

const centre = (b: Box): Point => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

/** Whether an arrow already goes from one element to the other. */
export const tieBetween = (doc: JsonObject, from: string, to: string): JsonObject | undefined => shapesOf(doc).find((s) => isTied(s) && s.from === from && s.to === to);

/** Adds an arrow tied to both elements. Its own points are only a fallback: the drawing takes the ends from the elements. */
export function tie(doc: JsonObject, from: string, to: string, boxes: Record<string, Box>, opts: TieOptions = {}): { doc: JsonObject; id: string } {
  const at = (id: string): Point => {
    const shape = findShape(doc, id);
    const box = shape ? shapeBox(shape) : boxes[id];
    return box ? centre(box) : { x: 0, y: 0 };
  };
  const id = takeId(shapeIdBase('arrow'), allDocIds(doc));
  return addShape(doc, { id, kind: 'arrow', from: at(from), to: at(to), ...(opts.label ? { text: opts.label } : {}), fields: { route: 'ortho', ...opts.fields, from, to } });
}

/** Arrows tied to an element that `doc` had and `next` no longer has go with it, as the connections of a node do. */
export function dropCutTies(next: JsonObject, before: ReadonlySet<string>, after: ReadonlySet<string>): JsonObject {
  const cut = (v: Json | undefined): boolean => typeof v === 'string' && before.has(v) && !after.has(v);
  const gone = shapesOf(next).filter((s) => isTied(s) && ENDS.some((end) => cut(s[end])));
  if (gone.length === 0) return next;
  return produce(next, (d) => {
    const keep = shapesOf(d).filter((s) => !gone.some((g) => g.id === s.id));
    if (keep.length > 0) d.shapes = keep;
    else delete d.shapes;
  });
}

/** Ties follow a renamed element. */
export function retargetTies(doc: JsonObject, from: string, to: string): JsonObject {
  if (!shapesOf(doc).some((s) => ENDS.some((end) => s[end] === from))) return doc;
  return produce(doc, (d) => {
    for (const s of shapesOf(d)) for (const end of ENDS) if (s[end] === from) s[end] = to;
  });
}

/** Ids of the arrows whose two ends are among `ids`: they are copied with them. */
export function tiesWithin(doc: JsonObject, ids: readonly string[]): string[] {
  const inside = new Set(ids);
  return shapesOf(doc).flatMap((s) => (isTied(s) && ENDS.every((end) => typeof s[end] === 'string' && inside.has(s[end])) && typeof s.id === 'string' ? [s.id] : []));
}

/** Points a copied arrow at the copies of its elements; an end whose element is not in `doc` is left loose. */
export function retie(copy: JsonObject, renamed: ReadonlyMap<string, string>, known: ReadonlySet<string>): void {
  if (!isObject(copy)) return;
  for (const end of ENDS) {
    const id = copy[end];
    if (typeof id !== 'string') continue;
    const next = renamed.get(id);
    if (next !== undefined) copy[end] = next;
    else if (!known.has(id)) delete copy[end];
  }
}
