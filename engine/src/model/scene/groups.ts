import { isObject, type JsonObject } from '../model.js';

type Path = (string | number)[];

export interface PlacedStep {
  step: JsonObject;
  path: Path;
}

/** Steps that play together: those of `animate`, those of a scenario, or the only one of a tap. */
export interface StepGroup {
  kind: 'animate' | 'scenario' | 'tap';
  owner: JsonObject;
  path: Path;
  steps: PlacedStep[];
}

const stepsAt = (owner: JsonObject, path: Path): PlacedStep[] =>
  Array.isArray(owner.steps) ? owner.steps.flatMap((step, i) => (isObject(step) ? [{ step, path: [...path, 'steps', i] }] : [])) : [];

export function stepGroups(diagram: JsonObject): StepGroup[] {
  const itemsAt = (key: 'scenarios' | 'taps'): { owner: JsonObject; path: Path }[] => {
    const list = diagram[key];
    return Array.isArray(list) ? list.flatMap((owner, i) => (isObject(owner) ? [{ owner, path: [key, i] }] : [])) : [];
  };
  const { animate } = diagram;
  return [
    ...(isObject(animate) ? [{ kind: 'animate' as const, owner: animate, path: ['animate'], steps: stepsAt(animate, ['animate']) }] : []),
    ...itemsAt('scenarios').map(({ owner, path }) => ({ kind: 'scenario' as const, owner, path, steps: stepsAt(owner, path) })),
    ...itemsAt('taps').map(({ owner, path }) => ({ kind: 'tap' as const, owner, path, steps: [{ step: owner, path }] })),
  ];
}

/** Everything that has a list of `actions`. */
export const stepsWithActions = (diagram: JsonObject): PlacedStep[] => stepGroups(diagram).flatMap(({ steps }) => steps);
