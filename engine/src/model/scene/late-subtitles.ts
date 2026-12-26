import type { JsonObject } from '../model.js';
import { stepsWithActions } from './groups.js';
import { walkJsonActions } from './walk.js';

const known = new WeakMap<JsonObject, ReadonlySet<string>>();

/** The pieces that get a subtitle while the diagram plays: their boxes keep room for it. */
export function lateSubtitles(diagram: JsonObject): ReadonlySet<string> {
  const found = known.get(diagram) ?? new Set(stepsWithActions(diagram).flatMap(({ step }) => walkJsonActions(step).flatMap(({ action }) => (action.do === 'write' && action.part !== 'title' && typeof action.on === 'string' ? [action.on] : []))));
  known.set(diagram, found);
  return found;
}
