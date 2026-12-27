import { DRAW_LANGS } from '../../model/kinds.js';
import { definitionsIn } from '../../model/look/definitions.js';
import { isObject, type JsonObject } from '../../model/model.js';
import type { Action, Tap } from '../../model/scene/data.js';
import { walkActions } from '../../model/scene/walk.js';
import { caseDataIn } from '../../model/data/case-data.js';
import { TAP_HINTS } from '../../model/data/types.js';
import { AnimateSchema, type AnimateSpec, type AnimateStep } from '../../motion/types.js';
import type { ScenarioSteps } from '../scenario.js';
import { nodesIn } from './boxes-in.js';
import { CONTENT_MAKERS, type ContentMaker } from './makers.js';
import type { StartData, StartMetric } from './types.js';

/* What a diagram with `format 3` gives to its scene. What is badly written is left out: `readDiagram` is who refuses it. */

export type DiagramScenario = ScenarioSteps & { id: string; title?: string };

const objects = (list: unknown): JsonObject[] => (Array.isArray(list) ? list.filter(isObject) : []);
function stepsOf(steps: unknown): readonly AnimateStep[] {
  const read = AnimateSchema.safeParse({ steps });
  return read.success ? (read.data.steps ?? []) : [];
}

/** The `animate` of a diagram, empty when it has none that is right. It has data only when they are those of one of its cases, which plays as its animation (`asCase`). */
export function animateIn(diagram: JsonObject): AnimateSpec {
  const read = AnimateSchema.safeParse(diagram.animate);
  if (!read.success) return {};
  const { data, seen, ...animate } = read.data;
  const own = caseDataIn({ data, seen });
  const written = JSON.stringify(own);
  const isCase = own.data !== undefined && objects(diagram.scenarios).some((scenario) => JSON.stringify(caseDataIn(scenario)) === written);
  return isCase ? { ...animate, ...own } : animate;
}

export const tapsIn = (diagram: JsonObject): Tap[] =>
  objects(diagram.taps).flatMap(({ on, hint, actions }) => {
    const read = stepsOf([{ actions }])[0]?.actions ?? [];
    const known = TAP_HINTS.find((name) => name === hint);
    return typeof on === 'string' && read.length > 0 ? [{ on, ...(known ? { hint: known } : {}), actions: [...read] }] : [];
  });

export const scenariosIn = (diagram: JsonObject): DiagramScenario[] =>
  objects(diagram.scenarios).flatMap((scenario) => {
    const { id, title, expect } = scenario;
    const read = stepsOf(scenario.steps);
    if (typeof id !== 'string' || read.length === 0) return [];
    return [{ id, ...(typeof title === 'string' ? { title } : {}), ...(typeof expect === 'string' || typeof expect === 'number' ? { expect } : {}), ...caseDataIn(scenario), steps: read }];
  });

const metricsIn = (diagram: JsonObject): StartMetric[] =>
  nodesIn(diagram).flatMap(({ id, meter, value }) => (typeof id === 'string' && typeof meter === 'string' && typeof value === 'number' ? [{ piece: id, name: meter, value }] : []));

const writes = (actions: readonly Action[] | undefined): boolean => walkActions(actions).some(({ action }) => action.do === 'count' || action.do === 'write');

/** Undefined for a diagram without data and without texts that change. */
export function startDataOf(diagram: JsonObject, steps: readonly Pick<AnimateStep, 'actions'>[], makers: readonly ContentMaker[] = CONTENT_MAKERS): StartData | undefined {
  const sets = new Map(Object.entries(definitionsIn(diagram).datasets ?? {}));
  const [metrics, sources] = [metricsIn(diagram), makers.flatMap((make) => make(diagram))];
  const isWritten = steps.some(({ actions }) => writes(actions));
  if (sets.size === 0 && metrics.length === 0 && sources.length === 0 && !isWritten) return undefined;
  const lang = DRAW_LANGS.find((known) => known === diagram.lang);
  return {
    ...(lang ? { lang } : {}),
    ...(sets.size > 0 ? { sets } : {}),
    ...(metrics.length > 0 ? { metrics } : {}),
    ...(sources.length > 0 ? { sources } : {}),
    ...(isWritten ? { writes: true } : {}),
  };
}
