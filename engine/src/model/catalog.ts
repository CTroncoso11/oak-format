import {
  ADVANCED_GEOMETRIES,
  ARCH_KINDS,
  BPMN_GEOMETRIES,
  C4_GEOMETRIES,
  CLASS_KINDS,
  CORE_GEOMETRIES,
  ER_GEOMETRIES,
  ER_KINDS,
  FLOWCHART_GEOMETRIES,
  FLOW_KINDS,
  GENERAL_GEOMETRIES,
  SPEC_ZONE_KINDS,
  STATE_KINDS,
  UML_BEHAVIOR_GEOMETRIES,
  UML_STRUCTURE_GEOMETRIES,
  type ArchKind,
  type ClassKind,
  type EdgeMarker,
  type ErKind,
  type FlowKind,
  type ShapeGeometry,
  type SpecZoneKind,
  type StateKind,
} from './kinds.js';
import { isObject, paletteItemKey, type FileKind, type JsonObject, type PaletteItem, type VisualKind } from './model.js';
import { parseIconName } from './icons/names.js';
import { MODEL_LANGS, modelTexts } from '../i18n/model.js';
import { matchesSearch, stripMarks } from './search.js';
import { ADVANCED_ENTRIES, advancedEntries } from './catalog/advanced.js';
import { BPMN_EDGE_PRESETS, BPMN_ENTRIES } from './catalog/bpmn.js';
import { C4_ENTRIES } from './catalog/c4.js';
import { CONNECTOR_EDGE_PRESETS, CONNECTOR_ENTRIES } from './catalog/connectors.js';
import { CORE_ENTRIES } from './catalog/core.js';
import { ER_ENTRIES } from './catalog/er.js';
import { FLOWCHART_ENTRIES } from './catalog/flowchart.js';
import { GENERAL_EDGE_PRESETS, GENERAL_ENTRIES } from './catalog/general.js';
import { FAMILY_LABEL, FAMILY_ORDER, type CatalogEntry, type CatalogScope, type CatalogSection, type EdgePreset, type PaletteKind, type ShapeFamily } from './catalog/types.js';
import { UML_EDGE_PRESETS, UML_STRUCTURE_ENTRIES } from './catalog/uml-structure.js';
import { UML_BEHAVIOR_ENTRIES } from './catalog/uml-behavior.js';
import { isPackageRef } from './look/table.js';
import { objects } from './read-json.js';
import { LOOK_NAME } from '../specs/color.js';

export * from './catalog/types.js';
export * from './catalog/edge-look.js';
export * from './catalog/element-look.js';
export { CLASS_RELATION_LOOK } from './catalog/uml-structure.js';

export const CATALOG: readonly CatalogEntry[] = [
  ...CORE_ENTRIES,
  ...GENERAL_ENTRIES,
  ...FLOWCHART_ENTRIES,
  ...UML_STRUCTURE_ENTRIES,
  ...UML_BEHAVIOR_ENTRIES,
  ...C4_ENTRIES,
  ...ER_ENTRIES,
  ...BPMN_ENTRIES,
  ...ADVANCED_ENTRIES,
  ...CONNECTOR_ENTRIES,
];

const CATALOG_BY_ID: ReadonlyMap<string, CatalogEntry> = new Map(CATALOG.map((e) => [e.id, e]));

export const EDGE_PRESETS: readonly EdgePreset[] = [
  ...GENERAL_EDGE_PRESETS,
  ...UML_EDGE_PRESETS,
  ...BPMN_EDGE_PRESETS,
  ...CONNECTOR_EDGE_PRESETS,
];

const EDGE_PRESET_BY_ID: ReadonlyMap<string, EdgePreset> = new Map(EDGE_PRESETS.map((p) => [p.id, p]));

export function edgePreset(id: string): EdgePreset | undefined {
  return EDGE_PRESET_BY_ID.get(id);
}

export function catalogEntry(id: string): CatalogEntry | undefined {
  return CATALOG_BY_ID.get(id);
}

export function catalogFor(kind: VisualKind): readonly CatalogEntry[] {
  return CATALOG.filter((e) => e.kind === kind);
}

const FREE_ENTRIES: readonly CatalogEntry[] = CATALOG.filter((e) => e.kind === 'free');
const OFFERED = new Map<PaletteKind, readonly CatalogEntry[]>();

export function catalogOffered(kind: PaletteKind): readonly CatalogEntry[] {
  const cached = OFFERED.get(kind);
  if (cached) return cached;
  const out = [...CATALOG.filter((e) => e.kind === kind), ...FREE_ENTRIES];
  OFFERED.set(kind, out);
  return out;
}

export function familiesOf(entry: CatalogEntry): readonly ShapeFamily[] {
  return entry.alsoIn ? [entry.family, ...entry.alsoIn] : [entry.family];
}

