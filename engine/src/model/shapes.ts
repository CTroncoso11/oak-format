import { modelTexts } from '../i18n/model.js';
import { catalogEntryOfShape, type CatalogEntry } from './catalog.js';
import { takeId } from './ids.js';
import { FREE_SHAPE_KINDS, type FreeShapeKind } from './kinds.js';
import { isObject, type Box, type Json, type JsonObject, type Patch, type Point, type ShapeColor, type ShapeKind } from './model.js';
import { applyPatch, produce } from './path.js';
import { lookAlone } from './look/resolve.js';
import { retie } from './ties.js';
import type { Definitions } from '../specs/look.js';
import { shapeDefaultSize } from '../size/defaults.js';
import { shapeSize } from '../size/shape.js';
import type { Size } from './edit/placement.js';

export { shapeDefaultSize };

/* Free shapes drawn over any diagram (`shapes` of the spec), in file coordinates like `positions`. */

export const SHAPE_KINDS = FREE_SHAPE_KINDS;
export const SHAPE_COLORS: readonly ShapeColor[] = ['teal', 'green', 'amber', 'red', 'gray', 'blue'];

const legacyLabels = (): Partial<Record<FreeShapeKind, string>> => {
  const n = modelTexts().names;
  return {
    rect: n.rectangle, ellipse: n.ellipse, diamond: n.diamond, text: n.text, arrow: n.arrow,
    icon: n.icon, table: n.table, list: n.list, container: n.container, 'partial-rect': n.partialRectangle,
  };
};
const LEGACY_ID_BASE: Partial<Record<FreeShapeKind, string>> = {
  rect: 'rect', ellipse: 'elipse', diamond: 'rombo', text: 'texto', arrow: 'flecha',
  icon: 'icono', table: 'tabla', list: 'lista', container: 'contenedor', 'partial-rect': 'rectangulo-parcial',
};
export function shapeLabel(shape: JsonObject): string {
  const kind = shapeKind(shape);
  return catalogEntryOfShape(shape)?.label ?? legacyLabels()[kind] ?? kind;
}

export function shapeIdBase(kind: FreeShapeKind): string {
  return catalogEntryOfShape({ kind })?.create?.base ?? LEGACY_ID_BASE[kind] ?? kind;
}

export type FreeShapeField = 'radius' | 'line' | 'weight' | 'start' | 'end' | 'route' | 'direction' | 'fixed' | 'icon' | 'rows' | 'header' | 'listStyle';

const DIRECTIONAL: ReadonlySet<string> = new Set<FreeShapeKind>(['block-arrow', 'block-arrow-double', 'brace', 'bracket', 'step', 'process-arrow', 'swimlane']);

export function freeShapeFields(kind: ShapeKind): readonly FreeShapeField[] {
  const fields: FreeShapeField[] = [];
  if (kind === 'rect') fields.push('radius');
  if (kind === 'icon') fields.push('icon');
  if (kind === 'table') fields.push('rows', 'header');
  if (kind === 'list') fields.push('rows', 'header', 'listStyle');
  if (kind === 'container') fields.push('header');
  fields.push('line', 'weight');
  if (kind === 'arrow') fields.push('start', 'end', 'route');
  if (DIRECTIONAL.has(kind)) fields.push('direction');
  fields.push('fixed');
  return fields;
}

const DUPLICATE_OFFSET = 24;
export const MIN_SIDE = 8;

const objects = (v: Json | undefined): JsonObject[] => (Array.isArray(v) ? v.filter(isObject) : []);
const num = (v: Json | undefined): number | undefined => (typeof v === 'number' ? v : undefined);

export const shapesOf = (doc: JsonObject): JsonObject[] => objects(doc.shapes);

export const findShape = (doc: JsonObject, id: string): JsonObject | undefined => shapesOf(doc).find((s) => s.id === id);

export const isShapeKind = (v: Json | undefined): v is ShapeKind => typeof v === 'string' && SHAPE_KINDS.some((k) => k === v);

export function shapeKind(shape: JsonObject): ShapeKind {
  return isShapeKind(shape.kind) ? shape.kind : 'rect';
}

/** Every `id` the document declares anywhere (diagram elements, shapes, comments), so new ids never collide. */
export function allDocIds(doc: Json): Set<string> {
  const ids = new Set<string>();
  const visit = (v: Json): void => {
    if (Array.isArray(v)) v.forEach(visit);
    else if (isObject(v)) {
      for (const [k, child] of Object.entries(v)) {
        if (k === 'positions') continue;
        if (k === 'id' && typeof child === 'string') ids.add(child);
        else visit(child);
      }
    }
  };
  visit(doc);
  return ids;
}

export interface NewShape {
  id?: string;
  kind: ShapeKind;
  from: Point;
  to?: Point;
  text?: string;
  fields?: JsonObject;
}

