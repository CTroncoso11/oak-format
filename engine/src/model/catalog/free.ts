import type { GeometryParams, ShapeGeometry } from '../kinds.js';
import type { JsonObject } from '../model.js';
import type { CatalogEntry, CatalogText, ShapeFamily } from './types.js';

export interface FreeSpec {
  id: string;
  label: string;
  family: ShapeFamily;
  priority: 'M' | 'S';
  geometry: ShapeGeometry;
  params?: GeometryParams;
  size: { w: number; h: number };
  aspect?: 'free' | 'fixed';
  keywords: readonly string[];
  base: string;
  fields: JsonObject;
  match?: JsonObject;
  alsoIn?: readonly ShapeFamily[];
  text?: CatalogText;
}

const item = (id: string): { type: 'shape'; id: string } => ({ type: 'shape', id });

export function freeEntry(s: FreeSpec): CatalogEntry {
  return {
    id: s.id,
    label: s.label,
    kind: 'free',
    family: s.family,
    ...(s.alsoIn ? { alsoIn: s.alsoIn } : {}),
    priority: s.priority,
    item: item(s.id),
    geometry: s.geometry,
    ...(s.params ? { params: s.params } : {}),
    size: s.size,
    aspect: s.aspect ?? 'free',
    keywords: s.keywords,
    match: s.match ?? s.fields,
    create: { into: 'shape', base: s.base, fields: s.fields },
    ...(s.text ? { text: s.text } : {}),
  };
}
