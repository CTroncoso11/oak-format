import { modelTexts } from '../i18n/model.js';
import { catalogEntry } from './catalog.js';
import { GRAPH_KEYS, isGraphKind, type GraphKeys } from './graph-keys.js';
import { takeId, type IdSeparator } from './ids.js';
import type { FlowShape, Json, JsonObject, PaletteItem, Selection, StateShape, VisualKind } from './model.js';

/** What a palette drop inserts: `into` picks the owner key (descriptor `nodes` or `zones`), `pin` is the id placed at the drop point. */
export interface Placement {
  obj: JsonObject;
  into: 'node' | 'zone';
  pin: string;
  corner: boolean;
  selection: Selection;
}

export interface GraphDescriptor extends GraphKeys {
  /** Separator of the ids generated for the graph's nodes. */
  idSep: IdSeparator;
  /**
   * What a canvas group under the pointer means when dropping or dragging a node: a nested `zones` object (zone), a
   * `members` group whose list decides the node's lane (lane), a `members` group drawn as a zone around its nodes (group).
   */
  container: 'zone' | 'lane' | 'group' | 'none';
  /** Deleting a container hands its contents to the parent (hoist) or deletes them too (cascade); a group always keeps its nodes. */
  zoneRemoval: 'hoist' | 'cascade';
  /** Root id-list groups that reference nodes (flow lanes, class namespaces). */
  members: { key: string; ids: string } | undefined;
  /** A node with this text field gets its own canvas box `<id><suffix>` (state notes), positioned like a node. */
  attached: { field: string; suffix: string } | undefined;
  place: (item: PaletteItem, taken: Set<string>) => Placement | undefined;
}

function flowNew(shape: FlowShape): { base: string; label: string | undefined } {
  const { names: n, graph: t } = modelTexts();
  const shapes: Record<FlowShape, { base: string; label?: string }> = {
    start: { base: n.start },
    end: { base: n.end },
    action: { base: t.action, label: t.newAction },
    decision: { base: n.decision, label: t.newCondition },
    fork: { base: t.fork },
    note: { base: n.note, label: n.note },
  };
  return { label: undefined, ...shapes[shape] };
}

function stateNew(shape: Exclude<StateShape, 'composite'>): { base: string; fields: JsonObject } {
  const { names: n, graph: t } = modelTexts();
  const states: Record<Exclude<StateShape, 'composite'>, { base: string; fields: JsonObject }> = {
    state: { base: n.state, fields: { label: t.newState } },
    start: { base: n.start, fields: { kind: 'start' } },
    end: { base: n.end, fields: { kind: 'end' } },
    choice: { base: n.decision, fields: { kind: 'choice' } },
    fork: { base: t.fork, fields: { kind: 'fork' } },
  };
  return states[shape];
}

const labelOf = (fields: JsonObject): string | undefined => {
  const text = fields.label ?? fields.title;
  return typeof text === 'string' && text.trim() !== '' ? text : undefined;
};

/** The id comes from the new node's label (or title) when it has one, else from `base`. */
function node(base: string, taken: Set<string>, fields: JsonObject, sep: IdSeparator): Placement {
  const id = takeId(labelOf(fields) ?? base, taken, sep);
  return { obj: { id, ...fields }, into: 'node', pin: id, corner: false, selection: { kind: 'node', ids: [id] } };
}

function placeShape(kind: VisualKind, item: PaletteItem, taken: Set<string>, sep: IdSeparator): Placement | undefined {
  if (item.type !== 'shape') return undefined;
  const entry = catalogEntry(item.id);
  if (!entry || entry.kind !== kind || entry.create === undefined) return undefined;
  const { into, base, fields } = entry.create;
  if (into === 'zone') {
    const id = takeId(labelOf(fields) ?? base, taken, sep);
    return {
      obj: { id, ...structuredClone(fields) },
      into: 'zone',
      pin: id,
      corner: true,
      selection: { kind: 'zone', id },
    };
  }
  return node(base, taken, structuredClone(fields), sep);
}

export function iconPlacement(kind: string | undefined, item: PaletteItem): 'node' | 'shape' {
  const free = item.type === 'icon' && item.free === true;
  return !free && (kind === 'architecture' || kind === 'flow') ? 'node' : 'shape';
}