const CATALOG_INDEX: ReadonlyMap<string, number> = new Map(CATALOG.map((e, i) => [e.id, i]));

const hiddenInSection = (kind: PaletteKind, entry: CatalogEntry, family: ShapeFamily): boolean =>
  kind === 'flow' && family === 'basic' && (entry.id === 'flow-start' || entry.id === 'flow-end');

const PRESET_KINDS: Readonly<Record<string, readonly PaletteKind[]>> = {
  general: ['flow', 'architecture', 'state'],
  'uml-structure': ['class', 'flow', 'architecture', 'state'],
  bpmn: ['flow'],
};

const presetApplies = (preset: EdgePreset, kind: PaletteKind): boolean => PRESET_KINDS[preset.family]?.includes(kind) ?? false;

const presetsCache = new Map<PaletteKind, readonly EdgePreset[]>();

export function edgePresetsFor(kind: PaletteKind): readonly EdgePreset[] {
  const cached = presetsCache.get(kind);
  if (cached) return cached;
  const list = EDGE_PRESETS.filter((p) => presetApplies(p, kind));
  presetsCache.set(kind, list);
  return list;
}

export const FAMILY_DEFAULTS: Readonly<Record<Exclude<FileKind, 'pages'>, readonly ShapeFamily[]>> = {
  architecture: ['basic', 'general', 'arrows', 'advanced', 'c4'],
  flow: ['basic', 'general', 'arrows', 'advanced', 'flowchart', 'uml-activity'],
  er: ['basic', 'general', 'arrows', 'advanced', 'er'],
  class: ['basic', 'general', 'arrows', 'uml-structure', 'uml-sequence'],
  state: ['basic', 'general', 'arrows', 'uml-state'],
  sequence: ['general', 'arrows', 'uml-sequence'],
  mindmap: ['general', 'arrows'],
  gantt: ['general', 'arrows'],
  gitgraph: ['general', 'arrows'],
  chart: ['general', 'arrows'],
  wireframe: ['general', 'arrows'],
  sankey: ['general', 'arrows'],
  topic: ['general', 'arrows'],
};

export const PRIMARY_FAMILY: Readonly<Partial<Record<PaletteKind, ShapeFamily>>> = {
  architecture: 'c4',
  flow: 'flowchart',
  er: 'er',
  class: 'uml-structure',
  state: 'uml-state',
  sequence: 'uml-sequence',
};

const sectionCache = new Map<string, readonly CatalogSection[]>();

export function catalogSections(kind: PaletteKind, enabled?: ReadonlySet<ShapeFamily>): readonly CatalogSection[] {
  const allowed = enabled ?? new Set(FAMILY_ORDER);
  const key = `${kind}|${FAMILY_ORDER.filter((f) => allowed.has(f)).join(',')}`;
  const cached = sectionCache.get(key);
  if (cached) return cached;
  const offered = catalogOffered(kind);
  const sections: CatalogSection[] = [];
  for (const family of FAMILY_ORDER) {
    if (!allowed.has(family)) continue;
    const entries = offered
      .filter((entry) => familiesOf(entry).includes(family) && !hiddenInSection(kind, entry, family))
      .sort((a, b) => {
        if (a.priority !== b.priority) return a.priority === 'M' ? -1 : 1;
        return (CATALOG_INDEX.get(a.id) ?? 0) - (CATALOG_INDEX.get(b.id) ?? 0);
      });
    if (entries.length === 0) continue;
    sections.push({
      family,
      label: FAMILY_LABEL[family],
      entries,
      edges: EDGE_PRESETS.filter((p) => p.family === family && presetApplies(p, kind)),
      count: entries.length,
    });
  }
  sectionCache.set(key, sections);
  return sections;
}

const SEARCH_TEXT = new Map<string, string>();

const LANG_NAMES: readonly Readonly<Record<string, string>>[] = MODEL_LANGS.map((texts) => texts.names);
const NAME_KEYS = Object.keys(MODEL_LANGS[0].names);

/** The label in every language, so a shape is found by its Spanish and its English words. */
const labelsOf = (label: string): string[] =>
  NAME_KEYS.filter((key) => LANG_NAMES.some((names) => names[key] === label)).flatMap((key) => LANG_NAMES.map((names) => names[key] ?? ''));

function searchText(entry: CatalogEntry): string {
  const cached = SEARCH_TEXT.get(entry.id);
  if (cached !== undefined) return cached;
  const text = stripMarks(`${entry.label} ${labelsOf(entry.label).join(' ')} ${entry.keywords.join(' ')}`.toLowerCase());
  SEARCH_TEXT.set(entry.id, text);
  return text;
}

