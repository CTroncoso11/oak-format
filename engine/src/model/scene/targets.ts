import { GRAPH_KEYS, isGraphKind, type GraphKeys } from '../graph-keys.js';
import { lookElements, type LookElement } from '../look/elements.js';
import type { AnimatedRole } from '../look/animated.js';
import { FORMAT_DATA, FORMAT_SIX } from '../look/rules.js';
import { isObject, type Json, type JsonObject } from '../model.js';
import { boxKeys, boxOfRow, endsKey } from '../data/endpoint-names.js';
import type { ActionTarget } from './data.js';
import { messagesIn } from './messages.js';

/* Which piece of a diagram an action names. One answer for the drawing, the checks, the commands and the editor. */

export interface PieceTarget {
  role: AnimatedRole;
  element: JsonObject;
  /** Path in the diagram; the last key of a connection is its place in the list, the `data-index` of its drawing. That of a message is `message`, because it can be inside blocks. */
  path: LookElement['path'];
  message?: number;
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

/** Where a type keeps the groups that only have opacity; a composite state is a box. */
const groupKeyOf = ({ nodes, zones, members }: GraphKeys): string | undefined => members?.key ?? (zones === nodes ? undefined : zones);

function groupsIn(owner: JsonObject, key: string, path: LookElement['path']): PieceTarget[] {
  const list: Json | undefined = owner[key];
  return (Array.isArray(list) ? list : []).flatMap((element, i) => (isObject(element) ? [{ role: 'zone' as const, element, path: [...path, key, i] }, ...groupsIn(element, key, [...path, key, i])] : []));
}

/** The rows of the boxes, as `caja.fila`. */
const endpointsIn = (boxes: readonly PieceTarget[]): [string, PieceTarget][] =>
  boxes.flatMap(({ element: { id, endpoints }, path }) =>
    (Array.isArray(endpoints) ? endpoints : []).flatMap((element, i): [string, PieceTarget][] =>
      isObject(element) && typeof id === 'string' && typeof element.id === 'string' ? [[`${id}.${element.id}`, { role: 'node', element, path: [...path, 'endpoints', i] }]] : [],
    ),
  );

const participantsIn = ({ participants }: JsonObject): PieceTarget[] =>
  (Array.isArray(participants) ? participants : []).flatMap((element, i): PieceTarget[] => (isObject(element) ? [{ role: 'node', element, path: ['participants', i] }] : []));

/** With `format 3` the participants and the messages of a sequence are pieces. */
export const isPieceSequence = ({ type, format: own }: JsonObject, format = own): boolean => type === 'sequence' && typeof format === 'number' && format >= FORMAT_DATA;

/** The end of a connection as the person wrote it: the drawing takes it to the box of its port. */
function writtenEnd(line: JsonObject, end: 'from' | 'to'): Json | undefined {
  const [box, port] = [line[end], line[`${end}Port`]];
  return typeof box === 'string' && typeof port === 'string' ? `${box}.${port}` : box;
}

/** The pieces of a diagram: boxes first, then groups, and free shapes last; the first one with an id has it. Of the connections between two ends, the first of the file in that direction, else the first one the other way; one that goes to a row of a box joins the box too. With `format 3` also the endpoints of the boxes, and the participants and the messages of a sequence; a page takes the `format` of its file. */
export function pieceIndex(diagram: JsonObject, format = diagram.format): PieceIndex {
  const type = typeof diagram.type === 'string' ? diagram.type : undefined;
  const elements = lookElements(diagram);
  const groupKey = isGraphKind(type) ? groupKeyOf(GRAPH_KEYS[type]) : undefined;
  const edgeKey = isGraphKind(type) ? GRAPH_KEYS[type].edges : undefined;
  const isEdge = ({ path }: PieceTarget): boolean => path.length === 2 && path[0] === edgeKey;
  const hasData = typeof format === 'number' && format >= FORMAT_DATA;
  const isSequence = isPieceSequence(diagram, format);
  const boxes = isSequence ? participantsIn(diagram) : elements.filter(({ role }) => role === 'node');
  const shapes = elements.filter(({ role }) => role === 'shape' || role === 'arrow');
  const byId = new Map<string, PieceTarget>();
  for (const piece of [...boxes, ...(groupKey === undefined ? [] : groupsIn(diagram, groupKey, [])), ...shapes]) {
    const { id } = piece.element;
    if (typeof id === 'string' && !byId.has(id)) byId.set(id, piece);
  }
  if (hasData && type === 'architecture') for (const [id, endpoint] of endpointsIn(boxes)) if (!byId.has(id)) byId.set(id, endpoint);
  const byEnds = new Map<string, PieceTarget>();
  const byBoxes = new Map<string, PieceTarget>();
  const hasPorts = typeof format === 'number' && format >= FORMAT_SIX;
  const isRow = (id: string): boolean => (byId.has(id) ? byId.get(id)?.path.includes('endpoints') === true : hasPorts && byId.has(boxOfRow(id)));
  const messages = isSequence ? messagesIn(diagram).map((found, message): PieceTarget => ({ role: 'edge', ...found, message })) : [];
  for (const line of [...elements.filter(isEdge), ...messages]) {
    const [from, to] = [writtenEnd(line.element, 'from'), writtenEnd(line.element, 'to')];
    const ends = endsKey(from, to);
    if (!byEnds.has(ends)) byEnds.set(ends, line);
    if (typeof from === 'string' && typeof to === 'string') for (const boxes of boxKeys(from, to, isRow)) if (!byBoxes.has(boxes)) byBoxes.set(boxes, line);
  }
  const edge = (from: string, to: string): PieceTarget | undefined => {
    const found = (ends: string): PieceTarget | undefined => byEnds.get(ends) ?? byBoxes.get(ends);
    const direct = found(endsKey(from, to));
    if (direct) return direct;
    const back = found(endsKey(to, from));
    return back && { ...back, reversed: true };
  };
  const piece = (id: string): PieceTarget | undefined => byId.get(id);
  return { ids: [...byId.keys()], piece, edge, of: (target) => (typeof target === 'string' ? piece(target) : edge(target.from, target.to)) };
}
