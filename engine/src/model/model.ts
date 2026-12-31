import type { DIAGRAM_TYPES } from './diagram-types.js';
import type { CLASS_TILES, FLOW_TILES, FreeShapeKind, STATE_TILES, ZONE_TILES } from './kinds.js';
export type Json = string | number | boolean | null | Json[] | JsonObject;
export interface JsonObject {
  [key: string]: Json;
}

export interface Point {
  x: number;
  y: number;
}

export interface Box extends Point {
  w: number;
  h: number;
}

export type VisualKind = 'architecture' | 'flow' | 'er' | 'class' | 'state';

/** Types edited element by element: a canvas selection holds JSON paths (`steps.3`, `root.children.1`) instead of ids. */
export type PartDiagramType = 'sequence' | 'mindmap' | 'gantt' | 'gitgraph' | 'chart' | 'wireframe' | 'sankey' | 'topic';

export type Selection =
  | { kind: 'none' }
  | { kind: 'node'; ids: string[] }
  | { kind: 'zone'; id: string }
  | { kind: 'lane'; id: string }
  | { kind: 'edge'; index: number }
  | { kind: 'shape'; ids: string[] }
  /** More than one kind of element at once (a selection box takes whatever it holds). */
  | ({ kind: 'mixed' } & SelectionParts);

export interface SelectionParts {
  nodes: string[];
  shapes: string[];
  zones: string[];
}

export const NO_SELECTION: Selection = { kind: 'none' };

/** The nodes, free shapes and zones of a selection (none for a lane or a connection). */
export function selectionParts(sel: Selection): SelectionParts {
  return {
    nodes: sel.kind === 'mixed' ? sel.nodes : sel.kind === 'node' ? sel.ids : [],
    shapes: sel.kind === 'mixed' ? sel.shapes : sel.kind === 'shape' ? sel.ids : [],
    zones: sel.kind === 'mixed' ? sel.zones : sel.kind === 'zone' ? [sel.id] : [],
  };
}

/** The simplest selection that holds them: `mixed` only when there is more than one kind, or several zones. */
export function selectionOfParts({ nodes = [], shapes = [], zones = [] }: Partial<SelectionParts>): Selection {
  const [zone] = zones;
  if (nodes.length + shapes.length === 0) return zone === undefined ? NO_SELECTION : zones.length === 1 ? { kind: 'zone', id: zone } : { kind: 'mixed', nodes, shapes, zones };
  if (zone === undefined && shapes.length === 0) return { kind: 'node', ids: nodes };
  if (zone === undefined && nodes.length === 0) return { kind: 'shape', ids: shapes };
  return { kind: 'mixed', nodes, shapes, zones };
}

export type ShapeKind = FreeShapeKind;
export type ShapeColor = 'teal' | 'green' | 'amber' | 'red' | 'gray' | 'blue';

export type FlowShape = (typeof FLOW_TILES)[number];
/** The zones of the palette; a file can have more kinds. */
export type PaletteZoneKind = (typeof ZONE_TILES)[number];
export type ClassShape = (typeof CLASS_TILES)[number];
export type StateShape = (typeof STATE_TILES)[number];

/** Architecture box looks a palette item can ask for: an external system or a proposed one. */
export type BoxVariant = 'ext' | 'prop';

export type PaletteItem =
  | { type: 'tech'; key: string; title: string }
  | { type: 'box'; box3d?: boolean; variant?: BoxVariant }
  | { type: 'flow'; shape: FlowShape }
  | { type: 'zone'; zoneKind: PaletteZoneKind }
  | { type: 'entity' }
  | { type: 'class'; shape: ClassShape }
  | { type: 'state'; shape: StateShape }
  | { type: 'part'; key: string }
  | { type: 'shape'; id: string }
  /** A box of a template of the file, or of a package that it carries. */
  | { type: 'template'; name: string; title: string }
  | { type: 'icon'; ref: string; title: string; free?: boolean };

/** Stable key of a palette item: two items with the same key create the same kind of node. */
export function paletteItemKey(item: PaletteItem): string {
  switch (item.type) {
    case 'tech':
    case 'part':
      return `${item.type}:${item.key}`;
    case 'flow':
    case 'class':
    case 'state':
      return `${item.type}:${item.shape}`;
    case 'zone':
      return `zone:${item.zoneKind}`;
    case 'box':
      return ['box', item.box3d ? '3d' : '', item.variant ?? ''].filter(Boolean).join(':');
    case 'entity':
      return item.type;
    case 'shape':
      return `shape:${item.id}`;
    case 'template':
      return `template:${item.name}`;
    case 'icon':
      return `icon:${item.ref}${item.free ? ':free' : ''}`;
  }
}

export type Container = { kind: 'root' } | { kind: 'zone'; id: string } | { kind: 'lane'; id: string };

export type Patch = Record<string, Json | undefined>;

export type AlignMode = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';

export const PALETTE_MIME = 'application/x-oak-item';

export const isObject = (v: unknown): v is JsonObject => typeof v === 'object' && v !== null && !Array.isArray(v);

export type FileKind = (typeof DIAGRAM_TYPES)[number] | 'pages';
