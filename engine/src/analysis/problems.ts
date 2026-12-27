import type { Span } from '../dsl/context.js';
import { dslTexts } from '../i18n/dsl.js';
import { isLookName } from '../model/look/rules.js';
import { isObject, type JsonObject } from '../model/model.js';
import { pathText } from '../path-text.js';
import { valueAt, without, wrongPart } from './drawable.js';
import { fixerOf } from './fixes.js';
import { formatNeeded } from './made.js';
import { headOf } from './lines.js';
import { definitionAt, issuesIn, type DataIssue, type DataIssues, type Path } from './issues.js';
import { suggestedIn } from '../near.js';
import { namesIn, type ReadText } from './reading.js';
import type { Effort } from './effort.js';
import type { IsGood } from './trial.js';
import type { Fix, Problem } from './types.js';

/** Something wrong with its place, before its fixes are looked for. */
interface Found {
  problem: Problem;
  /** Joined, to know what is said twice. */
  field: string;
  /** What the text says there, without quotes. */
  name?: string;
  /** What the data say; an error of the text already has its fixes. */
  issue?: DataIssue;
  /** What the file lacks says nothing about the word that needs it, which can be wrong too. */
  isApart?: true;
}

const nameOf = (path: Path): string => path.join('.');

/* ---------- what is not said ---------- */

/** The names that a line with an error was going to declare: who uses them is right. The first line of a file only says how to read it. */
function halfDeclared({ errors, lines }: ReadText): Set<string> {
  const head = headOf(lines) + 1;
  return new Set([...new Set(errors.map(({ line }) => line))].flatMap((line) => (line === head ? [] : namesIn(lines[line - 1] ?? ''))));
}

/** With a broken definition the names are not looked at. Without its wrong part they are, and only what used one that is gone stays unsaid. */
function namesWithout(data: JsonObject, issues: readonly DataIssue[]): { issues: DataIssue[]; gone: string[] } {
  const broken = issues.flatMap(({ path }) => {
    const definition = definitionAt(path);
    return definition ? [{ definition, part: wrongPart(data, path) ?? definition }] : [];
  });
  const lighter = without(data, broken.map(({ part }) => part));
  const light = issuesIn(lighter);
  const rest = light.hasNames ? lighter : without(data, broken.map(({ definition }) => definition));
  const found = light.hasNames ? light : issuesIn(rest);
  return {
    issues: found.issues.filter(({ isNotice }) => isNotice),
    gone: broken.flatMap(({ definition }) => (valueAt(rest, definition) === undefined ? [String(definition.at(-1)).replace(/^\./, '')] : [])),
  };
}

/** The rows of a dataset are measured with its columns, so they say nothing when those are wrong. */
function isRowOfWrong(field: string, errors: ReadText['errors']): boolean {
  const table = /^(.*\bdatasets\..+)\.rows\.\d+/.exec(field)?.[1];
  return table !== undefined && errors.some(({ path }) => path === `${table}.columns`);
}

/* ---------- each problem once ---------- */

/** The same, told as something that stops the drawing. */
function asError(found: Found): Found {
  const { isNotice: _, ...problem } = found.problem;
  return { ...found, problem };
}

/** What stops the drawing, or has a word to write instead, says more than what does not. */
function joined(a: Found, b: Found): Found {
  const isBetter = a.problem.fixes.length === 0 && suggestedIn(a.problem.message) === undefined && suggestedIn(b.problem.message) !== undefined;
  const best = isBetter ? b : a;
  return a.problem.isNotice && b.problem.isNotice ? best : asError(best);
}

const placeOf = ({ line, col, endCol }: Span): string => `${line}:${col}:${endCol}`;

