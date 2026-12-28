import type { Definitions } from '../../specs/look.js';
import { actionsMs } from '../../scene/timing.js';
import { ACTIONS_MAX } from '../limits.js';
import { isObject, type Json, type JsonObject } from '../model.js';
import type { Action, ActionTarget } from '../scene/data.js';
import { stepGroups } from '../scene/groups.js';
import { actionProblems } from '../scene/rules.js';
import { EFFECT_TARGET, type FourPath } from './types.js';

/* `run alert on api` changed for the actions of the effect `alert`, with `api` in the place of `target`. */

export interface OpenEffect {
  /** With the names that the opened document has. */
  actions: readonly JsonObject[];
  /** Where the file has it; undefined for one of a package, or of the file of a page. */
  path?: FourPath;
}

/** Where an action of the opened document was written. */
export interface ActionPlace {
  path: FourPath;
  /** Of one that an effect gives: where the effect says it, when it is in this same document. `path` is then the `run`. */
  effect?: FourPath;
  isOpened?: true;
}
export type ActionPlaces = Map<JsonObject, ActionPlace>;

export interface ActionContext {
  effectOf: (ref: string) => OpenEffect | undefined;
  /** What the times of the actions need. */
  times: Pick<Definitions, 'motions' | 'transitions'>;
}

const isAction = (v: unknown): v is Action => actionProblems(v).length === 0;
const isTarget = (v: Json | undefined): v is ActionTarget => typeof v === 'string' || (isObject(v) && typeof v.from === 'string' && typeof v.to === 'string');
const delayOf = ({ delayMs }: JsonObject): number => (typeof delayMs === 'number' ? delayMs : 0);
const later = (action: JsonObject, ms: number): JsonObject => (ms === 0 ? action : { ...action, delayMs: delayOf(action) + ms });

/** A connection says `target` in both of its ends. */
function onTarget(value: Json, on: ActionTarget): Json {
  if (value === EFFECT_TARGET) return on;
  if (Array.isArray(value)) return value.map((item) => onTarget(item, on));
  return isObject(value) && value.from === EFFECT_TARGET && value.to === EFFECT_TARGET ? on : value;
}

class Opener {
  /** How many actions more this group can have. With one over the limit its schema refuses it, and there is no need to go on. */
  private left = ACTIONS_MAX + 1;

  constructor(
    private readonly context: ActionContext,
    private readonly places: ActionPlaces,
  ) {}

  list(actions: readonly Json[], path: FourPath): Json[] {
    return actions.flatMap((action, i): Json[] => {
      if (!isObject(action)) return [action];
      const at = [...path, i];
      if (action.do === 'run') return this.run(action, at);
      return [this.placed(this.under(action, at), { path: at })];
    });
  }

  private placed(action: JsonObject, place: ActionPlace): JsonObject {
    this.left -= 1;
    this.places.set(action, place);
    return action;
  }

  /** Always a new object: the same action can be in two places. */
  private under(action: JsonObject, path: FourPath): JsonObject {
    return Array.isArray(action.then) ? { ...action, then: this.list(action.then, [...path, 'then']) } : { ...action };
  }

  private run(action: JsonObject, path: FourPath): Json[] {
    const { effect: name, on, then } = action;
    if (typeof name !== 'string' || !isTarget(on)) return [this.placed({ ...action }, { path })];
    const effect = this.context.effectOf(name);
    const given = (effect?.actions ?? []).flatMap((item, i) => this.given(item, on, path, effect?.path && [...effect.path, i]));
    const wait = delayOf(action);
    const { motions, transitions } = this.context.times;
    const after = wait + actionsMs(given.filter(isAction), motions, transitions);
    return [...given.map((item) => this.moved(item, wait)), ...(Array.isArray(then) ? this.list(then, [...path, 'then']).map((item) => (isObject(item) ? this.moved(item, after) : item)) : [])];
  }

  private moved(action: JsonObject, ms: number): JsonObject {
    const next = later(action, ms);
    const place = this.places.get(action);
    if (next !== action && place) this.places.set(next, place);
    return next;
  }

  private given(action: JsonObject, on: ActionTarget, run: FourPath, effect: FourPath | undefined): JsonObject[] {
    if (this.left <= 0 || action.do === 'run') return [];
    const next: JsonObject = { ...action };
    this.placed(next, { path: run, isOpened: true, ...(effect ? { effect } : {}) });
    for (const key of action.do === 'camera' ? ['to'] : ['on', 'path']) if (next[key] !== undefined) next[key] = onTarget(next[key], on);
    if (Array.isArray(action.then)) next.then = action.then.filter(isObject).flatMap((item, i) => this.given(item, on, run, effect && [...effect, 'then', i]));
    return [next];
  }
}

const hasRun = (actions: Json | undefined): boolean => Array.isArray(actions) && actions.some((action) => isObject(action) && (action.do === 'run' || hasRun(action.then)));

/** The diagram without a `run`; the same object when it has none. */
export function openActions(diagram: JsonObject, context: ActionContext, places: ActionPlaces): JsonObject {
  const opened = new Map<JsonObject, JsonObject>();
  for (const { steps } of stepGroups(diagram)) {
    if (!steps.some(({ step }) => hasRun(step.actions))) continue;
    const opener = new Opener(context, places);
    for (const { step, path } of steps) if (Array.isArray(step.actions)) opened.set(step, { ...step, actions: opener.list(step.actions, [...path, 'actions']) });
  }
  if (opened.size === 0) return diagram;
  const inList = (list: Json | undefined, make: (item: JsonObject) => JsonObject): Json[] => (Array.isArray(list) ? list.map((item) => (isObject(item) ? make(item) : item)) : []);
  const step = (item: JsonObject): JsonObject => opened.get(item) ?? item;
  const withSteps = (owner: JsonObject): JsonObject => (Array.isArray(owner.steps) ? { ...owner, steps: inList(owner.steps, step) } : owner);
  return {
    ...diagram,
    ...(isObject(diagram.animate) ? { animate: withSteps(diagram.animate) } : {}),
    ...(Array.isArray(diagram.scenarios) ? { scenarios: inList(diagram.scenarios, withSteps) } : {}),
    ...(Array.isArray(diagram.taps) ? { taps: inList(diagram.taps, step) } : {}),
  };
}