function placeArchitecture(item: PaletteItem, taken: Set<string>, sep: IdSeparator): Placement | undefined {
  switch (item.type) {
    case 'shape':
      return placeShape('architecture', item, taken, sep);
    case 'tech':
      return node(item.title, taken, { tech: item.key }, sep);
    case 'icon':
      return node(item.title, taken, { title: item.title, icon: item.ref }, sep);
    case 'template':
      return node(item.title, taken, { title: item.title, as: item.name }, sep);
    case 'box':
      return node('nodo', taken, { title: modelTexts().graph.newNode, ...(item.box3d ? { box3d: true } : {}), ...(item.variant ? { variant: item.variant } : {}) }, sep);
    case 'zone': {
      const id = takeId(`zona-${item.zoneKind}`, taken, sep);
      return { obj: { id, title: modelTexts().graph.newZone, kind: item.zoneKind, nodes: [] }, into: 'zone', pin: id, corner: true, selection: { kind: 'zone', id } };
    }
    default:
      return undefined;
  }
}

function placeFlow(item: PaletteItem, taken: Set<string>, sep: IdSeparator): Placement | undefined {
  switch (item.type) {
    case 'shape':
      return placeShape('flow', item, taken, sep);
    case 'tech':
      return node(item.title, taken, { tech: item.key }, sep);
    case 'icon':
      return node(item.title, taken, { label: item.title, icon: item.ref }, sep);
    case 'template':
      return node(item.title, taken, { label: item.title, as: item.name }, sep);
    case 'box':
      return node('nodo', taken, { label: '' }, sep);
    case 'flow': {
      const { base, label } = flowNew(item.shape);
      const fields: Record<string, Json> = label === undefined ? { kind: item.shape } : { kind: item.shape, label };
      return node(base, taken, fields, sep);
    }
    default:
      return undefined;
  }
}

function placeState(kind: VisualKind, item: PaletteItem, taken: Set<string>, sep: IdSeparator): Placement | undefined {
  if (item.type === 'shape') return placeShape(kind, item, taken, sep);
  if (item.type === 'template') return node(item.title, taken, { label: item.title, as: item.name }, sep);
  if (item.type !== 'state') return undefined;
  if (item.shape !== 'composite') {
    const { base, fields } = stateNew(item.shape);
    return node(base, taken, fields, sep);
  }
  const compositeLabel = modelTexts().names.compositeState;
  const childLabel = modelTexts().graph.childState;
  const id = takeId(compositeLabel, taken, sep);
  const child = takeId(childLabel, taken, sep);
  return {
    obj: { id, label: compositeLabel, states: [{ id: child, label: childLabel }] },
    into: 'node',
    pin: child,
    corner: false,
    selection: { kind: 'zone', id },
  };
}

export const GRAPHS: Record<VisualKind, GraphDescriptor> = {
  architecture: {
    idSep: '-',
    ...GRAPH_KEYS.architecture,
    container: 'zone',
    zoneRemoval: 'hoist',
    members: undefined,
    attached: undefined,
    place: (item, taken) => placeArchitecture(item, taken, GRAPHS.architecture.idSep),
  },
  flow: {
    idSep: '-',
    ...GRAPH_KEYS.flow,
    container: 'lane',
    zoneRemoval: 'hoist',
    members: { key: 'lanes', ids: 'nodes' },
    attached: undefined,
    place: (item, taken) => placeFlow(item, taken, GRAPHS.flow.idSep),
  },
  er: {
    idSep: '_',
    ...GRAPH_KEYS.er,
    container: 'none',
    zoneRemoval: 'hoist',
    members: undefined,
    attached: undefined,
    place: (item, taken) =>
      item.type === 'shape'
        ? placeShape('er', item, taken, GRAPHS.er.idSep)
        : item.type === 'entity'
          ? node(modelTexts().names.entity, taken, { columns: [{ name: 'id', type: 'uuid', key: 'pk' }] }, GRAPHS.er.idSep)
          : undefined,
  },
  class: {
    idSep: '-',
    ...GRAPH_KEYS.class,
    container: 'group',
    zoneRemoval: 'hoist',
    members: { key: 'namespaces', ids: 'classes' },
    attached: undefined,
    place: (item, taken) => {
      if (item.type === 'shape') return placeShape('class', item, taken, GRAPHS.class.idSep);
      if (item.type === 'template') return node(item.title, taken, { label: item.title, as: item.name }, GRAPHS.class.idSep);
      if (item.type !== 'class') return undefined;
      return item.shape === 'interface' ? node(modelTexts().names.interface, taken, { stereotype: 'interface' }, GRAPHS.class.idSep) : node(modelTexts().names.klass, taken, {}, GRAPHS.class.idSep);
    },
  },
  state: {
    idSep: '-',
    ...GRAPH_KEYS.state,
    container: 'zone',
    zoneRemoval: 'cascade',
    members: undefined,
    attached: { field: 'note', suffix: '__note' },
    place: (item, taken) => placeState('state', item, taken, GRAPHS.state.idSep),
  },
};

export { isGraphKind };
