import type { Span } from '../dsl/context.js';
import { lookTexts } from '../i18n/look.js';
import { isObject } from '../model/model.js';
import { pathText } from '../path-text.js';
import { fixerOf } from './fixes.js';
import { allIssuesIn } from './behind.js';
import { issuesIn, type DataIssues } from './issues.js';
import { headOf, holderOf, indentOf, isBlank } from './lines.js';
import { addsFormat, formatNeeded } from './made.js';
import { readText, type ReadText, type TextError } from './reading.js';
import { onSecondOne } from './repeated.js';
import type { Fix, TextEdit } from './types.js';
import type { TextFormat } from '../text-format.js';

/* What is wrong in a text. Some lines say how others are read: the first one, also that of a page, and the columns of a table. A mistake there would hide those of the others, so the text is read as if that line was right. */

export interface Found {
  read: ReadText;
  /** What is wrong in its data. */
  found: DataIssues;
}

/** What one of those lines says wrong, with the edit that puts it right. */
interface Mistake {
  error: TextError;
  edit: TextEdit;
  /** The one that the edit is in, counted from 0. */
  line: number;
}

/** Those lines can have a few mistakes, and each one is put right after the others. */
const ROUNDS = 5;

/** What puts a line right, when there is something to write instead or to add. */
function editOf(fix: Fix | undefined): TextEdit[] {
  const isSure = fix?.kind === 'use' || fix?.kind === 'add';
  const [edit, ...others] = isSure ? fix.edits : [];
  return edit && others.length === 0 ? [edit] : [];
}

const DATASET_LINE = /^\s*(?!row\b)\S/;

/** Whether a line says how others are read. */
function rules(lines: readonly string[], head: number, line: number): boolean {
  if (line === head) return true;
  const raw = lines[line] ?? '';
  if (indentOf(raw) === 0 || !DATASET_LINE.test(raw)) return false;
  const holder = holderOf(lines, line) ?? head;
  const holds = lines[holder] ?? '';
  return /^\s*dataset\s/.test(holds) || (/^\s*page\s/.test(holds) && lines.slice(holder + 1, line).every(isBlank));
}

/** What puts an error of the text right, when only one thing can. */
export function sureEdits(read: ReadText): (error: TextError) => TextEdit[] {
  const fixer = fixerOf(read, isObject(read.data) ? read.data : {}, []);
  return (error) => editOf([...error.fixes, ...fixer({ path: [], message: error.message }, error)][0]);
}

function mistakesIn(read: ReadText, head: number): Mistake[] {
  const wrong = read.errors.filter(({ line, isNotice }) => !isNotice && rules(read.lines, head, line - 1));
  if (wrong.length === 0) return [];
  const editsOf = sureEdits(read);
  return wrong.flatMap((error) => editsOf(error).map((edit) => ({ error, edit, line: error.line - 1 })));
}

/** Something that the `format` of the file does not have; the first one that is written tells it for all of them. */
function formatMistake(read: ReadText, head: number, { issues }: DataIssues): Mistake[] {
  // The reader leaves out what needs a format, and the schema refuses the same field without saying why.
  const refused = new Set(issues.flatMap(({ path, isNotice }) => (isNotice ? [] : [path.join('.')])));
  const formats = [...read.errors.map(({ message }) => message), ...issues.flatMap(({ path, message }) => (refused.has(path.join('.')) ? [message] : []))].flatMap((message) => formatNeeded(message) ?? []);
  if (formats.length === 0) return [];
  const format = Math.max(...formats);
  const fix = addsFormat(read, format);
  const places = [
    ...read.errors.filter(({ message }) => formatNeeded(message) !== undefined),
    ...issues.filter(({ message }) => formatNeeded(message) !== undefined).map(({ path, message }) => ({ ...read.spanOf(path, message), path: pathText(path) })),
  ].sort((a, b) => a.line - b.line || a.col - b.col);
  const [place] = places;
  if (!place || !fix) return [];
  const { line, col, endCol, path } = place;
  return editOf(fix).map((edit) => ({ error: { line, col, endCol, path, message: lookTexts().needsFormat(format), fixes: [fix] }, edit, line: head }));
}

/** What was read of a text with an edit in one line, on the places of the text without it. */
function placedBack(before: ReadText, after: ReadText, { edit: { from, to, insert }, error, line }: Mistake): ReadText {
  const start = before.index.offsetOf(line, 0);
  const last = Math.max((before.lines[line]?.length ?? 0) - 1, 0);
  /** What the edit wrote has no place of its own, so it goes on `inside`. */
  const back = (offset: number, inside: number): number => {
    if (offset <= from) return offset;
    return offset < from + insert.length ? inside : offset - insert.length + to - from;
  };
  const spanBack = ({ line: other, col, endCol }: Span): Span => {
    if (other !== line + 1) return { line: other, col, endCol };
    const first = Math.min(back(start + col - 1, from) - start, last);
    return { line: other, col: first + 1, endCol: Math.max(back(start + endCol - 1, to) - start, first + 1) + 1 };
  };
  const fixBack = (fix: Fix): Fix => ({ ...fix, edits: fix.edits.map((own) => ({ ...own, from: back(own.from, from), to: back(own.to, to) })) });
  return {
    ...after,
    text: before.text,
    lines: before.lines,
    index: before.index,
    errors: [error, ...after.errors.map((other) => ({ ...other, ...spanBack(other), fixes: other.fixes.map(fixBack) }))],
    spanOf: (path, message) => spanBack(after.spanOf(path, message)),
  };
}

const NOTHING: DataIssues = { issues: [], hasNames: true };

export function findIn(text: string, format: TextFormat, isWhole?: boolean, rounds = ROUNDS): Found {
  const read = readText(text, format, isWhole);
  const head = headOf(read.lines);
  /** Reads the text as if the first of the mistakes that lets itself be put right was. */
  const asIfRight = (mistakes: readonly Mistake[]): Found | undefined => {
    if (format === 'json' || rounds === 0) return undefined;
    for (const mistake of mistakes) {
      const { error, edit, line } = mistake;
      const after = findIn(text.slice(0, edit.from) + edit.insert + text.slice(edit.to), format, isWhole, rounds - 1);
      const inLine = ({ errors }: ReadText): TextError[] => errors.filter((other) => other.line === line + 1 && !other.isNotice);
      const times = (list: readonly { message: string; isNotice?: true }[]): number => list.filter(({ message, isNotice }) => message === error.message && !isNotice).length;
      const isLost = after.read.data === undefined && read.data !== undefined;
      const isBetter = !isLost && times([...after.read.errors, ...after.found.issues]) < Math.max(times(read.errors), 1);
      if (isBetter && inLine(after.read).length <= inLine(read).length) return { read: placedBack(read, after.read, mistake), found: after.found };
    }
    return undefined;
  };
  const right = asIfRight(mistakesIn(read, head));
  if (right) return right;
  if (read.data === undefined) return { read, found: NOTHING };
  const found = isObject(read.data) ? allIssuesIn(read.data) : issuesIn(read.data);
  return asIfRight(formatMistake(read, head, found)) ?? { read, found: { ...found, issues: isObject(read.data) ? onSecondOne(read, read.data, found.issues) : found.issues } };
}
