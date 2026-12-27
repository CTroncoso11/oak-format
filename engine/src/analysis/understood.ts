import type { Effort } from './effort.js';
import { findIn } from './found.js';
import { holdersOf, indentOf, isEmpty, lastInside } from './lines.js';

/* How well some lines are understood when another one is in the place of the one that holds them. */

/** So many lines are enough to know what fits. */
export const BEFORE_MAX = 20;
const AFTER_MAX = 40;

/** The first line of the file can be wrong too, and it says how the others are read. */
const HEAD_ROUNDS = 2;

/** Wrong in almost any place, and in the others it is taken as a text: so it says if the held lines are read. Some lines hold none, and only the first one is told then. */
const PROBE = 'zz9 -> [zz9: ]';

export const isWrong = ({ isNotice }: { isNotice?: true }): boolean => !isNotice;

/** How badly the lines are understood: how many are wrong, and how much of them was understood before that. */
export interface Score {
  wrong: number;
  understood: number;
  /** Not even the first word of several lines is right, or anything would be: the line in the place says nothing about them. */
  isLost: boolean;
}

const isBetter = (a: Score, b: Score | undefined): boolean => b === undefined || a.wrong < b.wrong || (a.wrong === b.wrong && a.understood > b.understood);

/** A line, and those that have to be read when something else is in its place. */
export interface Place {
  lines: readonly string[];
  head: number;
  line: number;
  last: number;
}

/** The lines that say what one and those it holds mean. */
function windowOf({ lines, head, line, last }: Place): number[] {
  const from = Math.max(head, line - BEFORE_MAX);
  const to = Math.min(last, line + AFTER_MAX);
  const near = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  return [...new Set([head, ...holdersOf(lines, from), ...near])].filter((at) => at >= head).sort((a, b) => a - b);
}

type Scorer = (raw: string, isOwn?: boolean) => Score | undefined;

/** Says how well the lines are understood with another one in the place; nothing when they are not read. The line itself can be wrong only if it is `own`. */
export function scorerOf(place: Place, effort: Effort): Scorer {
  const numbers = windowOf(place);
  const at = numbers.indexOf(place.line);
  const texts = numbers.map((number) => place.lines[number] ?? '');
  const held = texts.slice(at + 1).filter((raw) => !isEmpty(raw)).map(indentOf);
  texts.push(' '.repeat(Math.min(...held)) + PROBE);
  return (raw, isOwn = false) => {
    if (effort.readings-- <= 0) return undefined;
    const { read, found } = findIn(texts.map((other, i) => (i === at ? raw : other)).join('\n'), 'oak', false, HEAD_ROUNDS);
    const isLineWrong = read.errors.some((error) => isWrong(error) && error.line === at + 1);
    const spans = [...read.errors.filter(isWrong), ...found.issues.filter((issue) => isWrong(issue) && !issue.isName).map(({ path, message }) => read.spanOf(path, message))];
    const firsts = new Map<number, number>();
    for (const { line, col } of spans) if (line > at + 1) firsts.set(line - 1, Math.min(col, firsts.get(line - 1) ?? Infinity));
    const isRefused = firsts.delete(texts.length - 1);
    const isRead = isRefused || JSON.stringify(read.data ?? null).includes('zz9');
    // An empty line holds nothing: those after it are told as they are.
    if (raw === '' ? !isRead && firsts.size === 0 : !isRead || (isLineWrong && !isOwn)) return undefined;
    // What a wrong line holds is not read either.
    const wrong = new Set([...firsts.keys()].flatMap((line) => Array.from({ length: lastInside(texts, line) - line + 1 }, (_, i) => line + i)));
    const understood = [...firsts].reduce((sum, [line, col]) => sum + col - 1 - indentOf(texts[line] ?? ''), 0);
    return { wrong: wrong.size, understood, isLost: (!isRefused && raw !== '') || (held.length > 1 && wrong.size === held.length && understood === 0) };
  };
}

/** The line that lets the others be understood best, of the first group with one that is better than what there is. The `sure` ones are what the line says, and the others a guess. */
export function bestOf(scoreOf: Scorer, groups: readonly (readonly string[])[], isSure: boolean, own?: Score): string | undefined {
  for (const group of groups) {
    let best: { raw?: string; score?: Score } = { score: own };
    for (const raw of group) {
      const score = scoreOf(raw);
      if (score && (isSure || !score.isLost) && isBetter(score, best.score)) best = { raw, score };
      if (score?.wrong === 0) break;
    }
    if (best.raw !== undefined) return best.raw;
  }
  return undefined;
}
