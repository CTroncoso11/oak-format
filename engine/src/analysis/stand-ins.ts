import { formatOfHead, tokenize } from '../dsl/lexer.js';
import { isTooNew } from '../dsl/look.js';
import { FORMAT_MAX } from '../model/look/rules.js';
import type { Effort } from './effort.js';
import { sureEdits, type Found } from './found.js';
import { PAGES, firstWord, isType, likelyColumns, likelyTypes, withFormat } from './likely.js';
import { headOf, indentOf, isEmpty, lastBeside, lastInside, nextTo } from './lines.js';
import type { ReadText, TextError } from './reading.js';
import type { TextEdit } from './types.js';
import { BEFORE_MAX, bestOf, isWrong, scorerOf, type Place } from './understood.js';

/* A line that nobody understands hides what is wrong in those it holds: a step that is not a step, a page without its word, a first line without a type. The text is read again with another line in its place, the one that lets the others be understood best, only to tell their own problems. */

export interface StandIn {
  /** The place of the line, from 0. */
  line: number;
  raw: string;
  /** The last of the lines that it lets read; the first one is the next to it. */
  last: number;
}

/** A file with more of them than this is not being written by a person. */
const STAND_INS_MAX = 8;

const NAME = 'x-0';
const PAGE = `page ${NAME}`;

/** The lines that hold others, each one as short as it can be. */
const HOLDERS: readonly string[] = [
  'step : "x"',
  PAGE,
  `zone ${NAME}`,
  `lane ${NAME}`,
  `state ${NAME}`,
  'section "x"',
  'screen "x"',
  'row',
  `class ${NAME}`,
  `namespace ${NAME}`,
  `entity ${NAME}`,
  `root ${NAME}`,
  `dataset ${NAME}`,
  `motion ${NAME} 1s`,
  `packet ${NAME}`,
  'animate scene',
  `on tap ${NAME}`,
  `scenario ${NAME} "x"`,
  `send ${NAME} a -> b`,
  'trace "x"',
  'a -> b',
  `comment ${NAME} "x" [on: a]`,
  `node ${NAME}`,
];

const isPage = (raw: string): boolean => /^\s*page\s/.test(raw);

/** The line with the edit, when that is all inside of it. */
function edited(read: ReadText, line: number, edit: TextEdit | undefined): string[] {
  const raw = read.lines[line] ?? '';
  const start = read.index.offsetOf(line, 0);
  if (!edit || edit.from < start || edit.to > start + raw.length) return [];
  return [raw.slice(0, edit.from - start) + edit.insert + raw.slice(edit.to - start)];
}

/** A line that says the type of those after it: the first one of a file or of a page. */
function headFor(effort: Effort, place: Place, right: readonly string[], indent: number): StandIn | undefined {
  const { lines, head, line, last } = place;
  const raw = lines[line] ?? '';
  // Nobody knows what the lines of a file for a newer program say.
  if (last <= line || isTooNew(formatOfHead(tokenize(raw).tokens))) return undefined;
  const scoreOf = scorerOf(place, effort);
  if (isType(raw) && scoreOf(raw, true)) return undefined;
  const types = likelyTypes(raw, lines.slice(line + 1, last + 1));
  const best = bestOf(scoreOf, [right, types.map((type) => (line === head ? withFormat(type, FORMAT_MAX) : ' '.repeat(indent) + type))], true);
  return best === undefined ? undefined : { line, raw: best, last };
}

/** A line that holds others, or that would if it started where it has to. */
function holderFor(effort: Effort, place: Place, right: readonly string[], isInside: boolean): StandIn | undefined {
  const { lines, head, line, last } = place;
  if (last === line) return undefined;
  const raw = lines[line] ?? '';
  const scoreOf = scorerOf(place, effort);
  const own = scoreOf(raw, true);
  const same = HOLDERS.filter((words) => firstWord(words) === firstWord(raw));
  // With its own word the line is what it says, and what it holds is wrong by itself. Those beside it are read as they are.
  if (own && (own.wrong === 0 || same.length > 0 || !isInside)) return undefined;
  const indent = indentOf(raw);
  const held = indentOf(nextTo(lines, line, 1));
  const near = lines.slice(Math.max(head, line - BEFORE_MAX), line).filter((other) => !isEmpty(other)).map(indentOf);
  const indents = [...new Set([...near.reverse(), Math.max(held - 1, 0), held])].filter((count) => count !== indent);
  const at = (count: number, words: string): string => ' '.repeat(count) + words;
  const moved = indents.map((count) => at(count, raw.trimStart()));
  const others = HOLDERS.map((words) => at(indent, words));
  // A box can have any word, so a line is first taken as something that holds the others where it is.
  const elsewhere = HOLDERS.flatMap((words) => indents.map((count) => at(count, words)));
  const isPageLost = indent === 0 && firstWord(lines[head]) === PAGES;
  const best = bestOf(scoreOf, [right, same.map((words) => at(indent, words))], true, own) ?? (isPageLost ? PAGE : bestOf(scoreOf, [others, moved, isInside ? [] : elsewhere, own ? [] : ['']], false, own));
  return best === undefined ? undefined : { line, raw: best, last };
}

function standInFor(effort: Effort, read: ReadText, head: number, line: number, edit: TextEdit | undefined): StandIn | undefined {
  const { lines } = read;
  const raw = lines[line] ?? '';
  const right = edited(read, line, edit);
  const before = nextTo(lines, line, -1);
  const isFirst = line > head && indentOf(before) < indentOf(raw);
  const inside = lastInside(lines, line);
  if (line === head) return headFor(effort, { lines, head, line, last: lines.length - 1 }, right, 0);
  if (isPage(before) && !isPage(raw) && (isFirst || !isType(nextTo(lines, line, 1)))) {
    const type = isFirst ? headFor(effort, { lines, head, line, last: lastBeside(lines, line) }, right, indentOf(raw)) : headFor(effort, { lines, head, line, last: inside }, right, indentOf(before) + 1);
    if (type) return type;
  }
  if (isFirst && firstWord(before) === 'dataset' && firstWord(raw) !== 'row') {
    const last = lastBeside(lines, line);
    const rows = lines.slice(line + 1, last + 1).filter((other) => firstWord(other) === 'row');
    if (rows.length > 0) return { line, raw: raw.slice(0, indentOf(raw)) + likelyColumns(raw, rows), last };
  }
  return holderFor(effort, { lines, head, line, last: inside }, right, true) ?? (isFirst ? holderFor(effort, { lines, head, line, last: lastBeside(lines, line) }, right, false) : undefined);
}

/** What to read in the place of the lines that hide others. One inside another is left for the next time. */
export function standInsOf({ read, found: { issues } }: Found, effort: Effort): StandIn[] {
  const head = headOf(read.lines);
  if (read.format === 'json' || head < 0) return [];
  const wrong = [...read.errors.filter(isWrong), ...issues.filter(isWrong).map(({ path, message }): TextError => ({ ...read.spanOf(path, message), message, path: '', fixes: [] }))].sort((a, b) => a.line - b.line);
  const found: StandIn[] = [];
  const seen = new Set<number>();
  const editsOf = sureEdits(read);
  for (const error of wrong) {
    if (effort.readings <= 0) break;
    const line = error.line - 1;
    if (seen.has(line) || line <= (found.at(-1)?.last ?? -1)) continue;
    seen.add(line);
    const standIn = standInFor(effort, read, head, line, editsOf(error)[0]);
    if (standIn && standIn.raw !== read.lines[line]) found.push(standIn);
    if (found.length === STAND_INS_MAX) break;
  }
  return found;
}
