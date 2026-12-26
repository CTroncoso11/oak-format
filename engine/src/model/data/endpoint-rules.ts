import { lookTexts } from '../../i18n/look.js';
import { sceneTexts } from '../../i18n/scene.js';
import { isLookName, problem, type LookProblem } from '../look/rules.js';
import { words } from '../look/table.js';
import { fieldProblems, isFields, repeated, text, whole, within, type Checks } from '../scene/checks.js';
import { bodyName } from './body-rules.js';
import { DATA_LIMITS, HTTP_METHODS } from './types.js';

const ENDPOINT: Checks = {
  id: (v) => (typeof v === 'string' && isLookName(v) ? undefined : lookTexts().badName(typeof v === 'string' ? v : '')),
  method: words('method', HTTP_METHODS),
  path: text('path'),
  status: whole('status', 100, 599),
  body: bodyName,
  note: text('note'),
};

export const endpointProblems = (endpoint: unknown): LookProblem[] =>
  isFields(endpoint) ? fieldProblems(endpoint, ENDPOINT, ['id', 'method', 'path']) : problem([], sceneTexts().notObject('endpoints'));

/** The rows of a box; the paths start at the list. */
export function endpointListProblems(endpoints: unknown): LookProblem[] {
  if (!Array.isArray(endpoints)) return problem([], sceneTexts().data.endpoints(DATA_LIMITS.endpoints));
  return [
    ...(endpoints.length > DATA_LIMITS.endpoints ? problem([DATA_LIMITS.endpoints], sceneTexts().data.endpoints(DATA_LIMITS.endpoints)) : []),
    ...endpoints.flatMap((endpoint, i) => within([i], endpointProblems(endpoint))),
    ...repeated(endpoints.map((endpoint) => (isFields(endpoint) ? endpoint.id : undefined)), (i) => [i, 'id'], sceneTexts().data.repeatedEndpoint),
  ];
}
