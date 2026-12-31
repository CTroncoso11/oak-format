import { findNodeAtLocation, type JSONPath, type Node } from 'jsonc-parser';
import { parseOak, type OakResult } from '../dsl/index.js';
import { isArrowTok, type Span } from '../dsl/context.js';
import type { Hint } from '../dsl/hints.js';
import { tokenize } from '../dsl/lexer.js';
import { definitionWords } from '../dsl/look.js';
import { FIRST_LINE, tooDeep } from '../editable-source.js';
import { ACTION_KINDS } from '../model/kinds.js';
import { FORMAT_MAX } from '../model/look/rules.js';
import { LineIndex, parseSource, type Diagnostic } from '../source-map.js';
import { stoppersIn, type Path } from './issues.js';
import { closeOpenEnds, type Closed, type OpenEnd } from './open-ends.js';
import type { Fix, TextEdit } from './types.js';
import type { TextFormat } from '../text-format.js';

/** An error of the text itself, with what its reader knows about how to put it right. */
export interface TextError extends Diagnostic {
  fixes: Fix[];
  /** The text reads and draws as it is. */
  isNotice?: true;
}

/** A text after reading it. Its places are those that the person sees, also when something was left open. */
export interface ReadText {
  format: TextFormat;
  text: string;
  /** The lines of the text, without what ends them. */
  lines: string[];
  index: LineIndex;
  data: unknown;
  errors: TextError[];
  /** Something looks open, but the text reads and draws as it is. */
  isWhole: boolean;
  spanOf(path: Path, message: string): Span;
}

