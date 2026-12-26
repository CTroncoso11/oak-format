import { ARROW_SPEEDS, TRAVELS } from '../model/kinds.js';
import { definitionsIn } from '../model/look/definitions.js';
import { lookElements, type LookElement } from '../model/look/elements.js';
import type { ResolvedDoc } from '../model/look/resolve.js';
import { isOwnMotion, lookKeys, type LookRole } from '../model/look/table.js';
import { isObject, type Json, type JsonObject } from '../model/model.js';
import { pieceIndex, type PieceTarget } from '../model/scene/targets.js';
import { AnimateSchema } from '../motion/types.js';
import type { DiagramSpec } from '../types.js';
import type { SceneSource, SourcePiece } from './types.js';

const isLine = (role: SourcePiece['role']): boolean => role === 'edge' || role === 'relation';

/** They have their own fields in a piece. */
const MOVEMENT: readonly string[] = ['motion', 'speed', 'travel', 'carry', 'every'];

/** `rotate` is not in the table of the looks, but what moves turns over it. */
function lookOf(role: LookRole, element: JsonObject): Record<string, Json> {
  const keys = [...lookKeys(role).filter((key) => !MOVEMENT.includes(key)), 'rotate'];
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
  return [...named, ...lines];
}

const movesAlone = ({ role, element }: LookElement): boolean => isOwnMotion(element.motion) || (isLine(role) && typeof element.carry === 'string');

const hasActions = (animate: unknown): boolean => isObject(animate) && Array.isArray(animate.steps) && animate.steps.some((step) => isObject(step) && Array.isArray(step.actions) && step.actions.length > 0);

/** What a scene needs of a diagram with its final look; undefined when nothing in it uses one, and then nobody pays for it. */
export function sceneSourceOf(diagram: DiagramSpec | ResolvedDoc): SceneSource | undefined {
  if (!isObject(diagram)) return undefined;
  const elements = lookElements(diagram);
  if (!hasActions(diagram.animate) && !elements.some(movesAlone)) return undefined;
  const { motions, packets, icons } = definitionsIn(diagram);
  const animate = AnimateSchema.safeParse(diagram.animate);
  return {
    pieces: piecesOf(diagram, elements),
    animate: animate.success ? animate.data : {},
    definitions: { ...(motions ? { motions } : {}), ...(packets ? { packets } : {}), ...(icons ? { icons } : {}) },
  };
}
