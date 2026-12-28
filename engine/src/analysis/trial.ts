import type { Span } from '../dsl/context.js';
import { tokenize } from '../dsl/lexer.js';
import { definitionWords } from '../dsl/look.js';
import { FORMAT_MAX } from '../model/look/rules.js';
import { withoutSuggestion } from '../near.js';
import { declaredIn, idsIn } from './declared.js';
import { headOf, holdersOf, indentOf, lastInside } from './lines.js';
import { namesIn, type ReadText } from './reading.js';
import type { Fix, Problem } from './types.js';

/* A fix is a guess, so it is tried before it is shown: only its statement is read again, because the whole text would take too long at each letter. */

/** A bigger statement, as a page is, is tried with only the lines that hold the wrong one and those inside it. */
const STATEMENT_MAX = 60;

const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);

interface Definition {
  text: string;
  numbers: number[];
}

/** The definitions of a file, each one with all its lines. */
function definitionsOf(lines: readonly string[]): Definition[] {
  const words = definitionWords(FORMAT_MAX);
  return lines.flatMap((raw, at) => {
    if (indentOf(raw) !== 0 || !words.includes(tokenize(raw).tokens[0]?.value ?? '')) return [];
    const last = lastInside(lines, at);
    return [{ text: lines.slice(at, last + 1).join('\n'), numbers: range(at, last) }];
  });
}

/** Where a fix takes its new name from. */
const namedBy = ({ edits }: Fix, definitions: readonly Definition[]): number[] => {
  const names = edits.flatMap(({ insert }) => insert.match(/[\w-]+/g) ?? []);
  return definitions.flatMap(({ text, numbers }) => (names.some((name) => text.includes(name)) ? numbers : []));
};

/** The lines that say what one line means. */
function around(lines: readonly string[], head: number, line: number): number[] {
  if (line <= head) return [line];
  const holders = holdersOf(lines, line).filter((holder) => holder > head);
  const top = holders[0] ?? line;
  const end = lastInside(lines, top, STATEMENT_MAX);
  if (end - top < STATEMENT_MAX) return [head, ...range(top, Math.max(end, line))];
  return [head, ...holders, ...range(line, lastInside(lines, line, STATEMENT_MAX))];
}

/** A text read on its own, and what is wrong there with all that could put it right. */
export interface Guesses {
  read: ReadText;
  problems: Problem[];
}

/** A fix can leave another problem on its line if something puts that one right too; what that something leaves is not looked at. */
const DEPTH = 1;

/** A problem that a fix would put right. `needed` are the names that other lines use and that its line was going to give. */
export interface Tried extends Span {
  message: string;
  isNotice?: true;
}

export type IsGood = (problem: Tried, fix: Fix, needed?: ReadonlySet<string>) => boolean;

/** Says if a fix leaves its line without that problem and without another one that nothing puts right. */
export function trialOf(read: ReadText, guessesIn: (text: string, isWhole: boolean) => Guesses, depth = DEPTH): IsGood {
  const { lines, index, isWhole } = read;
  const head = headOf(lines);
  let ids: Set<string> | undefined;
  let definitions: Definition[] | undefined;

  return ({ line, message }, fix, needed) => {
    const at = line - 1;
    const raw = lines[at] ?? '';
    const start = index.offsetOf(at, 0);
    const isInLine = fix.edits.every(({ from, to, insert }) => from >= start && to <= start + raw.length && !insert.includes('\n'));
    if (read.format === 'json' || !isInLine) return true;

    const numbers = [...new Set([...around(lines, head, at), ...namedBy(fix, (definitions ??= definitionsOf(lines)))])].sort((a, b) => a - b);
    const place = numbers.indexOf(at);
    const statement = numbers.map((number) => lines[number] ?? '');
    const fixed = [...fix.edits].sort((a, b) => b.from - a.from).reduce((now, { from, to, insert }) => now.slice(0, from - start) + insert + now.slice(to - start), raw);
    const before = guessesIn(statement.join('\n'), isWhole);
    const after = guessesIn(statement.map((other, i) => (i === place ? fixed : other)).join('\n'), isWhole);
    const inPlace = ({ problems }: Guesses): Problem[] => problems.filter((problem) => problem.line === place + 1);
    const wanted = withoutSuggestion(message);
    const times = (guesses: Guesses): number => inPlace(guesses).filter((problem) => withoutSuggestion(problem.message) === wanted).length;
    if (fixed === raw || (times(after) > 0 && times(after) >= times(before))) return false;

    const old = idsIn(before.read.data);
    for (const id of idsIn(after.read.data)) {
      const same = old.indexOf(id);
      if (same >= 0) old.splice(same, 1);
      else if ((ids ??= new Set(idsIn(read.data))).has(id)) return false;
    }
    const given = needed && needed.size > 0 ? new Set(declaredIn(after.read.data)) : undefined;
    if (given && namesIn(raw).some((name) => needed?.has(name) && !given.has(name))) return false;

    const said = new Set(inPlace(before).map((problem) => problem.message));
    const isNext = depth === 0 ? () => true : trialOf(after.read, guessesIn, depth - 1);
    return inPlace(after).every((problem) => problem.isNotice || said.has(problem.message) || problem.fixes.some((next) => isNext(problem, next)));
  };
}