export function searchCatalog(kind: PaletteKind, query: string): readonly CatalogEntry[] {
  return catalogOffered(kind).filter((entry) => matchesSearch(searchText(entry), query));
}

const matchesNode = (node: JsonObject, match: JsonObject): boolean =>
  Object.entries(match).every(([key, value]) => JSON.stringify(node[key]) === JSON.stringify(value));

export function catalogEntryOf(kind: VisualKind, node: JsonObject): CatalogEntry | undefined {
  let best: CatalogEntry | undefined;
  let bestScore = -1;
  for (const entry of CATALOG) {
    if (entry.kind !== kind || !matchesNode(node, entry.match)) continue;
    const score = Object.keys(entry.match).length;
    if (score > bestScore) {
      best = entry;
      bestScore = score;
    }
  }
  return best;
}

/** Some shapes are recognised by the text they are born with, which a drawing may hold in either language. */
const TEXT_VARIANTS: readonly CatalogEntry[] = MODEL_LANGS.flatMap(advancedEntries);

export function catalogEntryOfShape(shape: JsonObject): CatalogEntry | undefined {
  let best: CatalogEntry | undefined;
  let bestScore = -1;
  for (const entry of [...FREE_ENTRIES, ...TEXT_VARIANTS]) {
    if (!matchesNode(shape, entry.match)) continue;
    const score = Object.keys(entry.match).length;
    if (score > bestScore) {
      best = entry;
      bestScore = score;
    }
  }
  return best && CATALOG_BY_ID.get(best.id);
}

export function entryForItem(kind: CatalogScope, item: PaletteItem): CatalogEntry | undefined {
  const key = paletteItemKey(item);
  return CATALOG.find((e) => e.kind === kind && paletteItemKey(e.item) === key);
}

const ALL_GEOMETRIES: ReadonlySet<string> = new Set<string>([
  ...CORE_GEOMETRIES,
  ...GENERAL_GEOMETRIES,
  ...FLOWCHART_GEOMETRIES,
  ...UML_STRUCTURE_GEOMETRIES,
  ...UML_BEHAVIOR_GEOMETRIES,
  ...C4_GEOMETRIES,
  ...ER_GEOMETRIES,
  ...BPMN_GEOMETRIES,
  ...ADVANCED_GEOMETRIES,
]);

const freeGeometry = (kind: string): ShapeGeometry => {
  switch (kind) {
    case 'arrow':
      return 'line';
    case 'stick-figure':
      return 'actor';
    case 'person':
      return 'person-silhouette';
    case 'destroy':
      return 'x-mark';
    case 'rect':
      return 'rounded';
    case 'line':
      return 'line';
    default:
      return ALL_GEOMETRIES.has(kind) ? (kind as ShapeGeometry) : 'rect';
  }
};

export function fallbackEntry(kind: CatalogScope, nodeKind: string): CatalogEntry {
  const id = `__fallback_${kind}_${nodeKind}`;
  return {
    id,
    label: nodeKind,
    kind,
    family: 'basic',
    priority: 'S',
    item: { type: 'shape', id },
    geometry: kind === 'free' ? freeGeometry(nodeKind) : 'rect',
    size: { w: 120, h: 60 },
    aspect: 'free',
    keywords: [nodeKind.toLowerCase()],
    match: nodeKind === '' ? {} : { kind: nodeKind },
  };
}

const VISUAL_KINDS: ReadonlySet<string> = new Set<VisualKind>(['architecture', 'flow', 'er', 'class', 'state']);

const isVisualKind = (v: unknown): v is VisualKind => typeof v === 'string' && VISUAL_KINDS.has(v);

function findInTree(owner: JsonObject, nodesKey: string, zonesKey: string | undefined, id: string): JsonObject | undefined {
  const direct = objects(owner[nodesKey]).find((n) => n.id === id);
  if (direct) return direct;
  if (zonesKey === undefined) return undefined;
  for (const zone of objects(owner[zonesKey])) {
    if (zone.id === id) continue;
    const hit = findInTree(zone, nodesKey, zonesKey, id);
    if (hit) return hit;
  }
  return undefined;
}

function nodeInDoc(doc: JsonObject, kind: VisualKind, id: string): JsonObject | undefined {
  switch (kind) {
    case 'architecture':
      return findInTree(doc, 'nodes', 'zones', id);
    case 'flow':
      return objects(doc.nodes).find((n) => n.id === id);
    case 'er':
      return objects(doc.entities).find((n) => n.id === id);
    case 'class':
      return objects(doc.classes).find((n) => n.id === id);
    case 'state':
      return findInTree(doc, 'states', 'states', id);
  }
}

const shapeInDoc = (doc: JsonObject, id: string): JsonObject | undefined => objects(doc.shapes).find((s) => s.id === id);

