import { modelTexts } from '../../i18n/model.js';
import { ID_PATTERN, takeId } from '../ids.js';
import type { JsonObject } from '../model.js';
import { idProblem, objects, str, takenBeside } from './common.js';
import type { PartDescriptor, PartEdit } from './types.js';

const NODE_PATH = /^nodes\.(\d+)$/;

export const SANKEY_LIMITS = { nodes: 60, links: 200 } as const;

/** The first loop of the links, with its start repeated at the end, and the link that closes it. */
export function findLoop(links: readonly { from: string; to: string }[]): { loop: string[]; link: number } | undefined {
  const out = new Map<string, { to: string; link: number }[]>();
  links.forEach(({ from, to }, link) => out.set(from, [...(out.get(from) ?? []), { to, link }]));
  const done = new Set<string>();
  const trail: string[] = [];
  const open = new Set<string>();
  const visit = (id: string): { loop: string[]; link: number } | undefined => {
    open.add(id);
    trail.push(id);
    for (const { to, link } of out.get(id) ?? []) {
      if (open.has(to)) return { loop: [...trail.slice(trail.indexOf(to)), to], link };
      const found = done.has(to) ? undefined : visit(to);
      if (found) return found;
    }
    open.delete(id);
    trail.pop();
    done.add(id);
    return undefined;
  };
  for (const id of out.keys()) {
    const found = done.has(id) ? undefined : visit(id);
    if (found) return found;
  }
  return undefined;
}

export interface SankeyNodeSeen {
  id: string;
  title: string;
  color?: string;
  /** False for one that only a link names. */
  written: boolean;
}

/** Every node of the flow: the written ones, then those that only a link names. */
export function sankeyNodes(doc: JsonObject): SankeyNodeSeen[] {
  const written = objects(doc.nodes).map((node) => ({ id: str(node.id), title: str(node.title) || str(node.id), ...(typeof node.color === 'string' ? { color: node.color } : {}), written: true }));
  const seen = new Set(written.map((node) => node.id));
  const named = objects(doc.links).flatMap((link) => [str(link.from), str(link.to)]).filter((id) => id !== '' && !seen.has(id));
  return [...written, ...[...new Set(named)].map((id) => ({ id, title: id, written: false }))];
}

/** The node at a place of the drawing: `nodes.0`, or its id when only a link names it. */
export function sankeyNodeAt(doc: JsonObject, path: string): SankeyNodeSeen | undefined {
  const at = NODE_PATH.exec(path);
  const nodes = sankeyNodes(doc);
  return at ? nodes.filter((node) => node.written)[Number(at[1])] : nodes.find((node) => !node.written && node.id === path);
}

export function freshNodeId(doc: JsonObject, title: string): string {
  const taken = takenBeside(doc, sankeyNodes(doc).map((node) => node.id));
  return ID_PATTERN.test(title) && !taken.has(title) ? title : takeId(title, taken);
}

/** A name for a new node that no other one has: `Nodo 3`. */
export function freshNodeTitle(doc: JsonObject): string {
  const base = modelTexts().sankey.node;
  const taken = new Set(sankeyNodes(doc).flatMap(({ id, title }) => [id, title]));
  let n = sankeyNodes(doc).length + 1;
  while (taken.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

const newNode = (doc: JsonObject): JsonObject => {
  const title = freshNodeTitle(doc);
  return { id: freshNodeId(doc, title), title };
};

/** Takes nodes out with the links that touch them. */
export function withoutNodes(doc: JsonObject, ids: ReadonlySet<string>): JsonObject {
  const isKept = (key: string) => (item: JsonObject): boolean => !ids.has(str(item[key]));
  return { ...doc, nodes: objects(doc.nodes).filter(isKept('id')), links: objects(doc.links).filter(isKept('from')).filter(isKept('to')) };
}

const FIRST_VALUE = 10;

/** A new node with a link that comes from `from`; in an empty flow, the two ends of its first link. */
function addNode(doc: JsonObject, from: string | undefined): PartEdit {
  const nodes = objects(doc.nodes);
  const start = from === undefined ? newNode(doc) : undefined;
  const first = start ? { ...doc, nodes: [...nodes, start] } : doc;
  const end = newNode(first);
  const link = { from: from ?? str(start?.id), to: str(end.id), value: FIRST_VALUE };
  const next = { ...first, nodes: [...objects(first.nodes), end], links: [...objects(doc.links), link] };
  return { doc: next, paths: [`nodes.${next.nodes.length - 1}`] };
}

/** With `data` the table says which nodes there are. */
const isRead = (doc: JsonObject): boolean => doc.data !== undefined;

export const sankey: PartDescriptor = {
  kind: 'sankey',
  role: (doc, path) => (path === '' ? 'root' : sankeyNodeAt(doc, path) ? 'node' : undefined),
  isNamedOnly: (doc, path) => sankeyNodeAt(doc, path)?.written === false,
  name: (doc, path) => (path === '' ? str(doc.title) : (sankeyNodeAt(doc, path)?.title ?? '')),
  get palette() {
    return [{ key: 'node', label: modelTexts().sankey.node, thumb: 'sankey-node' as const }];
  },
  add: (doc, key, selected) => {
    if (key !== 'node' || isRead(doc) || sankeyNodes(doc).length >= SANKEY_LIMITS.nodes) return undefined;
    const near = selected.flatMap((path) => sankeyNodeAt(doc, path)?.id ?? []).at(0);
    return addNode(doc, near ?? (str(objects(doc.links).at(-1)?.to) || sankeyNodes(doc)[0]?.id));
  },
  remove: (doc, paths) => {
    const ids = paths.flatMap((path) => sankeyNodeAt(doc, path)?.id ?? []);
    return isRead(doc) || ids.length === 0 ? doc : withoutNodes(doc, new Set(ids));
  },
  // A node says nothing without its links, and the same links twice would change the flow.
  duplicate: () => undefined,
  rename: (doc, path, key, next) => {
    const node = sankeyNodeAt(doc, path);
    if (!node || key !== 'id' || isRead(doc)) return doc;
    const problem = idProblem(next, node.id, sankeyNodes(doc).map(({ id }) => id));
    if (problem !== undefined) return problem;
    const renamed = (item: JsonObject, field: string): JsonObject => (item[field] === node.id ? { ...item, [field]: next } : item);
    return { ...doc, ...(doc.nodes === undefined ? {} : { nodes: objects(doc.nodes).map((item) => renamed(item, 'id')) }), links: objects(doc.links).map((link) => renamed(renamed(link, 'from'), 'to')) };
  },
  refs: () => [],
};
