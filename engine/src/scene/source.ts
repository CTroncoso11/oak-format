import { ARROW_SPEEDS, TRAVELS } from '../model/kinds.js';
import { contentTypeOf } from '../model/data/body/content.js';
import { isPalettePair } from '../model/four/rules.js';
import type { PackagePalette } from '../model/four/types.js';
import { definitionsIn } from '../model/look/definitions.js';
import { lookElements, type LookElement } from '../model/look/elements.js';
import { atId, atPath, atShape, dressPieces, type DressPiece } from '../model/look/pieces.js';
import type { ResolvedDoc } from '../model/look/resolve.js';
import { isOwnMotion, lookKeys, type DressRole } from '../model/look/table.js';
import { isGraphKind } from '../model/graph-keys.js';
import { isObject, type Json, type JsonObject } from '../model/model.js';
import { messagesIn } from '../model/scene/messages.js';
import { isPieceSequence, pieceIndex, type PieceTarget } from '../model/scene/targets.js';
import type { AnimateSpec } from '../motion/types.js';
import type { DiagramSpec } from '../types.js';
import { animateIn, scenariosIn, startDataOf, tapsIn } from './content/given.js';
import { withTopicScene } from './content/topic.js';
import type { SceneSource, SourcePiece } from './types.js';

const isLine = (role: SourcePiece['role']): boolean => role === 'edge' || role === 'relation';

/** They have their own fields in a piece. */
const MOVEMENT: readonly string[] = ['motion', 'speed', 'travel', 'carry', 'every'];

/** `rotate` is not in the table of the looks, but what moves turns over it. */
function lookOf(role: DressRole, element: JsonObject): Record<string, Json> {
  const keys = [...new Set([...lookKeys(role).filter((key) => !MOVEMENT.includes(key)), 'rotate'])];
  return Object.fromEntries(keys.flatMap((key): [string, Json][] => (element[key] === undefined ? [] : [[key, element[key]]])));
}

function cargoOf({ carry, every, speed, travel }: JsonObject): Partial<SourcePiece> {
  if (typeof carry !== 'string') return {};
  const pace = ARROW_SPEEDS.find((known) => known === speed);
  const way = TRAVELS.find((known) => known === travel);
  return { carry, ...(typeof every === 'number' ? { everyMs: every } : {}), ...(pace ? { speed: pace } : {}), ...(way ? { travel: way } : {}) };
}

function endsOf({ from, to }: JsonObject): Partial<SourcePiece> {
  return { ...(typeof from === 'string' ? { from } : {}), ...(typeof to === 'string' ? { to } : {}) };
}

function pieceOf(ref: SourcePiece['ref'], { role, element, path }: PieceTarget): SourcePiece {
  return {
    ref,
    role,
    path,
    look: role === 'zone' ? {} : lookOf(role, element),
    ...(role !== 'zone' && isOwnMotion(element.motion) ? { motion: element.motion } : {}),
    ...(isLine(role) ? { ...endsOf(element), ...cargoOf(element) } : {}),
  };
}

const PLACE = { node: 'node', zone: 'zone', shape: 'shape', arrow: 'shape' } as const;

/** In the order in which an action looks for them (`pieceIndex`), and the connections in the one of the file. */
function piecesOf(diagram: JsonObject, elements: readonly LookElement[]): SourcePiece[] {
  const { ids, piece } = pieceIndex(diagram);
  const named = ids.flatMap((id): SourcePiece[] => {
    const found = piece(id);
    return found && found.role !== 'edge' && found.role !== 'relation' ? [pieceOf({ in: PLACE[found.role], id }, found)] : [];
  });
  const lines = elements.flatMap((item): SourcePiece[] => (isLine(item.role) ? [pieceOf({ in: 'edge', index: Number(item.path.at(-1)) }, item)] : []));
  // Their place among the messages is the `data-index` of their drawing.
  const messages = isPieceSequence(diagram) ? messagesIn(diagram).map((message, index) => pieceOf({ in: 'edge', index }, { role: 'edge', ...message })) : [];
  return [...named, ...lines, ...messages];
}