export function isFixedAspect(doc: JsonObject, id: string): boolean {
  const kind = doc.type;
  if (isVisualKind(kind)) {
    const node = nodeInDoc(doc, kind, id);
    if (node !== undefined) return catalogEntryOf(kind, node)?.aspect === 'fixed';
  }
  const shape = shapeInDoc(doc, id);
  if (shape === undefined) return false;
  if (shape.fixed !== undefined) return shape.fixed === true;
  return shape.kind === 'icon' || catalogEntryOfShape(shape)?.aspect === 'fixed';
}

export function createsContainer(item: PaletteItem): boolean {
  if (item.type === 'zone') return true;
  if (item.type !== 'shape') return false;
  return catalogEntry(item.id)?.create?.into === 'zone';
}

const FLOW_SHAPES: ReadonlySet<string> = new Set(['action', 'decision', 'start', 'end', 'fork', 'note']);
const ZONE_KINDS: ReadonlySet<string> = new Set(['gcp', 'country', 'store', 'plain']);
const CLASS_SHAPES: ReadonlySet<string> = new Set(['class', 'interface']);
const STATE_SHAPES: ReadonlySet<string> = new Set(['state', 'start', 'end', 'choice', 'fork', 'composite']);

const oneOf = (v: unknown, set: ReadonlySet<string>): boolean => typeof v === 'string' && set.has(v);

export function isPaletteItem(v: unknown): v is PaletteItem {
  if (!isObject(v)) return false;
  switch (v.type) {
    case 'tech':
      return typeof v.key === 'string' && typeof v.title === 'string';
    case 'box':
      return (v.box3d === undefined || typeof v.box3d === 'boolean') && (v.variant === undefined || v.variant === 'ext' || v.variant === 'prop');
    case 'entity':
      return true;
    case 'flow':
      return oneOf(v.shape, FLOW_SHAPES);
    case 'zone':
      return oneOf(v.zoneKind, ZONE_KINDS);
    case 'class':
      return oneOf(v.shape, CLASS_SHAPES);
    case 'state':
      return oneOf(v.shape, STATE_SHAPES);
    case 'part':
      return typeof v.key === 'string';
    case 'shape':
      return typeof v.id === 'string' && catalogEntry(v.id) !== undefined;
    case 'template':
      return typeof v.name === 'string' && (LOOK_NAME.test(v.name) || isPackageRef(v.name)) && typeof v.title === 'string';
    case 'icon':
      return (
        typeof v.ref === 'string' &&
        typeof v.title === 'string' &&
        (v.free === undefined || typeof v.free === 'boolean') &&
        parseIconName(v.ref) !== undefined
      );
    default:
      return false;
  }
}

function kindLabels<K extends string>(scope: VisualKind, kinds: readonly K[], defaultKind?: K): Record<K, string> {
  const entries = CATALOG.filter((e) => e.kind === scope);
  const exact = (k: K): CatalogEntry | undefined =>
    entries.find((e) => Object.keys(e.match).length === 1 && e.match.kind === k);
  const base = entries.find((e) => Object.keys(e.match).length === 0);
  const out = {} as Record<K, string>;
  for (const k of kinds) {
    const hit = exact(k) ?? (k === defaultKind ? base : undefined);
    out[k] = hit?.label ?? k;
  }
  return out;
}

export const FLOW_KIND_LABEL: Record<FlowKind, string> = kindLabels('flow', FLOW_KINDS);
export const ARCH_KIND_LABEL: Record<ArchKind, string> = kindLabels('architecture', ARCH_KINDS, 'box');
export const CLASS_KIND_LABEL: Record<ClassKind, string> = kindLabels('class', CLASS_KINDS, 'class');
export const ZONE_KIND_LABEL: Record<SpecZoneKind, string> = kindLabels('architecture', SPEC_ZONE_KINDS);
export const STATE_KIND_LABEL: Record<StateKind, string> = kindLabels('state', STATE_KINDS, 'state');
export const ER_KIND_LABEL: Record<ErKind, string> = kindLabels('er', ER_KINDS, 'entity');

const { markers, names } = modelTexts();

export const EDGE_MARKER_LABEL: Record<EdgeMarker, string> = {
  none: markers.none,
  arrow: names.arrow,
  open: names.openArrow,
  triangle: names.triangle,
  'triangle-filled': markers.triangleFilled,
  diamond: names.diamond,
  'diamond-filled': markers.diamondFilled,
  circle: names.circle,
  'circle-filled': markers.circleFilled,
  cross: names.cross,
  slash: markers.slash,
  'cf-one': markers.one,
  'cf-zero-one': markers.zeroOne,
  'cf-many': markers.many,
  'cf-zero-many': markers.zeroMany,
};
