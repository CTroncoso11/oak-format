import { isObject, type Json, type JsonObject } from '../model.js';
import { lookElements, type LookElement } from './elements.js';
import { isNewLookKey, lookKeys, type DressRole } from './table.js';

/* The parts of a diagram that take a look since `format 5`: those of the types that are not graphs, and what goes around the boxes of a graph. */

export interface DressPiece {
  role: DressRole;
  element: JsonObject;
  path: LookElement['path'];
  /** How the drawing calls it (`render/pieces.ts`). */
  at: string;
}

export const pathName = (path: readonly (string | number)[]): string => path.join('.');
/** By its place in the file, by its id, or by its place among the connections. */
export const atPath = (path: readonly (string | number)[]): string => `path ${pathName(path)}`;
export const atId = (id: string): string => `id ${id}`;
export const atShape = (id: string): string => `shape ${id}`;
export const atEdge = (index: number): string => `edge ${index}`;

interface Item {
  element: JsonObject;
  path: LookElement['path'];
}

const itemsOf = (list: Json | undefined, path: LookElement['path']): Item[] => (Array.isArray(list) ? list.flatMap((element, i) => (isObject(element) ? [{ element, path: [...path, i] }] : [])) : []);

/** The items of a list, and those that each one has under it. */
const deep = (list: Json | undefined, path: LookElement['path'], under: string): Item[] => itemsOf(list, path).flatMap((item) => [item, ...deep(item.element[under], [...item.path, under], under)]);

const placed =
  (role: DressRole) =>
  ({ element, path }: Item): DressPiece => ({ role, element, path, at: atPath(path) });

const named =
  (role: DressRole) =>
  ({ element, path }: Item): DressPiece[] => (typeof element.id === 'string' ? [{ role, element, path, at: atId(element.id) }] : []);

/** What a step of a sequence is: a message, a block with its branches, or a text over the lines. */
function stepsIn(list: Json | undefined, path: LookElement['path']): DressPiece[] {
  return itemsOf(list, path).flatMap((item) => {
    const { element } = item;
    if (element.block === undefined) return [placed(element.note === undefined && element.divider === undefined ? 'link' : 'piece')(item)];
    const branches = itemsOf(element.else, [...item.path, 'else']);
    return [placed('zone')(item), ...stepsIn(element.steps, [...item.path, 'steps']), ...branches.flatMap((branch) => [placed('zone')(branch), ...stepsIn(branch.element.steps, [...branch.path, 'steps'])])];
  });
}

const OF_KIND: Readonly<Record<string, (diagram: JsonObject) => DressPiece[]>> = {
  flow: ({ lanes }) => itemsOf(lanes, ['lanes']).flatMap(named('zone')),
  architecture: ({ zones }) => deep(zones, ['zones'], 'zones').flatMap(named('zone')),
  class: ({ namespaces }) => itemsOf(namespaces, ['namespaces']).flatMap(named('zone')),
  // A state with others inside is a box and a zone at once: what a zone says is drawn over what a box says.
  state: ({ states }) => deep(states, ['states'], 'states').filter(({ element }) => Array.isArray(element.states) && element.states.length > 0).flatMap(named('zone')),
  sequence: ({ participants, steps }) => [...itemsOf(participants, ['participants']).map(placed('piece')), ...stepsIn(steps, ['steps'])],
  mindmap: ({ root }) => (isObject(root) ? [{ element: root, path: ['root'] }, ...deep(root.children, ['root', 'children'], 'children')].map(placed('piece')) : []),
  gantt: ({ sections, markers }) => [
    ...itemsOf(sections, ['sections']).flatMap((section) => [placed('zone')(section), ...itemsOf(section.element.tasks, [...section.path, 'tasks']).map(placed('piece'))]),
    ...itemsOf(markers, ['markers']).map(placed('piece')),
  ],
  gitgraph: ({ actions }) => itemsOf(actions, ['actions']).map(placed('piece')),
  chart: ({ series, points }) => [...itemsOf(series, ['series']), ...itemsOf(points, ['points'])].map(placed('piece')),
  wireframe: ({ screens }) => itemsOf(screens, ['screens']).flatMap((screen) => [placed('zone')(screen), ...deep(screen.element.elements, [...screen.path, 'elements'], 'children').map(placed('piece'))]),
  sankey: ({ nodes, links }) => [...itemsOf(nodes, ['nodes']).map(placed('piece')), ...itemsOf(links, ['links']).map((item, i): DressPiece => ({ role: 'link', ...item, at: atEdge(i) }))],
  topic: ({ events, groups }) => [...itemsOf(events, ['events']), ...itemsOf(groups, ['groups'])].map(placed('piece')),
};

/** The pieces whose whole look came with `format 5`. */
export const dressPieces = (diagram: JsonObject): DressPiece[] => (typeof diagram.type === 'string' && Object.hasOwn(OF_KIND, diagram.type) ? (OF_KIND[diagram.type]?.(diagram) ?? []) : []);

/** The role of each piece by its path (`steps.2`), for who asks about many. */
export function pieceRoles(diagram: JsonObject): ReadonlyMap<string, DressRole> {
  const roles = new Map<string, DressRole>();
  for (const { role, path } of dressPieces(diagram)) if (!roles.has(pathName(path))) roles.set(pathName(path), role);
  return roles;
}

/** How the drawing calls an element that could have a look before: only its new properties are drawn apart. */
export function placeOfElement({ role, element, path }: LookElement): string | undefined {
  if (role === 'edge' || role === 'relation') return atEdge(Number(path.at(-1)));
  if (typeof element.id !== 'string') return undefined;
  return role === 'node' ? atId(element.id) : atShape(element.id);
}

/** `rotate` was a field of a box before it was one of a style. */
const isNewIn = (role: DressRole, key: string): boolean => isNewLookKey(key) && !(key === 'rotate' && (role === 'node' || role === 'shape'));
/** The properties that a box, a connection or a free shape has since `format 5`. */
export const newKeysOf = (role: DressRole): string[] => lookKeys(role).filter((key) => isNewIn(role, key));

/** The first thing of a diagram that a piece says of its look, with its path: it needs `format 5`. */
export function firstDressed(diagram: JsonObject): LookElement['path'] | undefined {
  for (const { role, element, path } of dressPieces(diagram)) {
    // A state with others inside could have a look before.
    const keys = diagram.type === 'state' ? newKeysOf(role) : ['class', ...lookKeys(role)];
    const key = keys.find((name) => element[name] !== undefined);
    if (key !== undefined) return [...path, key];
  }
  return undefined;
}

export function firstNewInElements(diagram: JsonObject): LookElement['path'] | undefined {
  for (const { role, element, path } of lookElements(diagram)) {
    const key = newKeysOf(role).find((name) => element[name] !== undefined);
    if (key !== undefined) return [...path, key];
  }
  return undefined;
}
