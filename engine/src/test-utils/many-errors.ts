import { analyze } from '../analysis/analyze.js';
import { declaredIn } from '../analysis/declared.js';
import { indentOf } from '../analysis/lines.js';
import { parseOak } from '../dsl/index.js';
import { formatOfHead, tokenize } from '../dsl/lexer.js';
import { isTooNew } from '../dsl/look.js';
import { breakText, type Random } from './broken-texts.js';

/* A good file with an error in each of some lines that have nothing to do with each other: no one of them may hide another. */

export interface ManyErrors {
  text: string;
  /** The lines with an error, counted from 1. */
  lines: number[];
}

const TRIES_MAX = 60;

/** The lines that an analysis marks as wrong. */
const markedIn = (text: string): Set<number> => new Set(analyze(text).problems.flatMap(({ line, isNotice }) => (isNotice ? [] : [line])));

const withLines = (lines: readonly string[], broken: ReadonlyMap<number, string>): string => lines.map((line, at) => broken.get(at) ?? line).join('\n');

const wordsIn = (raw: string): string[] => raw.match(/[\w-]+/g) ?? [];

/** The names of the file that a line has, and the words that it only has when it is broken: an error with one of them can come from another line that has it too. */
function namesOf(raw: string, broken: string, ids: ReadonlySet<string>): string[] {
  const own = wordsIn(raw);
  return [...own.filter((word) => ids.has(word)), ...wordsIn(broken).filter((word) => !own.includes(word))];
}

/** Breaks some lines, each one so that alone it is told on its own line. */
export function manyErrors(text: string, count: number, random: Random): ManyErrors | undefined {
  const lines = text.split('\n');
  const ids = new Set(declaredIn(parseOak(text).data));
  const broken = new Map<number, string>();
  const names = new Set<string>();
  for (let tries = 0; tries < TRIES_MAX && broken.size < count; tries++) {
    const at = random(lines.length);
    const raw = lines[at] ?? '';
    const line = breakText(raw, { random, others: [text] }).text;
    const own = namesOf(raw, line, ids);
    // The space at the start of a line only says something with the lines around, and nobody knows what those of a file for a newer program say.
    if (broken.has(at) || indentOf(line) !== indentOf(raw) || line.includes('\n') || own.some((name) => names.has(name)) || isTooNew(formatOfHead(tokenize(line).tokens))) continue;
    if (!markedIn(withLines(lines, new Map([[at, line]]))).has(at + 1)) continue;
    broken.set(at, line);
    for (const name of own) names.add(name);
  }
  return broken.size < count ? undefined : { text: withLines(lines, broken), lines: [...broken.keys()].map((at) => at + 1).sort((a, b) => a - b) };
}

/** Those of the lines with an error that the analysis does not mark. */
export function hiddenLines({ text, lines }: ManyErrors): number[] {
  const marked = markedIn(text);
  return lines.filter((line) => !marked.has(line));
}
