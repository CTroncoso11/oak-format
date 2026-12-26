import { GRAPH_KEYS, isGraphKind } from '../graph-keys.js';
import { lookElements, type LookElement } from '../look/elements.js';
import type { AnimatedRole } from '../look/animated.js';
import { isObject, type Json, type JsonObject } from '../model.js';
import type { ActionTarget } from './data.js';

/* Which piece of a diagram an action names. One answer for the drawing, the checks, the commands and the editor. */

export interface PieceTarget {
  role: AnimatedRole;
  element: JsonObject;
  /** Path in the diagram; the last key of a connection is its place in the list, the `data-index` of its drawing. */
  path: LookElement['path'];
  /** A connection that goes from the second end to the first one. */
  reversed?: true;
}

export interface PieceIndex {
  /** Every id that an action can name, in the order in which they are looked for. */
  ids: readonly string[];
  piece: (id: string) => PieceTarget | undefined;
  edge: (from: string, to: string) => PieceTarget | undefined;
  of: (target: ActionTarget) => PieceTarget | undefined;
}

/** Where each type keeps the groups that only have opacity; a composite state is a box. */
const GROUP_KEYS: Readonly<Record<string, string>> = { architecture: 'zones', flow: 'lanes', class: 'namespaces' };

function groupsIn(owner: JsonObject, key: string, path: LookElement['path']): PieceTarget[] {
  const list: Json | undefined = owner[key];
  return (Array.isArray(list) ? list : []).flatMap((element, i) => (isObject(element) ? [{ role: 'zone' as const, element, path: [...path, key, i] }, ...groupsIn(element, key, [...path, key, i])] : []));
}

/** The pieces of a diagram: boxes first, then groups, and free shapes last; the first one with an id has it. Of the connections between two ends, the first of the file in that direction, else the first one the other way. */
export function pieceIndex(diagram: JsonObject): PieceIndex {
  const type = typeof diagram.type === 'string' ? diagram.type : undefined;
  const elements = lookElements(diagram);
  const groupKey = isGraphKind(type) ? GROUP_KEYS[type] : undefined;
  const edgeKey = isGraphKind(type) ? GRAPH_KEYS[type].edges : undefined;
  const isEdge = ({ path }: PieceTarget): boolean => path.length === 2 && path[0] === edgeKey;
  const boxes = elements.filter(({ role }) => role === 'node');
  const shapes = elements.filter(({ role }) => role === 'shape' || role === 'arrow');
  const byId = new Map<string, PieceTarget>();
  for (const piece of [...boxes, ...(groupKey === undefined ? [] : groupsIn(diagram, groupKey, [])), ...shapes]) {
    const { id } = piece.element;
    if (typeof id === 'string' && !byId.has(id)) byId.set(id, piece);
  }
  const byEnds = new Map<string, PieceTarget>();
  const key = (from: Json | undefined, to: Json | undefined): string => JSON.stringify([from, to]);
  for (const line of elements.filter(isEdge)) {
    const ends = key(line.element.from, line.element.to);
    if (!byEnds.has(ends)) byEnds.set(ends, line);
  }
  const edge = (from: string, to: string): PieceTarget | undefined => {
    const direct = byEnds.get(key(from, to));
    if (direct) return direct;
    const back = byEnds.get(key(to, from));
    return back && { ...back, reversed: true };
  };
  const piece = (id: string): PieceTarget | undefined => byId.get(id);
  return { ids: [...byId.keys()], piece, edge, of: (target) => (typeof target === 'string' ? piece(target) : edge(target.from, target.to)) };
}
