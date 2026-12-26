import { lookTexts } from '../../i18n/look.js';
import { sceneTexts } from '../../i18n/scene.js';
import { isLookName, problem, type LookProblem } from '../look/rules.js';
import { words } from '../look/table.js';
import { fieldProblems, isFields, text, type Check } from '../scene/checks.js';
import { BODY_FORMATS, DATA_LIMITS } from './types.js';

/** The name of a body, where something uses it. */
export const bodyName: Check = (v) => (typeof v === 'string' && isLookName(v) ? undefined : lookTexts().badName(typeof v === 'string' ? v : ''));

/** No character of a text takes more than three bytes per unit, so a short one is not measured. */
const isTooBig = (body: string): boolean => body.length * 3 > DATA_LIMITS.bodyBytes && new TextEncoder().encode(body).length > DATA_LIMITS.bodyBytes;

const bodyText: Check = (v) => (typeof v !== 'string' ? sceneTexts().text('text') : isTooBig(v) ? sceneTexts().data.bodyTooBig(DATA_LIMITS.bodyBytes / 1024) : undefined);

export function bodyProblems(name: string, value: unknown): LookProblem[] {
  if (!isLookName(name)) return problem([], lookTexts().badName(name));
  if (!isFields(value)) return problem([], sceneTexts().notObject('body'));
  return fieldProblems(value, { format: words('format', BODY_FORMATS), type: text('type'), title: text('title'), text: bodyText }, ['format', 'text']);
}