/** One for each field and one for each place, in the order of the text. The first ones win. */
function once(all: readonly Found[]): Found[] {
  const kept: Found[] = [];
  const seen = new Map<string, number>();
  for (const found of all) {
    const keys = found.isApart ? [] : [placeOf(found.problem), ...(found.field === '' ? [] : [found.field])];
    const at = keys.map((key) => seen.get(key)).find((index) => index !== undefined);
    const before = at === undefined ? undefined : kept[at];
    if (at !== undefined && before) kept[at] = joined(before, found);
    else kept.push(found);
    for (const key of keys) seen.set(key, at ?? kept.length - 1);
  }
  return kept.sort((a, b) => a.problem.line - b.problem.line || a.problem.col - b.problem.col);
}

/** One number in the first line puts right all that needs it, so only the first one says it; and none when the line already lacks its number. */
function withOneFormat(all: readonly Found[]): Found[] {
  const isNumberMissing = all.some(({ problem }) => problem.message === dslTexts().look.missingFormat);
  const first = all.find(({ problem }) => formatNeeded(problem.message) !== undefined);
  if (!first) return [...all];
  // Without its format a file takes no names of colours, and the schema tells each one.
  const isSame = ({ problem, name = '' }: Found): boolean => formatNeeded(problem.message) !== undefined || (problem.message === dslTexts().spec.freeColor && isLookName(name));
  const isStopped = all.some((found) => isSame(found) && !found.problem.isNotice);
  return all.flatMap((found) => {
    if (found === first && !isNumberMissing) return [isStopped ? asError(found) : found];
    return isSame(found) ? [] : [found];
  });
}

/** Two fixes that write the same are one. */
function different(fixes: readonly Fix[]): Fix[] {
  const seen = new Set<string>();
  return fixes.filter(({ edits }) => {
    const key = JSON.stringify(edits);
    return !seen.has(key) && seen.add(key);
  });
}

/* ---------- all of them ---------- */

export interface Told {
  isGood: IsGood;
  /** Without it, all the problems get their fixes. */
  effort?: Effort;
  /** The lines that say their problems; all of them without it. */
  isTold?: (line: number) => boolean;
  /** The names that lines which are not there now were going to give. */
  given?: Iterable<string>;
}

/** All the problems of a text; `found` are those of its data. */
export function problemsOf(read: ReadText, found: DataIssues, { isGood, effort, isTold = () => true, given = [] }: Told): Problem[] {
  const file = isObject(read.data) ? read.data : undefined;
  const ofText = read.errors.map((error): Found => ({ problem: error, field: error.path, ...(formatNeeded(error.message) === undefined ? {} : { isApart: true }) }));
  const names = file && !found.hasNames ? namesWithout(file, found.issues) : { issues: [], gone: [] };
  const unsaid = new Set([...(read.format === 'oak' ? halfDeclared(read) : []), ...names.gone, ...given]);
  const needed = new Set<string>();
  const ofData = [...found.issues.filter(({ isName }) => isName), ...names.issues, ...found.issues.filter(({ isName }) => !isName)].flatMap((issue): Found[] => {
    const span = read.spanOf(issue.path, issue.message);
    const isMissingName = (issue.isName === true || issue.isNotice === true) && issue.path.at(-1) !== 'id';
    const written = (read.lines[span.line - 1] ?? '').slice(span.col - 1, span.endCol - 1).replace(/^"(.*)"$/, '$1');
    if (isMissingName && unsaid.has(written)) {
      needed.add(written);
      return [];
    }
    const problem: Problem = { ...span, message: issue.message, path: pathText(issue.path), fixes: [], ...(issue.isNotice ? { isNotice: true } : {}) };
    return [{ problem, field: nameOf(issue.path), name: written, issue }];
  });
  const all = withOneFormat(once([...ofText, ...ofData.filter(({ field }) => !isRowOfWrong(field, read.errors))])).filter(({ problem }) => isTold(problem.line));
  const fixer = fixerOf(read, file ?? {}, found.issues);
  return all.map(({ problem, issue }) => {
    if (effort && effort.fixed-- <= 0) return { ...problem, fixes: [] };
    const more = fixer(issue ?? { path: [], message: problem.message }, problem);
    return { ...problem, fixes: different([...problem.fixes, ...more]).filter((fix) => isGood(problem, fix, needed)) };
  });
}
