import { formatDuration } from '../duration.js';
import { sceneTexts } from '../../i18n/scene.js';
import { suggest } from '../../suggest.js';
import { problem, type LookProblem } from '../look/rules.js';
import { isBetween } from '../look/table.js';

/* The small checks that the rules of the movement and of the data share. */

export type Fields = Readonly<Record<string, unknown>>;
export type Check = (value: unknown) => string | undefined;
export type Checks = Readonly<Record<string, Check>>;

export const isFields = (v: unknown): v is Fields => typeof v === 'object' && v !== null && !Array.isArray(v);
export const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

export const whole = (key: string, min: number, max: number): Check => (v) => (Number.isInteger(v) && isBetween(min, max, v) ? undefined : sceneTexts().whole(key, min, max));
/** A time of an action: `word` is its name in the text of a diagram. */
export const time = (word: string, key: string, min: number, max: number): Check => (v) => (Number.isInteger(v) && isBetween(min, max, v) ? undefined : sceneTexts().time(word, key, formatDuration(min), formatDuration(max)));
export const text = (key: string): Check => (v) => (isText(v) ? undefined : sceneTexts().text(key));
/** A text that may be empty. */
export const anyText = (key: string): Check => (v) => (typeof v === 'string' ? undefined : sceneTexts().text(key));
export const yesNo = (key: string): Check => (v) => (typeof v === 'boolean' ? undefined : sceneTexts().yesNo(key));
export const amount = (key: string): Check => (v) => (typeof v === 'number' && Number.isFinite(v) ? undefined : sceneTexts().data.number(key));

/** The problems of an object whose fields are all known; `required` are the ones that it must have. */
export function fieldProblems(found: Fields, checks: Checks, required: readonly string[] = []): LookProblem[] {
  const missing = required.filter((key) => found[key] === undefined);
  return [
    ...missing.flatMap((key) => problem([key], checks[key]?.(undefined))),
    ...Object.entries(found).flatMap(([key, value]) =>
      value === undefined ? [] : problem([key], Object.hasOwn(checks, key) ? checks[key]?.(value) : sceneTexts().unknownKey(key, suggest(key, Object.keys(checks)))),
    ),
  ];
}

export const within = (at: LookProblem['path'], problems: readonly LookProblem[]): LookProblem[] => problems.map(({ path, message }) => ({ path: [...at, ...path], message }));

/** The items of a list whose name another one before them has. */
export function repeated(names: readonly unknown[], at: (index: number) => LookProblem['path'], message: (name: string) => string): LookProblem[] {
  const seen = new Set<unknown>();
  return names.flatMap((name, i) => {
    if (typeof name !== 'string') return [];
    const again = seen.has(name);
    seen.add(name);
    return again ? problem(at(i), message(name)) : [];
  });
}
