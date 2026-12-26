import { isObject, type JsonObject } from '../model.js';
import type { Action } from './data.js';

/** The place of an action in its step: `[2, 0, 1]` is `actions[2].then[0].then[1]`. */
export type ActionPath = readonly number[];

export interface PlacedAction<T> {
  action: T;
  path: ActionPath;
}

function walk<T>(actions: readonly T[], under: (action: T) => readonly T[], at: ActionPath): PlacedAction<T>[] {
  return actions.flatMap((action, i) => [{ action, path: [...at, i] }, ...walk(under(action), under, [...at, i])]);
}

/** The actions of a step and all that is under them, in the order of the file. */
export const walkActions = (actions: readonly Action[] = []): PlacedAction<Action>[] => walk(actions, ({ then = [] }) => then, []);

const objectsIn = (v: unknown): JsonObject[] => (Array.isArray(v) ? v.filter(isObject) : []);

/** The same in a document that is being edited. */
export const walkJsonActions = (step: JsonObject): PlacedAction<JsonObject>[] => walk(objectsIn(step.actions), ({ then }) => objectsIn(then), []);

/** The keys from the step to an action, as the paths of the messages and of the text need them. */
export const actionKeys = ([first, ...rest]: ActionPath): (string | number)[] => (first === undefined ? [] : ['actions', first, ...rest.flatMap((i) => ['then', i])]);
