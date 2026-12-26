import { lookElements } from '../look/elements.js';
import { isObject, type Json, type JsonObject } from '../model.js';
import { stepsWithActions } from '../scene/groups.js';
import { messagesIn } from '../scene/messages.js';
import { walkJsonActions } from '../scene/walk.js';

/* Where a diagram names its datasets and its bodies. */

/** A field that names something, with the object that has it. */
export interface NameUse {
  owner: JsonObject;
  key: string;
  path: (string | number)[];
  /** The kind of the chart that reads it. */
  chart?: string;
}

const isRowAction = (action: JsonObject): boolean => action.do === 'insert' || action.do === 'update' || action.do === 'delete' || action.do === 'select';

const queryIn = (owner: JsonObject, path: NameUse['path'], chart?: Json): NameUse[] =>
  isObject(owner.data) ? [{ owner: owner.data, key: 'from', path: [...path, 'data', 'from'], ...(typeof chart === 'string' ? { chart } : {}) }] : [];

/** The `steps` of a query are columns, but for a funnel with `by`: there they are values of that column. */
export const hasColumnSteps = ({ owner, chart }: Pick<NameUse, 'owner' | 'chart'>): boolean => chart !== 'funnel' || owner.by === undefined;

export function tableUses(diagram: JsonObject): NameUse[] {
  const { type, heat } = diagram;
  return [
    ...lookElements(diagram).flatMap(({ role, element, path }): NameUse[] => {
      const isBox = (role === 'node' && type === 'architecture') || role === 'shape';
      return [...(isBox && element.table !== undefined ? [{ owner: element, key: 'table', path: [...path, 'table'] }] : []), ...(role === 'shape' && element.kind === 'chart' ? queryIn(element, path, element.chart) : [])];
    }),
    ...(type === 'chart' || type === 'sankey' ? queryIn(diagram, [], diagram.kind) : []),
    ...(isObject(heat) ? [{ owner: heat, key: 'data', path: ['heat', 'data'] }] : []),
    ...stepsWithActions(diagram).flatMap(({ step }) => walkJsonActions(step).flatMap(({ action }): NameUse[] => (isRowAction(action) ? [{ owner: action, key: 'data', path: [] }] : []))),
  ];
}

/** In connections, messages and the rows of the boxes; those of the packets are in their definitions. */
export function bodyUses(diagram: JsonObject): NameUse[] {
  const { type } = diagram;
  const holders = [
    ...lookElements(diagram).flatMap(({ role, element, path }) => {
      if (role === 'edge') return [{ element, path }];
      const { endpoints } = element;
      return role === 'node' && type === 'architecture' && Array.isArray(endpoints) ? endpoints.flatMap((row, i) => (isObject(row) ? [{ element: row, path: [...path, 'endpoints', i] }] : [])) : [];
    }),
    ...(type === 'sequence' ? messagesIn(diagram) : []),
  ];
  return holders.flatMap(({ element, path }) => (element.body === undefined ? [] : [{ owner: element, key: 'body', path: [...path, 'body'] }]));
}

const namesOf = (uses: readonly NameUse[]): Set<Json | undefined> => new Set(uses.map(({ owner, key }) => owner[key]));

export const tablesUsed = (diagram: JsonObject): Set<Json | undefined> => namesOf(tableUses(diagram));
export const bodiesUsed = (diagram: JsonObject, packets: readonly JsonObject[]): Set<Json | undefined> => new Set([...namesOf(bodyUses(diagram)), ...packets.map(({ body }) => body)]);