/** What the look of `format 5` says of the pieces: where it takes each one, and the movement of those of the types without boxes. */
function withDressed(diagram: JsonObject, pieces: readonly SourcePiece[]): SourcePiece[] {
  const looks = looksIn(diagram);
  if (Object.keys(looks).length === 0) return [...pieces];
  const lookFor = ({ ref, path }: SourcePiece): JsonObject | undefined => (ref.in === 'edge' ? undefined : ((path && looks[atPath(path)]) ?? looks[ref.in === 'shape' ? atShape(ref.id) : atId(ref.id)]));
  const known = new Set(pieces.map(({ path }) => path && atPath(path)));
  const own = movingPieces(diagram).filter(({ path }) => !known.has(atPath(path))).map(({ at, path, role }): SourcePiece => ({ ref: { in: 'node', id: at }, role: role === 'zone' ? 'zone' : 'node', path, look: {} }));
  return [...pieces, ...own].map((piece) => {
    const look = lookFor(piece);
    if (!look || piece.role === 'arrow') return piece;
    if (piece.role === 'zone') {
      // Its own opacity is already in what is drawn of it.
      const { opacity: _, ...painted } = lookOf('zone', look);
      return { ...piece, look: painted, ...(isOwnMotion(look.motion) ? { motion: look.motion } : {}) };
    }
    const placed = Object.fromEntries((['scale', 'shiftX', 'shiftY'] as const).flatMap((key) => (typeof look[key] === 'number' ? [[key, look[key]]] : [])));
    return {
      ...piece,
      ...(isPieceOnly(diagram) && piece.role === 'node' ? { look: lookOf('node', look), ...(isOwnMotion(look.motion) ? { motion: look.motion } : {}) } : {}),
      ...(Object.keys(placed).length > 0 ? { placed } : {}),
    };
  });
}

const looksIn = ({ pieceLooks }: JsonObject): Readonly<Record<string, JsonObject>> => (isObject(pieceLooks) ? Object.fromEntries(Object.entries(pieceLooks).filter((entry): entry is [string, JsonObject] => isObject(entry[1]))) : {});

/** A type whose boxes had no look before `format 5`. */
const isPieceOnly = ({ type }: JsonObject): boolean => typeof type === 'string' && !isGraphKind(type);

/** The zones, and the pieces of the types without boxes, that move by themselves. */
function movingPieces(diagram: JsonObject): DressPiece[] {
  const looks = looksIn(diagram);
  return dressPieces(diagram).filter(({ role, at }) => (role === 'piece' || role === 'zone') && isOwnMotion(looks[at]?.motion));
}

const movesAlone = ({ role, element }: LookElement): boolean => isOwnMotion(element.motion) || (isLine(role) && typeof element.carry === 'string');

const hasActions = (animate: unknown): boolean => isObject(animate) && Array.isArray(animate.steps) && animate.steps.some((step) => isObject(step) && Array.isArray(step.actions) && step.actions.length > 0);

/** What a diagram plays when nobody asks for something else: a topic with an `animate`, the movement of its log. */
export const animateOf = ({ type, animate }: Pick<DiagramSpec, 'type' | 'animate'>, source: SceneSource | undefined): AnimateSpec | undefined => (type === 'topic' && animate ? source?.animate : animate);

/** What a scene needs of a diagram with its final look; undefined when nothing in it uses one, and then nobody pays for it. */
export const sceneSourceOf = (diagram: DiagramSpec | ResolvedDoc): SceneSource | undefined => (isObject(diagram) ? withTopicScene(diagram, writtenSource(diagram)) : undefined);

/** What `resolveLook` leaves of the packages. */
const paletteIn = ({ palette }: JsonObject): PackagePalette => (isObject(palette) ? Object.fromEntries(Object.entries(palette).filter((entry): entry is [string, PackagePalette[string]] => isPalettePair(entry[1]))) : {});

function writtenSource(diagram: JsonObject): SceneSource | undefined {
  const elements = lookElements(diagram);
  const [taps, scenarios] = [tapsIn(diagram), scenariosIn(diagram)];
  if (!hasActions(diagram.animate) && !elements.some(movesAlone) && movingPieces(diagram).length === 0 && taps.length === 0 && scenarios.length === 0) return undefined;
  const { motions, packets, icons, bodies, transitions } = definitionsIn(diagram);
  const own = animateIn(diagram);
  const palette = paletteIn(diagram);
  const data = startDataOf(diagram, [...(own.steps ?? []), ...taps, ...scenarios.flatMap(({ steps }) => steps)]);
  return {
    pieces: withDressed(diagram, piecesOf(diagram, elements)),
    animate: own,
    definitions: { ...(motions ? { motions } : {}), ...(packets ? { packets } : {}), ...(icons ? { icons } : {}), ...(transitions ? { transitions } : {}), ...(Object.keys(palette).length > 0 ? { palette } : {}) },
    ...(bodies ? { bodyTypes: new Map(Object.entries(bodies).map(([name, body]) => [name, contentTypeOf(body)])) } : {}),
    ...(data ? { data } : {}),
  };
}
