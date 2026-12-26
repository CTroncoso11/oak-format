import type { JsonObject } from '../model.js';
import { objects } from '../parts/common.js';
import type { ActionPath } from './walk.js';

/* Edits of the actions of a step of a document. Each one gives new lists; what does not find its place gives undefined. */

type Actions = readonly JsonObject[];
export interface PlacedList {
  actions: JsonObject[];
  /** Where the action is now. */
  path: ActionPath;
}

export const actionsOf = (step: JsonObject): JsonObject[] => objects(step.actions);
export const nextOf = (action: JsonObject): JsonObject[] => objects(action.then);

const withList = (owner: JsonObject, key: 'actions' | 'then', list: Actions): JsonObject => {
  const { [key]: _old, ...rest } = owner;
  return list.length > 0 ? { ...rest, [key]: [...list] } : rest;
};
/** An empty list goes away. */
export const withNext = (action: JsonObject, then: Actions): JsonObject => withList(action, 'then', then);
export const withActions = (step: JsonObject, actions: Actions): JsonObject => withList(step, 'actions', actions);

/** Whether a step still shows, does or says something. */
export const holdsSomething = (step: JsonObject): boolean => objects(step.actions).length > 0 || Boolean(step.label) || (Array.isArray(step.ids) && step.ids.length > 0);

/** `change` gets the list that `path` ends in and the place in it. */
function inList(actions: Actions, [at, ...rest]: ActionPath, change: (list: JsonObject[], at: number) => JsonObject[] | undefined): JsonObject[] | undefined {
  if (at === undefined) return undefined;
  if (rest.length === 0) return change([...actions], at);
  const action = actions[at];
  const then = action && inList(nextOf(action), rest, change);
  return action && then && actions.map((other, i) => (i === at ? withNext(action, then) : other));
}

export const actionAt = (actions: Actions, [at, ...rest]: ActionPath): JsonObject | undefined => {
  const action = at === undefined ? undefined : actions[at];
  return action === undefined || rest.length === 0 ? action : actionAt(nextOf(action), rest);
};

/** Puts an action in a place, before the one that is there; the place after the last one is right too. */
export const insertAction = (actions: Actions, path: ActionPath, action: JsonObject): JsonObject[] | undefined =>
  inList(actions, path, (list, at) => (at > list.length ? undefined : [...list.slice(0, at), action, ...list.slice(at)]));

/** Puts these actions in the place of the one that is there. */
const replaceWith = (actions: Actions, path: ActionPath, make: (action: JsonObject) => Actions): JsonObject[] | undefined =>
  inList(actions, path, (list, at) => {
    const action = list[at];
    return action && [...list.slice(0, at), ...make(action), ...list.slice(at + 1)];
  });

export const replaceAction = (actions: Actions, path: ActionPath, action: JsonObject): JsonObject[] | undefined => replaceWith(actions, path, () => [action]);

/** Takes an action out with all that is under it, or, with `lift`, leaves what is under it in its place. */
export const removeAction = (actions: Actions, path: ActionPath, lift = false): JsonObject[] | undefined => replaceWith(actions, path, (action) => (lift ? nextOf(action) : []));

/** 1 puts an action under the one above it, after what is there; -1 takes it out of the one that has it, right after it. */
export function indentAction(actions: Actions, path: ActionPath, by: 1 | -1): PlacedList | undefined {
  const action = actionAt(actions, path);
  const last = path.at(-1);
  const list = path.slice(0, -1);
  const parent = list.at(-1);
  if (action === undefined || last === undefined) return undefined;
  if (by === -1 && parent === undefined) return undefined;
  const above = by === 1 && last > 0 ? actionAt(actions, [...list, last - 1]) : undefined;
  if (by === 1 && above === undefined) return undefined;
  const to = above ? [...list, last - 1, nextOf(above).length] : [...list.slice(0, -1), (parent ?? 0) + 1];
  const left = removeAction(actions, path);
  const next = left && insertAction(left, to, action);
  return next && { actions: next, path: to };
}

/** The list without the actions that are `gone`; what was under them goes up one level. */
export const dropActions = (actions: Actions, gone: (action: JsonObject) => boolean): JsonObject[] =>
  actions.flatMap((action) => {
    const then = dropActions(nextOf(action), gone);
    return gone(action) ? then : [withNext(action, then)];
  });

/** The steps without the actions that are `gone`, and without the steps that they leave empty. */
export const dropFromSteps = (steps: Actions, gone: (action: JsonObject) => boolean): JsonObject[] =>
  steps.flatMap((step) => {
    if (step.actions === undefined) return [step];
    const left = withActions(step, dropActions(actionsOf(step), gone));
    return holdsSomething(left) ? [left] : [];
  });
