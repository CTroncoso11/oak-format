import type { ClassRelationKind, EdgeKind, EdgeLine, EdgeMarker, GeometryParams, ShapeGeometry } from '../kinds.js';
import type { JsonObject, PaletteItem, PartDiagramType, VisualKind } from '../model.js';
import type { Size } from '../edit/placement.js';
import { modelTexts } from '../../i18n/model.js';

/** Whether a shape is a must of its notation or a good addition. */
export type Priority = 'M' | 'S';

export type ShapeFamily =
  | 'basic'
  | 'general'
  | 'arrows'
  | 'advanced'
  | 'flowchart'
  | 'dfd'
  | 'uml-structure'
  | 'uml-activity'
  | 'uml-state'
  | 'uml-sequence'
  | 'c4'
  | 'er'
  | 'bpmn';

export const FAMILY_ORDER: readonly ShapeFamily[] = [
  'basic',
  'general',
  'arrows',
  'advanced',
  'flowchart',
  'dfd',
  'uml-structure',
  'uml-activity',
  'uml-state',
  'uml-sequence',
  'c4',
  'er',
  'bpmn',
];

const families = modelTexts().families;

export const FAMILY_LABEL: Record<ShapeFamily, string> = {
  basic: families.basic,
  general: families.general,
  arrows: families.arrows,
  advanced: families.advanced,
  flowchart: families.flowchart,
  dfd: families.dfd,
  'uml-structure': families.umlStructure,
  'uml-activity': families.umlActivity,
  'uml-state': families.umlState,
  'uml-sequence': families.umlSequence,
  c4: families.c4,
  er: families.er,
  bpmn: families.bpmn,
};

export type CatalogScope = VisualKind | 'free';
export type PaletteKind = VisualKind | PartDiagramType;

export interface CatalogText {
  maxLines?: number;
  wrapMax?: number;
  underline?: boolean;
  italic?: boolean;
  stereotype?: string;
}

export interface CatalogCreate {
  into: 'node' | 'zone' | 'shape';
  base: string;
  fields: JsonObject;
}

export interface CatalogEntry {
  id: string;
  label: string;
  kind: CatalogScope;
  family: ShapeFamily;
  alsoIn?: readonly ShapeFamily[];
  priority: Priority;
  item: PaletteItem;
  geometry: ShapeGeometry;
  params?: GeometryParams;
  size: Size;
  aspect: 'free' | 'fixed';
  keywords: readonly string[];
  match: JsonObject;
  create?: CatalogCreate;
  text?: CatalogText;
}

export interface EdgeFields {
  kind?: EdgeKind;
  start?: EdgeMarker;
  end?: EdgeMarker;
  line?: EdgeLine;
  label?: string;
}

export interface EdgePreset {
  id: string;
  label: string;
  family: ShapeFamily;
  keywords: readonly string[];
  relation?: ClassRelationKind;
  edge?: EdgeFields;
}

export interface RelationLook {
  label: string;
  reversed: boolean;
  line: EdgeLine;
  start?: EdgeMarker;
  end?: EdgeMarker;
  text?: string;
}

export interface CatalogSection {
  family: ShapeFamily;
  label: string;
  entries: readonly CatalogEntry[];
  edges: readonly EdgePreset[];
  count: number;
}

/** The palette item of a drawn shape. */
export const shape = (id: string): { type: 'shape'; id: string } => ({ type: 'shape', id });
