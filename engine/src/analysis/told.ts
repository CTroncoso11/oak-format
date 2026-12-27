import { LineIndex } from '../source-map.js';
import { newEffort, type Effort } from './effort.js';
import { findIn, type Found } from './found.js';
import { problemsOf } from './problems.js';
import { eolOf, namesIn, type ReadText } from './reading.js';
import { standInsOf, type StandIn } from './stand-ins.js';
import { trialOf, type Guesses } from './trial.js';
import type { Fix, Problem } from './types.js';

/** The problems of a piece of a text, with all their fixes. */
function guessesIn(text: string, isWhole: boolean): Guesses {
  const { read, found } = findIn(text, 'oak', isWhole);
  // A piece of a text does not have the names of the rest.
  const issues = found.issues.filter(({ isName }) => !isName);
  return { read, problems: problemsOf(read, { ...found, issues }, { isGood: () => true }) };
}

/** A page, its type, its scene, a step and an action: more than those are not one inside another in a file. */
const HIDDEN_ROUNDS = 5;

const isHidden = (standIns: readonly StandIn[], line: number): boolean => standIns.some((standIn) => line - 1 > standIn.line && line - 1 <= standIn.last);

/** The problems of the lines that others hide, with their places in the text as it is. */
function hiddenIn(read: ReadText, standIns: readonly StandIn[], given: ReadonlySet<string>, effort: Effort, rounds: number): Problem[] {
  const lines = [...read.lines];
  for (const { line, raw } of standIns) lines[line] = raw;
  const names = standIns.flatMap(({ line }) => namesIn(read.lines[line] ?? ''));
  const text = lines.join(eolOf(read.text));
  const problems = toldIn(findIn(text, 'oak'), new Set([...given, ...names]), effort, rounds - 1);
  const index = new LineIndex(text);
  const own = (offset: number): number => {
    const { line, col } = index.range(offset, 0);
    // What goes on a line that is not in the text has no place in it.
    return standIns.some((standIn) => standIn.line === line - 1) ? NaN : read.index.offsetOf(line - 1, col - 1);
  };
  const ownFix = (fix: Fix): Fix => ({ ...fix, edits: fix.edits.map(({ from, to, insert }) => ({ from: own(from), to: own(to), insert })) });
  return problems.flatMap((problem) => (isHidden(standIns, problem.line) ? [{ ...problem, fixes: problem.fixes.map(ownFix).filter(({ edits }) => edits.every(({ from, to }) => from <= to)) }] : []));
}

/** All the problems of a text that was read. */
export function toldIn(whole: Found, given: ReadonlySet<string> = new Set(), effort = newEffort(), rounds = HIDDEN_ROUNDS): Problem[] {
  const { read, found } = whole;
  const standIns = rounds === 0 ? [] : standInsOf(whole, effort);
  // Without a line that goes away, those after it are where they are: what is said of that stays.
  const holders = standIns.filter(({ raw }) => raw !== '');
  const problems = problemsOf(read, found, { isGood: trialOf(read, guessesIn), effort, isTold: (line) => !isHidden(holders, line), given });
  if (standIns.length === 0) return problems;
  const hidden = hiddenIn(read, standIns, given, effort, rounds);
  const again = new Set(hidden.map(({ line }) => line));
  return [...problems.filter(({ line }) => !again.has(line)), ...hidden].sort((a, b) => a.line - b.line || a.col - b.col);
}
