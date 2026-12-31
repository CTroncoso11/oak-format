import type { VisualKind } from './model.js';

/** Where a graph keeps its elements. Apart from `GRAPHS`, which also loads the palette and its drawings. */
export interface GraphKeys {
  /** Key of the node arrays, at the root and inside every container. */
  nodes: string;
  /** Key of the root edge array (edges, relations, transitions). */
  edges: string;
  /** Key of nested containers: architecture zones, or composite states (same key as `nodes`). */
  zones: string | undefined;
  /** Root id-list groups that reference nodes (flow lanes, class namespaces). */
  members?: { key: string; ids: string };
}

export const GRAPH_KEYS: Record<VisualKind, GraphKeys> = {
  architecture: { nodes: 'nodes', edges: 'edges', zones: 'zones' },
  flow: { nodes: 'nodes', edges: 'edges', zones: undefined, members: { key: 'lanes', ids: 'nodes' } },
  er: { nodes: 'entities', edges: 'relations', zones: undefined },
  class: { nodes: 'classes', edges: 'relations', zones: undefined, members: { key: 'namespaces', ids: 'classes' } },
  state: { nodes: 'states', edges: 'transitions', zones: 'states' },
};

export const isGraphKind = (kind: string | undefined): kind is VisualKind => kind !== undefined && Object.hasOwn(GRAPH_KEYS, kind);