const round = (v: number): number => Math.round(v);

const newText = (spec: Pick<NewShape, 'kind' | 'text'>): string | undefined => spec.text ?? (spec.kind === 'text' ? modelTexts().names.text : undefined);

/** Size a new shape (not an arrow) is drawn at in this document, with the width and height asked for, if any. */
export function newShapeSize(doc: JsonObject, spec: Pick<NewShape, 'kind' | 'text' | 'fields'>, asked: { width?: number; height?: number } = {}, shared?: Definitions): Size {
  const text = newText(spec);
  const shape: JsonObject = { ...spec.fields, kind: spec.kind, ...(text ? { text } : {}), ...asked };
  return shapeSize(spec.kind, shapesOf(lookAlone(doc, 'shapes', shape, shared))[0] ?? shape);
}

/** Size of the free shape an entry of the catalogue creates in this document. */
export function entryShapeSize(doc: JsonObject, entry: CatalogEntry, shared?: Definitions): Size {
  const fields = entry.create?.fields ?? {};
  const kind = shapeKind(fields);
  return kind === 'arrow' ? entry.size : newShapeSize(doc, { kind, fields }, {}, shared);
}

/** Normalised box between two corners; a click (no `to`) gets the kind's default size from `from`. */
function frame(kind: ShapeKind, from: Point, to: Point | undefined): Box {
  const size = shapeDefaultSize(kind);
  const end = to ?? { x: from.x + size.w, y: from.y + size.h };
  const x = Math.min(from.x, end.x);
  const y = Math.min(from.y, end.y);
  return { x, y, w: Math.max(MIN_SIDE, Math.abs(end.x - from.x)), h: Math.max(MIN_SIDE, Math.abs(end.y - from.y)) };
}

export function shapeObject(spec: NewShape, id: string): JsonObject {
  const preset: JsonObject = spec.fields ? structuredClone(spec.fields) : {};
  if (spec.kind === 'arrow') {
    const end = spec.to ?? { x: spec.from.x + shapeDefaultSize('arrow').w, y: spec.from.y };
    const arrow: JsonObject = { ...preset, id, kind: 'arrow', x: round(spec.from.x), y: round(spec.from.y), x2: round(end.x), y2: round(end.y) };
    if (spec.text) arrow.text = spec.text;
    return arrow;
  }
  const b = frame(spec.kind, spec.from, spec.to);
  const out: JsonObject = { ...preset, id, kind: spec.kind, x: round(b.x), y: round(b.y) };
  if (spec.kind !== 'text' || spec.to !== undefined) Object.assign(out, { width: round(b.w), height: round(b.h) });
  const text = newText(spec);
  if (text) out.text = text;
  return out;
}

export function addShape(doc: JsonObject, spec: NewShape): { doc: JsonObject; id: string } {
  const id = spec.id ?? takeId(shapeIdBase(spec.kind), allDocIds(doc));
  const next = produce(doc, (d) => {
    d.shapes = [...shapesOf(d), shapeObject(spec, id)];
  });
  return { doc: next, id };
}

function eachShape(doc: JsonObject, ids: readonly string[], fn: (s: JsonObject) => void): JsonObject {
  const wanted = new Set(ids);
  if (!shapesOf(doc).some((s) => typeof s.id === 'string' && wanted.has(s.id))) return doc;
  return produce(doc, (d) => {
    for (const s of shapesOf(d)) if (typeof s.id === 'string' && wanted.has(s.id)) fn(s);
  });
}

export function patchShape(doc: JsonObject, id: string, patch: Patch): JsonObject {
  return eachShape(doc, [id], (s) => applyPatch(s, patch));
}

export function moveShapes(doc: JsonObject, ids: readonly string[], delta: Point): JsonObject {
  if (delta.x === 0 && delta.y === 0) return doc;
  return eachShape(doc, ids, (s) => {
    for (const [kx, ky] of [['x', 'y'], ['x2', 'y2']] as const) {
      const x = num(s[kx]);
      const y = num(s[ky]);
      if (x !== undefined) s[kx] = round(x + delta.x);
      if (y !== undefined) s[ky] = round(y + delta.y);
    }
  });
}

/** New box of an outlined/text shape, or new ends of an arrow (x,y → x2,y2). */
export function reshape(doc: JsonObject, id: string, box: Box): JsonObject {
  return eachShape(doc, [id], (s) => {
    if (shapeKind(s) === 'arrow') Object.assign(s, { x: round(box.x), y: round(box.y), x2: round(box.x + box.w), y2: round(box.y + box.h) });
    else Object.assign(s, { x: round(box.x), y: round(box.y), width: round(Math.max(MIN_SIDE, box.w)), height: round(Math.max(MIN_SIDE, box.h)) });
  });
}

