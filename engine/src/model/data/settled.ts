import type { Definitions } from '../../specs/look.js';
import { lookElements, type LookElement } from '../look/elements.js';
import type { Json, JsonObject } from '../model.js';
import { pieceIndex } from '../scene/targets.js';
import { missingRowOf } from './endpoint-names.js';
import { bodyUses, tableUses } from './uses.js';

/* What a drawing leaves out of the data of a diagram: names that the file does not have. */

export interface SettledElement {
  path: LookElement['path'];
  element: JsonObject;
}

const isKnown = (list: object | undefined, name: Json | undefined): boolean => list !== undefined && typeof name === 'string' && Object.hasOwn(list, name);

/** A connection to a row that its box does not have goes to the box. */
function settledEnds(diagram: JsonObject): SettledElement[] {
  if (diagram.type !== 'architecture') return [];
  const pieces = pieceIndex(diagram);
  return lookElements(diagram).flatMap(({ role, element, path }) => {
    if (role !== 'edge') return [];
    const ends = (['from', 'to'] as const).flatMap((key): [string, Json][] => {
      const lost = missingRowOf(element[key], pieces);
      return lost ? [[key, lost.box]] : [];
    });
    return ends.length > 0 ? [{ path, element: { ...element, ...Object.fromEntries(ends) } }] : [];
  });
}

/** The elements that change, each after the ones before it: two changes of the same element come with both in the second one. */
export function settledData(diagram: JsonObject, { datasets, bodies }: Definitions): SettledElement[] {
  const changed = new Map<string, SettledElement>(settledEnds(diagram).map((item) => [JSON.stringify(item.path), item]));
  const lost = [
    ...bodyUses(diagram).filter(({ owner, key }) => !isKnown(bodies, owner[key])),
    ...tableUses(diagram).filter(({ owner, key }) => key === 'table' && !isKnown(datasets, owner[key])),
  ];
  for (const { owner, key, path } of lost) {
    const at = path.slice(0, -1);
    const id = JSON.stringify(at);
    const { [key]: _lost, ...rest } = changed.get(id)?.element ?? owner;
    changed.set(id, { path: at, element: rest });
  }
  return [...changed.values()].sort((a, b) => a.path.length - b.path.length);
}
