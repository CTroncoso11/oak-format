import type { Action, ValueAction } from '../scene/data.js';
import { walkJsonActions, type ActionPath } from '../scene/walk.js';
import { actionProblems } from '../scene/rules.js';
import { isObject, type JsonObject } from '../model.js';
import { isCells } from './cells.js';
import { isPrivateName } from './private.js';
import { seenProblems, type CaseData, type DataPlace } from './scenario-rules.js';
import type { Cell } from './types.js';

/* The data of a case, as they are written in its diagram. */

type Fields = Readonly<Record<string, unknown>>;

const isPlace = (place: unknown): place is DataPlace => seenProblems({ place }).length === 0;

/** What is well written of the data of a case and of where they are seen; a place without its datum is left out. */
export function caseDataIn({ data, seen }: Fields): CaseData {
  if (!isCells(data) || Object.keys(data).length === 0) return {};
  const places = isObject(seen) ? Object.entries(seen).flatMap(([name, place]) => (Object.hasOwn(data, name) && isPlace(place) ? [[name, place] as const] : [])) : [];
  return { data, ...(places.length > 0 ? { seen: Object.fromEntries(places) } : {}) };
}

/** A case as what a drawing plays: its steps once, with its data. */
export const caseAnimate = <S>({ steps, data, seen }: { steps: S } & CaseData): { preset: 'scene'; loop: false; steps: S } & CaseData => ({
  preset: 'scene',
  loop: false,
  steps,
  ...(data ? { data } : {}),
  ...(seen ? { seen } : {}),
});

/** An action `value` of a case. */
export interface DatumChange {
  /** The step, from 0, and the place of the action in it. */
  step: number;
  path: ActionPath;
  to: Cell;
}

export interface CaseDatum {
  name: string;
  /** What it is when the case starts. */
  value: Cell;
  /** Missing when it is only in the note of the case. */
  place?: DataPlace;
  /** The drawing hides its value. */
  isPrivate: boolean;
  /** In the order of the file. */
  changes: readonly DatumChange[];
}

const isValue = (action: JsonObject): action is JsonObject & Pick<ValueAction, 'data' | 'to'> => action.do === ('value' satisfies Action['do']) && actionProblems(action).length === 0;

/** The data of a scenario of a diagram, in the order of the file; an empty list when it has none or does not exist. */
export function dataIn(diagram: { scenarios?: unknown }, scenarioId: string): CaseDatum[] {
  const { scenarios } = diagram;
  const found: unknown = Array.isArray(scenarios) ? scenarios.find((scenario) => isObject(scenario) && scenario.id === scenarioId) : undefined;
  if (!isObject(found)) return [];
  const { data = {}, seen = {} } = caseDataIn(found);
  const steps = Array.isArray(found.steps) ? found.steps : [];
  const changes = steps.flatMap((step, i) => (isObject(step) ? walkJsonActions(step).flatMap(({ action, path }) => (isValue(action) ? [{ name: action.data, step: i, path, to: action.to }] : [])) : []));
  return Object.entries(data).map(([name, value]) => {
    const place = Object.hasOwn(seen, name) ? seen[name] : undefined;
    return { name, value, ...(place ? { place } : {}), isPrivate: isPrivateName(name), changes: changes.flatMap(({ name: changed, ...change }) => (changed === name ? [change] : [])) };
  });
}