export function removeShapes(doc: JsonObject, ids: readonly string[]): JsonObject {
  const gone = new Set(ids);
  const keep = shapesOf(doc).filter((s) => !(typeof s.id === 'string' && gone.has(s.id)));
  if (keep.length === shapesOf(doc).length) return doc;
  return produce(doc, (d) => {
    if (keep.length > 0) d.shapes = keep;
    else delete d.shapes;
  });
}

/** Ids and group names in use: a new id or group never reuses one. */
const takenNames = (doc: JsonObject): Set<string> => new Set([...allDocIds(doc), ...shapesOf(doc).flatMap((s) => (typeof s.group === 'string' ? [s.group] : []))]);

/** Copies shapes, by default next to themselves. */
export function duplicateShapes(
  doc: JsonObject,
  ids: readonly string[],
  delta: Point = { x: DUPLICATE_OFFSET, y: DUPLICATE_OFFSET },
  renamed?: ReadonlyMap<string, string>,
): { doc: JsonObject; ids: string[] } {
  return insertShapes(doc, pickShapes(doc, ids), delta, renamed);
}

export function pickShapes(doc: JsonObject, ids: readonly string[]): JsonObject[] {
  const wanted = new Set(ids);
  return shapesOf(doc).filter((s) => typeof s.id === 'string' && wanted.has(s.id));
}

/** Box of a shape of a resolved document: an arrow by its ends, one without a size as big as it is drawn. */
export function shapeBox(s: JsonObject): Box {
  const x = num(s.x) ?? 0;
  const y = num(s.y) ?? 0;
  if (shapeKind(s) === 'arrow') {
    const x2 = num(s.x2) ?? x;
    const y2 = num(s.y2) ?? y;
    return { x: Math.min(x, x2), y: Math.min(y, y2), w: Math.abs(x2 - x), h: Math.abs(y2 - y) };
  }
  const w = num(s.width);
  const h = num(s.height);
  if (w !== undefined && h !== undefined) return { x, y, w, h };
  const size = shapeSize(shapeKind(s), s);
  return { x, y, w: w ?? size.w, h: h ?? size.h };
}

/**
 * Adds copies of `sources`, moved by `delta`, with new ids; the copies of one group form a new group. An arrow tied to
 * something copied with it is tied to the copy; `renamed` has the ids of the nodes already copied.
 */
export function insertShapes(doc: JsonObject, sources: readonly JsonObject[], delta: Point, renamed: ReadonlyMap<string, string> = new Map()): { doc: JsonObject; ids: string[] } {
  if (sources.length === 0) return { doc, ids: [] };
  const known = allDocIds(doc);
  const taken = takenNames(doc);
  const groups = new Map<string, string>();
  const ids = new Map(renamed);
  for (const s of sources) if (typeof s.id === 'string') ids.set(s.id, takeId(s.id, taken));
  const copies = sources.map((s) => {
    const copy = structuredClone(s);
    copy.id = (typeof s.id === 'string' ? ids.get(s.id) : undefined) ?? takeId('forma', taken);
    retie(copy, ids, known);
    if (typeof s.group === 'string') {
      const g = groups.get(s.group) ?? takeId(s.group, taken);
      groups.set(s.group, g);
      copy.group = g;
    }
    return copy;
  });
  const next = moveShapes(
    produce(doc, (d) => {
      d.shapes = [...shapesOf(d), ...copies];
    }),
    copies.flatMap((c) => (typeof c.id === 'string' ? [c.id] : [])),
    delta,
  );
  return { doc: next, ids: copies.flatMap((c) => (typeof c.id === 'string' ? [c.id] : [])) };
}

/** The ids plus every shape sharing a group with one of them (a click on a grouped shape takes its group). */
export function withGroups(doc: JsonObject, ids: readonly string[]): string[] {
  const shapes = shapesOf(doc);
  const groups = new Set(shapes.filter((s) => ids.includes(String(s.id)) && typeof s.group === 'string').map((s) => String(s.group)));
  const out = shapes.filter((s) => ids.includes(String(s.id)) || (typeof s.group === 'string' && groups.has(s.group))).map((s) => String(s.id));
  return out.length > 0 ? out : [...ids];
}

export function groupShapes(doc: JsonObject, ids: readonly string[]): JsonObject {
  if (ids.length < 2) return doc;
  const group = takeId('grupo', takenNames(doc));
  return eachShape(doc, ids, (s) => {
    s.group = group;
  });
}

export function ungroupShapes(doc: JsonObject, ids: readonly string[]): JsonObject {
  if (!shapesOf(doc).some((s) => ids.includes(String(s.id)) && 'group' in s)) return doc;
  return eachShape(doc, ids, (s) => {
    delete s.group;
  });
}
