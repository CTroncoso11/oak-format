import type { LookIssue } from '../../model/look/issues.js';
import { isObject, type Json, type JsonObject } from '../../model/model.js';

/* How the checks of names read raw data: what has not the right shape is left out, because the schema already tells it. */

export type Path = LookIssue['path'];

export interface Piece {
  element: JsonObject;
  path: Path;
}

export interface Word {
  name: string;
  path: Path;
}

export const nameIn = (v: Json | undefined): string | undefined => (typeof v === 'string' && v !== '' ? v : undefined);

const listIn = (owner: JsonObject, key: string): Json[] => {
  const list: Json | undefined = owner[key];
  return Array.isArray(list) ? list : [];
};

/** The objects of a list. */
export const piecesIn = (owner: JsonObject, key: string, path: Path = []): Piece[] => listIn(owner, key).flatMap((element, i) => (isObject(element) ? [{ element, path: [...path, key, i] }] : []));

/** The names of a list of names. */
export const wordsIn = (owner: JsonObject, key: string, path: Path = []): Word[] =>
  listIn(owner, key).flatMap((word, i) => {
    const name = nameIn(word);
    return name === undefined ? [] : [{ name, path: [...path, key, i] }];
  });

/** The `id` of each piece that has one. */
export const idsOf = (pieces: readonly Piece[]): Word[] =>
  pieces.flatMap(({ element, path }) => {
    const name = nameIn(element.id);
    return name === undefined ? [] : [{ name, path: [...path, 'id'] }];
  });

export const namesOf = (words: readonly Word[]): Set<string> => new Set(words.map(({ name }) => name));

/** Each word whose name another one before it has. */
export function repeatedIn(words: readonly Word[]): Word[] {
  const seen = new Set<string>();
  return words.filter(({ name }) => seen.has(name) || !seen.add(name));
}