export const quotedIn = (message: string): string[] => [...message.matchAll(/["“«]([^"“”«»\n]+)["”»]/g)].flatMap(([, name]) => name ?? []);

/* ---------- .oak ---------- */

const NOT_DECLARED: readonly string[] = [...ACTION_KINDS, 'step', 'at', 'on', 'row', 'columns', 'animate', 'data'];

/** The names that a line can give to a piece or to a definition, as far as its words say. */
export function namesIn(raw: string): string[] {
  const { tokens } = tokenize(raw);
  if (tokens.some(isArrowTok) || NOT_DECLARED.includes(tokens[0]?.value ?? '')) return [];
  return tokens.slice(0, 3).flatMap(({ kind, value }) => (kind === 'punct' ? [] : [value.replace(/^\./, '')]));
}

const isOneWord = (written: string): boolean => /^(?:"[^"]*"|\S+)$/.test(written);

/** A place of several words, on the one that the message names. */
function onName(span: Span, raw: string, message: string): Span {
  const written = raw.slice(span.col - 1, span.endCol - 1);
  if (isOneWord(written)) return span;
  const { tokens } = tokenize(raw);
  const [first, second] = tokens;
  for (const name of quotedIn(message).reverse()) {
    const at = new RegExp(`(?<![\\w.-])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w.-])`).exec(written)?.index;
    if (at !== undefined) return { ...span, col: span.col + at, endCol: span.col + at + name.length };
  }
  // What a line lacks goes on what it defines, or on its first word.
  const isWhole = first?.start === span.col - 1 && tokens.at(-1)?.end === span.endCol - 1;
  const tok = second && second.kind !== 'punct' && definitionWords(FORMAT_MAX).includes(first?.value ?? '') ? second : first;
  return isWhole && tok ? { ...span, col: tok.start + 1, endCol: tok.end + 1 } : span;
}

function hintFix({ kind, text, edits }: Hint, line: number, own: (line: number, col: number) => number): Fix {
  const made: TextEdit[] = edits.map(({ line: other = line, from, to, insert }) => ({ from: own(other, from), to: own(other, to), insert }));
  if (kind === 'remove') return { kind, edits: made };
  return kind === 'use' ? { kind, word: text, edits: made } : { kind, text, edits: made };
}

function openError({ line, from, to, message, kind, text, inserts }: OpenEnd, index: LineIndex, eol: string): TextError {
  const edits = inserts.map(({ line: at, at: col, text: insert }) => ({ from: index.offsetOf(at, col), to: index.offsetOf(at, col), insert: insert.replace('\n', eol) }));
  return { line: line + 1, col: from + 1, endCol: to + 1, message, path: '', fixes: [kind === 'use' ? { kind, word: text, edits } : { kind, text, edits }] };
}

export const eolOf = (text: string): string => (text.includes('\r\n') ? '\r\n' : '\n');

interface ReadClosed {
  closed: Closed;
  result: OakResult;
}

/** An open bracket can also be a letter of a text: a file that reads and draws as it is keeps its meaning. */
function readClosed(text: string, isPart: boolean | undefined): ReadClosed & { isWhole: boolean } {
  const read = (closed: Closed): ReadClosed => ({ closed, result: parseOak(closed.text) });
  const first = read(closeOpenEnds(text));
  if (first.closed.open.length === 0) return { ...first, isWhole: isPart ?? false };
  const own = isPart === false ? undefined : parseOak(text);
  if (own && (isPart || (own.errors.length === 0 && stoppersIn(own.data).length === 0))) return { closed: { ...first.closed, ownPlace: (line, col) => ({ line, col }) }, result: own, isWhole: true };
  // When the reader stumbles on what closes a line, the line was not open there.
  const wrong = first.result.errors.filter(({ line, col }) => first.closed.isAdded(line - 1, col - 1)).map(({ line, col }) => first.closed.ownPlace(line - 1, col - 1).line);
  return { ...(wrong.length === 0 ? first : read(closeOpenEnds(text, new Set(wrong)))), isWhole: false };
}

function readOak(text: string, isPart: boolean | undefined): ReadText {
  const { closed, result, isWhole } = readClosed(text, isPart);
  const { data, errors, locate } = result;
  const index = new LineIndex(text);
  const lines = text.split(/\r?\n/);
  const eol = eolOf(text);
  const ownSpan = ({ line, col, endCol }: Span): Span => {
    const start = closed.ownPlace(line - 1, col - 1);
    const end = closed.ownPlace(line - 1, endCol - 1);
    // What is missing after the end of a line is told on its last letter.
    const from = Math.min(start.col, Math.max((lines[start.line] ?? '').length - 1, 0));
    return { line: start.line + 1, col: from + 1, endCol: Math.max(from + 1, end.col) + 1 };
  };
  const offset = (line: number, col: number): number => {
    const own = closed.ownPlace(line - 1, col);
    return index.offsetOf(own.line, own.col);
  };
  const spanOn = (place: Span, message: string): Span => {
    const span = ownSpan(place);
    return onName(span, lines[span.line - 1] ?? '', message);
  };
  return {
    format: 'oak',
    text,
    lines,
    index,
    data,
    isWhole,
    errors: [
      ...closed.open.map((end): TextError => ({ ...openError(end, index, eol), ...(isWhole ? { isNotice: true } : {}) })),
      ...errors.map(({ hints = [], ...error }) => ({ ...error, ...(error.path === '' ? ownSpan(error) : spanOn(error, error.message)), fixes: hints.map((hint) => hintFix(hint, error.line, offset)) })),
    ],
    spanOf: (path, message) => spanOn(locate(path) ?? FIRST_LINE, message),
  };
}

/* ---------- JSON ---------- */

const childOf = (node: Node | undefined, key: string): Node | undefined => (node?.type === 'object' ? findNodeAtLocation(node, [key]) : undefined);

/** The value of a field; its name when it is the name what is wrong, and what the element is called when the field is missing. */
function nodeOf(tree: Node, path: Path, message: string): Node {
  for (let n = path.length; n > 0; n--) {
    const at: JSONPath = path.slice(0, n);
    const found = findNodeAtLocation(tree, at);
    if (!found) continue;
    if (n < path.length || found.type === 'object') return childOf(found, 'id') ?? found;
    const key = found.parent?.type === 'property' ? found.parent.children?.[0] : undefined;
    const names = quotedIn(message);
    return key && names.includes(String(key.value)) && !names.includes(String(found.value)) ? key : found;
  }
  return childOf(tree, 'id') ?? tree;
}

function readJson(text: string): ReadText {
  const deep = tooDeep(text);
  const { data, errors, tree } = deep ? { data: undefined, errors: [deep], tree: undefined } : parseSource(text);
  const index = new LineIndex(text);
  return {
    format: 'json',
    text,
    lines: text.split(/\r?\n/),
    index,
    data,
    isWhole: false,
    errors: errors.map((error) => ({ ...error, fixes: [] })),
    spanOf: (path, message) => {
      if (!tree) return FIRST_LINE;
      const { offset, length } = nodeOf(tree, path, message);
      return index.range(offset, length);
    },
  };
}

/** `isWhole` is what is known of the text that this one is a part of; without it, it is found out. */
export const readText = (text: string, format: TextFormat, isWhole?: boolean): ReadText => (format === 'json' ? readJson(text) : readOak(text, isWhole));
