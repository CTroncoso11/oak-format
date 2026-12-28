import { GRAPH_KEYS, isGraphKind } from '../graph-keys.js';
import { isObject, type Json, type JsonObject } from '../model.js';
import { isPagesDoc } from '../pages.js';
import { edgeRole, type LookRole } from './table.js';

export interface LookElement {
  role: LookRole;
  element: JsonObject;
  path: (string | number)[];
}

const itemsAt = (owner: JsonObject, key: string, path: LookElement['path']): Omit<LookElement, 'role'>[] => {
  const list: Json | undefined = owner[key];
  return Array.isArray(list) ? list.flatMap((element, i) => (isObject(element) ? [{ element, path: [...path, key, i] }] : [])) : [];
};

/** Every element of a diagram that can have a look: boxes at any depth, connections and free shapes. */
export function lookElements(diagram: JsonObject): LookElement[] {
  const out: LookElement[] = [];
  const kind = typeof diagram.type === 'string' ? diagram.type : undefined;
  if (isGraphKind(kind)) {
    const { nodes, zones, edges } = GRAPH_KEYS[kind];
    const visit = (owner: JsonObject, path: LookElement['path']): void => {
      for (const item of itemsAt(owner, nodes, path)) {
        out.push({ role: 'node', ...item });
        if (zones === nodes) visit(item.element, item.path);
      }
      if (zones !== undefined && zones !== nodes) for (const zone of itemsAt(owner, zones, path)) visit(zone.element, zone.path);
    };
    visit(diagram, []);
    for (const item of itemsAt(diagram, edges, [])) out.push({ role: edgeRole(kind), ...item });
  }
  for (const item of itemsAt(diagram, 'shapes', [])) out.push({ role: item.element.kind === 'arrow' ? 'arrow' : 'shape', ...item });
  return out;
}

/** The pieces that can say a template with `as`: the boxes, and the participants of a sequence. */
export const boxesIn = (diagram: JsonObject): Omit<LookElement, 'role'>[] => [...lookElements(diagram).filter(({ role }) => role === 'node'), ...itemsAt(diagram, 'participants', [])];

/** The diagrams written inside a pages file, with their path in it; nothing for a file of one diagram. */
export const inlinePages = (file: JsonObject): { diagram: JsonObject; path: LookElement['path'] }[] =>
  isPagesDoc(file) ? itemsAt(file, 'pages', []).flatMap(({ element: { diagram }, path }) => (isObject(diagram) ? [{ diagram, path: [...path, 'diagram'] }] : [])) : [];
