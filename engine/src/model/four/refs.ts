import { PAGE_TRANSITIONS, SHOW_WITHS } from '../kinds.js';
import { ALL_DEFINITION_KEYS } from '../look/definitions.js';
import { PAINT_KEYS } from '../look/table.js';
import { isObject, type Json, type JsonObject } from '../model.js';
import type { FourPath } from './types.js';

/* Where a file says the name of something that it defines, or that a package gives, and the texts where a value can go. The drawing, the notices and the packages look for them here. */

export type RefKind = 'paint' | 'styles' | 'motions' | 'packets' | 'icons' | 'templates' | 'transitions' | 'effects' | 'text';
export interface Ref {
  kind: RefKind;
  /** The name, or the whole text of a `text`. */
  value: string;
  path: FourPath;
}
/** Gives what goes in the place of the name. */
export type ChangeRef = (ref: Ref) => string;
/** What an object is before its fields are looked at. */
export type OpenObject = (owner: JsonObject) => JsonObject;

const FIELDS: ReadonlyMap<string, RefKind> = new Map<string, RefKind>([
  ...PAINT_KEYS.map((key): [string, RefKind] => [key, 'paint']),
  ...['title', 'label', 'sub', 'kicker', 'lead', 'note', 'lines'].map((key): [string, RefKind] => [key, 'text']),
  ['burstColor', 'paint'],
  ['class', 'styles'],
  ['motion', 'motions'],
  ['carry', 'packets'],
  ['icon', 'icons'],
  ['as', 'templates'],
]);
/** What only an action says. */
const ACTION_FIELDS: ReadonlyMap<string, RefKind> = new Map<string, RefKind>([
  ['packet', 'packets'],
  ['follow', 'packets'],
]);
/** Data of people: a word in it is not a name of the file. */
const DATA: ReadonlySet<string> = new Set(['data', 'seen', 'body', 'row', 'cells', 'where', 'fields', 'metrics', 'headers', 'points', 'matrix']);
const DEFINITIONS: ReadonlySet<string> = new Set(ALL_DEFINITION_KEYS);

const isOneOf = (names: readonly string[], value: Json): boolean => names.some((name) => name === value);

function kindOf(owner: JsonObject, key: string, isAction: boolean): RefKind | undefined {
  if (!isAction) return FIELDS.get(key);
  if (key === 'with') return (owner.do === 'show' || owner.do === 'hide') && !isOneOf(SHOW_WITHS, owner.with ?? null) ? 'transitions' : undefined;
  if (key === 'effect') return owner.do === 'run' ? 'effects' : undefined;
  return ACTION_FIELDS.get(key) ?? FIELDS.get(key);
}

function changeIn(raw: JsonObject, path: FourPath, change: ChangeRef, open: OpenObject | undefined, isAction = false): JsonObject {
  const owner = open ? open(raw) : raw;
  let isSame = true;
  const entries = Object.entries(owner).map(([key, value]): [string, Json] => {
    const next = changeField(owner, key, value, [...path, key], change, open, isAction);
    isSame &&= next === value;
    return [key, next];
  });
  return isSame ? owner : Object.fromEntries(entries);
}

function changeField(owner: JsonObject, key: string, value: Json, path: FourPath, change: ChangeRef, open: OpenObject | undefined, isAction: boolean): Json {
  if (typeof value !== 'string' && (typeof value !== 'object' || value === null || (DATA.has(key) && path.at(-2) !== 'parts'))) return value;
  // What a box writes in a part goes by the name of the part, which can be any word.
  const kind = path.at(-2) === 'parts' && key !== 'icon' ? 'text' : kindOf(owner, key, isAction);
  if (typeof value === 'string') return kind === undefined ? value : change({ kind, value, path });
  if (!Array.isArray(value)) return changeIn(value, path, change, open);
  const isActions = key === 'actions' || key === 'then';
  const items = value.map((item, i): Json => {
    if (typeof item === 'string') return kind === undefined ? item : change({ kind, value: item, path: [...path, i] });
    return isObject(item) ? changeIn(item, [...path, i], change, open, isActions && typeof item.do === 'string') : item;
  });
  return items.every((item, i) => item === value[i]) ? value : items;
}

/** A definition, or a part of a diagram, with its names changed; the same object when none changes. */
export const changeRefs = <T extends JsonObject>(value: T, change: ChangeRef, path: FourPath = [], isAction = false): T => {
  const changed = changeIn(value, path, change, undefined, isAction);
  return changed === value ? value : { ...value, ...changed };
};

/** The same for a diagram without its definitions. `open` gives what goes in the place of each object of it. */
export function changeDiagramRefs(diagram: JsonObject, change: ChangeRef, open?: OpenObject): JsonObject {
  const own: JsonObject = {};
  // The `transitions` of a state are its connections.
  for (const [key, value] of Object.entries(diagram)) if (key !== 'pages' && (!DEFINITIONS.has(key) || Array.isArray(value))) own[key] = value;
  const changed = changeIn(own, [], change, open);
  return changed === own ? diagram : { ...diagram, ...changed };
}

const collected = (walk: (change: ChangeRef) => void): Ref[] => {
  const found: Ref[] = [];
  walk((ref) => {
    found.push(ref);
    return ref.value;
  });
  return found;
};

export const refsIn = (value: JsonObject, path: FourPath = []): Ref[] => collected((change) => changeRefs(value, change, path));

const LISTS = ['styles', 'motions', 'packets', 'templates', 'transitions', 'effects'] as const;
type RefList = (typeof LISTS)[number];
/** The names that the definitions of a file or of a package use. */
export const definitionRefs = (owner: Readonly<Partial<Record<RefList, unknown>>>, path: FourPath = [], lists: readonly RefList[] = LISTS): Ref[] =>
  lists.flatMap((key) => {
    const list = owner[key];
    return isObject(list) ? Object.entries(list).flatMap(([name, value]) => (isObject(value) ? refsIn(value, [...path, key, name]) : [])) : [];
  });

export function diagramRefs(diagram: JsonObject): Ref[] {
  const { pageTransition } = diagram;
  const turn: Ref[] = typeof pageTransition === 'string' && !isOneOf(PAGE_TRANSITIONS, pageTransition) ? [{ kind: 'transitions', value: pageTransition, path: ['pageTransition'] }] : [];
  return [...turn, ...collected((change) => changeDiagramRefs(diagram, change))];
}

const PLACEHOLDER = /\{\{([^{}]+)\}\}/g;
/** The names between `{{` and `}}` in a text. */
export const placeholdersIn = (text: string): string[] => [...text.matchAll(PLACEHOLDER)].map(([, name = '']) => name);
/** The text with each value that exists in its place, once: a value is not looked at again. */
export const withValues = (text: string, valueOf: (name: string) => string | undefined): string => text.replace(PLACEHOLDER, (whole, name: string) => valueOf(name) ?? whole);
