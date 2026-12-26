import { FORMAT_2_ACTIONS } from '../kinds.js';
import { VIEW_KEYS } from '../data/view-rules.js';
import { isObject, type Json, type JsonObject } from '../model.js';
import { messagesIn } from '../scene/messages.js';
import { actionKeys, walkJsonActions } from '../scene/walk.js';
import { DATA_KEYS } from './definitions.js';
import { lookElements, type LookElement } from './elements.js';

/* What came with `format 3`: where a file uses it first, and a file of before without it. */

/** Of the points of an animation and of `set`. */
export const SIDE_KEYS = ['scaleX', 'scaleY'] as const;
export const NEW_IN_MOTION = ['burst'] as const;
export const NEW_IN_PACKET = ['fields', 'open', 'headers', 'body'] as const;

/** The first new thing of an action by itself, without what is under it: its key, or undefined. */
export function newInAction(action: JsonObject): string[] | undefined {
  if (!FORMAT_2_ACTIONS.some((kind) => kind === action.do)) return ['do'];
  if (action.metrics !== undefined) return ['metrics'];
  const { look } = action;
  const side = isObject(look) ? SIDE_KEYS.find((key) => look[key] !== undefined) : undefined;
  return side === undefined ? undefined : ['look', side];
}

type Path = (string | number)[];

const ROOT_LISTS = ['scenarios', 'taps', 'traces'] as const;
const ROOT_DATA: readonly string[] = [...DATA_KEYS, ...ROOT_LISTS, 'heat'];
const BOX_DATA: readonly string[] = ['endpoints', ...VIEW_KEYS];
const LINE_DATA: readonly string[] = ['latencyMs', 'body'];
const CHART_DATA: readonly string[] = ['data', 'points', 'matrix'];
const SHAPE_DATA: readonly string[] = ['chart', 'data', 'table', 'show', 'tableRows'];
const OLD_CHARTS: readonly Json[] = ['bar', 'hbar', 'stacked', 'line', 'area', 'pie', 'donut'];
const NEW_TYPES: readonly (Json | undefined)[] = ['sankey', 'topic'];
const WITH_LATENCY: readonly (Json | undefined)[] = ['architecture', 'flow', 'state'];

/* ---------- the first use ---------- */

const isFilled = (v: Json | undefined): boolean => (Array.isArray(v) ? v.length > 0 : isObject(v));

function inOwner(owner: JsonObject): Path | undefined {
  const key = ROOT_DATA.find((name) => isFilled(owner[name]));
  if (key !== undefined) return [key];
  for (const [name, motion] of isObject(owner.motions) ? Object.entries(owner.motions) : []) {
    if (!isObject(motion)) continue;
    const own = NEW_IN_MOTION.find((field) => motion[field] !== undefined);
    if (own) return ['motions', name, own];
    for (const [i, frame] of (Array.isArray(motion.frames) ? motion.frames : []).entries()) {
      const side = isObject(frame) ? SIDE_KEYS.find((field) => frame[field] !== undefined) : undefined;
      if (side) return ['motions', name, 'frames', i, side];
    }
  }
  for (const [name, packet] of isObject(owner.packets) ? Object.entries(owner.packets) : []) {
    const own = isObject(packet) ? NEW_IN_PACKET.find((field) => packet[field] !== undefined) : undefined;
    if (own) return ['packets', name, own];
  }
  return undefined;
}

function inPiece({ role, element, path }: LookElement, type: Json | undefined): Path | undefined {
  const used = (keys: readonly string[]): Path | undefined => {
    const key = keys.find((name) => element[name] !== undefined);
    return key === undefined ? undefined : [...path, key];
  };
  if (role === 'edge') return WITH_LATENCY.includes(type) ? used(LINE_DATA) : undefined;
  if (role === 'shape') return element.kind === 'chart' ? [...path, 'kind'] : used(['table']);
  return role === 'node' && type === 'architecture' ? used(['endpoints', 'table', 'meter']) : undefined;
}

function inSteps({ animate }: JsonObject): Path | undefined {
  const steps = isObject(animate) && Array.isArray(animate.steps) ? animate.steps : [];
  for (const [i, step] of steps.entries()) {
    for (const { action, path } of isObject(step) ? walkJsonActions(step) : []) {
      const key = newInAction(action);
      if (key) return ['animate', 'steps', i, ...actionKeys(path), ...key];
    }
  }
  return undefined;
}

function inBody(diagram: JsonObject): Path | undefined {
  const { type, kind } = diagram;
  if (NEW_TYPES.includes(type)) return ['type'];
  if (type === 'sequence') {
    const message = messagesIn(diagram).find(({ element }) => element.body !== undefined);
    return message && [...message.path, 'body'];
  }
  if (type !== 'chart') return undefined;
  if (kind !== undefined && !OLD_CHARTS.includes(kind)) return ['kind'];
  const key = CHART_DATA.find((name) => isFilled(diagram[name]));
  return key === undefined ? undefined : [key];
}

/** The path of the first thing of a diagram, or of the root of a pages file, that came with `format 3`; undefined when it has none. */
export function firstDataUse(diagram: JsonObject): Path | undefined {
  const found = inOwner(diagram) ?? inBody(diagram);
  if (found) return found;
  for (const piece of lookElements(diagram)) {
    const path = inPiece(piece, diagram.type);
    if (path) return path;
  }
  return inSteps(diagram);
}

/* ---------- a file of before ---------- */

const without = (owner: JsonObject, keys: readonly string[]): JsonObject => (keys.some((key) => owner[key] !== undefined) ? Object.fromEntries(Object.entries(owner).filter(([key]) => !keys.includes(key))) : owner);

function withList(owner: JsonObject, key: string, make: (item: JsonObject) => JsonObject): JsonObject {
  const list: Json | undefined = owner[key];
  if (!Array.isArray(list)) return owner;
  const next = list.map((item) => (isObject(item) ? make(item) : item));
  return next.every((item, i) => item === list[i]) ? owner : { ...owner, [key]: next };
}

const plainBoxes = (owner: JsonObject): JsonObject => withList(withList(owner, 'nodes', (node) => without(node, BOX_DATA)), 'zones', plainBoxes);
const plainMessages = (owner: JsonObject): JsonObject => withList(withList(owner, 'steps', (step) => plainMessages(without(step, ['body']))), 'else', plainMessages);
const plainLine = (line: JsonObject): JsonObject => without(line, LINE_DATA);

function plainBody(diagram: JsonObject): JsonObject {
  switch (diagram.type) {
    case 'architecture':
      return withList(plainBoxes(diagram), 'edges', plainLine);
    case 'flow':
      return withList(diagram, 'edges', plainLine);
    case 'state':
      return withList(diagram, 'transitions', plainLine);
    case 'sequence':
      return plainMessages(diagram);
    case 'chart':
      return diagram.kind === undefined || OLD_CHARTS.includes(diagram.kind) ? without(diagram, CHART_DATA) : diagram;
    default:
      return diagram;
  }
}

/** A diagram as a program of before `format 3` reads it: what it calls `table` or `body` does nothing. The same object when it has none of it. */
export const withoutData = (diagram: JsonObject): JsonObject => withList(plainBody(without(diagram, ROOT_DATA)), 'shapes', (shape) => (shape.kind === 'chart' ? shape : without(shape, SHAPE_DATA)));
