import type { JsonObject, PartDiagramType } from '../model.js';

/** Thumbnail keys drawn by ShapeThumb for part palette entries. */
export type PartThumb =
  | 'seq-participant'
  | 'seq-actor'
  | 'seq-service'
  | 'seq-database'
  | 'seq-queue'
  | 'seq-external'
  | 'seq-message'
  | 'seq-note'
  | 'seq-block'
  | 'seq-divider'
  | 'mind-node'
  | 'gantt-task'
  | 'gantt-milestone'
  | 'gantt-section'
  | 'git-commit'
  | 'git-branch'
  | 'git-merge'
  | 'git-tag'
  | 'chart-series'
  | 'chart-category'
  | 'wire-container'
  | 'wire-nav'
  | 'wire-text'
  | 'wire-input'
  | 'wire-button'
  | 'wire-media'
  | 'wire-data'
  | 'wire-screen'
  | 'sankey-node'
  | 'topic-event'
  | 'topic-group';

export interface PartPaletteEntry {
  key: string;
  label: string;
  thumb: PartThumb;
  /** Palette group title; entries without one go under «Básicos». */
  group?: string;
}

/** Result of an edit that creates or moves elements: the new document and the paths to select. */
export interface PartEdit {
  doc: JsonObject;
  paths: string[];
}

export type PartKey = 'Tab' | 'Enter';

export interface PartDescriptor {
  kind: PartDiagramType;
  /** Inspector role of the element at `path` ('' is the document); undefined when nothing selectable lives there. */
  role: (doc: JsonObject, path: string) => string | undefined;
  /** True for an element that has no place of its own in the document: the others name it, and its path is its id. */
  isNamedOnly?: (doc: JsonObject, path: string) => boolean;
  /** Short name for the inspector header. */
  name: (doc: JsonObject, path: string) => string;
  palette: readonly PartPaletteEntry[];
  /** Inserts a palette entry; `selected` are the selected paths (the insertion context). */
  add: (doc: JsonObject, key: string, selected: readonly string[]) => PartEdit | undefined;
  /** Deletes elements and whatever references them; returns `doc` unchanged when the schema would break. */
  remove: (doc: JsonObject, paths: readonly string[]) => JsonObject;
  duplicate: (doc: JsonObject, paths: readonly string[]) => PartEdit | undefined;
  /** Changes the id-like field `key` of the element at `path` and its references; a string is a Spanish error. */
  rename: (doc: JsonObject, path: string, key: string, next: string) => JsonObject | string;
  /** Options of a reference field (participant ids, task ids, branch names). */
  refs: (doc: JsonObject, path: string, key: string) => string[];
  /** Keyboard creation (mind map: Tab = child, Enter = sibling). */
  key?: (doc: JsonObject, key: PartKey, selected: readonly string[]) => PartEdit | undefined;
}
