import { dslTexts } from '../i18n/dsl.js';
import { FORMAT_DATA, isHexColor } from '../model/look/rules.js';
import type { Hint } from './hints.js';

export type TokenKind = 'word' | 'str' | 'punct';

export interface Token {
  kind: TokenKind;
  value: string;
  start: number;
  end: number;
}

export interface LexError {
  col: number;
  endCol: number;
  message: string;
  hints?: Hint[];
}

export interface SourceLine {
  no: number;
  indent: number;
  raw: string;
  tokens: Token[];
  lexErrors: LexError[];
  children: SourceLine[];
  /** The raw text between """ that starts at the end of this line. */
  block?: string;
}

/** The line that names a colour: `color brand #c33c00`. */
const COLOR_KEYWORD = 'color';

/** Crow's-foot relation arrows (`||--o{`), which contain the punctuation `{` and `}`. */
const CROW = /^([|}][|o](?:--|\.\.)[|o][|{])(?=\s|$)/;
const PUNCT = new Set(['[', ']', '{', '}', ',']);
const COLON_STOP = /[\s"[\]{},]/;

function decodeString(body: string): string {
  try {
    const parsed: unknown = JSON.parse(`"${body}"`);
    if (typeof parsed === 'string') return parsed;
  } catch {
    /* fall through to lenient decoding */
  }
  return body.replace(/\\(.)/g, (_m, c: string) => ({ n: '\n', t: '\t', r: '\r' })[c] ?? c);
}

function readString(raw: string, i: number, errors: LexError[]): Token {
  let j = i + 1;
  while (j < raw.length && raw[j] !== '"') j += raw[j] === '\\' ? 2 : 1;
  if (j >= raw.length) {
    errors.push({ col: i + 1, endCol: raw.length + 1, message: dslTexts().lexer.unclosedQuotes });
    return { kind: 'str', value: decodeString(raw.slice(i + 1)), start: i, end: raw.length };
  }
  return { kind: 'str', value: decodeString(raw.slice(i + 1, j)), start: i, end: j + 1 };
}

function readWord(raw: string, i: number): number {
  let j = i;
  while (j < raw.length) {
    const c = raw[j] ?? '';
    if (/\s/.test(c) || PUNCT.has(c)) break;
    if (c === ':' && j > i && (j + 1 >= raw.length || COLON_STOP.test(raw[j + 1] ?? ''))) break;
    j++;
  }
  return j;
}

/** Where a `#` is the start of a colour and not of a comment: at a value inside brackets, which a comment would leave open. */
const isValueStart = (last: Token | undefined, open: number): boolean => open > 0 && last?.kind === 'punct' && last.value !== ']' && last.value !== '}';
const VALUE_WORD = /^#\w+(?=[\s,\]}]|$)/;
const startsWithColor = (rest: string): boolean => isHexColor(rest.split(/\s/, 1)[0]);

/** `end` is where the line stops being read: at its comment, or after its last character. */
export function tokenize(raw: string): { tokens: Token[]; errors: LexError[]; end: number } {
  const tokens: Token[] = [];
  const errors: LexError[] = [];
  let open = 0;
  let i = 0;
  while (i < raw.length) {
    const c = raw[i] ?? '';
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (c === '#') {
      const isColor = isValueStart(tokens.at(-1), open) ? VALUE_WORD.test(raw.slice(i)) : tokens.length === 2 && tokens[0]?.value === COLOR_KEYWORD && startsWithColor(raw.slice(i));
      if (!isColor) break;
    }
    const crow = CROW.exec(raw.slice(i));
    if (crow) {
      tokens.push({ kind: 'word', value: crow[1] ?? '', start: i, end: i + (crow[1]?.length ?? 0) });
      i += crow[1]?.length ?? 0;
      continue;
    }
    if (c === '"') {
      const t = readString(raw, i, errors);
      tokens.push(t);
      i = t.end;
      continue;
    }
    if (PUNCT.has(c) || c === ':') {
      if (c === '[' || c === '{') open++;
      else if (c === ']' || c === '}') open--;
      tokens.push({ kind: 'punct', value: c, start: i, end: i + 1 });
      i++;
      continue;
    }
    if (c === '@' && (i + 1 >= raw.length || /[\s\d-]/.test(raw[i + 1] ?? ''))) {
      tokens.push({ kind: 'punct', value: '@', start: i, end: i + 1 });
      i++;
      continue;
    }
    const end = readWord(raw, i);
    tokens.push({ kind: 'word', value: raw.slice(i, end), start: i, end });
    i = end;
  }
  return { tokens, errors, end: Math.min(i, raw.length) };
}

function indentOf(raw: string): number {
  let n = 0;
  for (const c of raw) {
    if (c === ' ') n++;
    else if (c === '\t') n += 4;
    else break;
  }
  return n;
}

/** Deepest nesting of a text: lines inside lines, and the lists and objects of a line. */
const MAX_NESTING = 200;

export class NestingError extends Error {
  constructor(readonly span: { line: number; col: number; endCol: number }) {
    super(dslTexts().source.tooDeep(MAX_NESTING));
  }
}

function checkNesting(line: SourceLine, level: number): void {
  let depth = level;
  for (const { kind, value, start, end } of line.tokens) {
    if (kind === 'punct' && (value === '[' || value === '{')) depth++;
    else if (kind === 'punct' && (value === ']' || value === '}')) depth--;
    if (depth > MAX_NESTING) throw new NestingError({ line: line.no, col: start + 1, endCol: end + 1 });
  }
}

/* ---------- Raw blocks (only from `format 3` on) ---------- */

export const FORMAT_KEYWORD = 'format';
/** The only word whose line can open a block. */
export const BLOCK_WORD = 'body';
export const FENCE = '"""';
export const isFence = (raw: string): boolean => raw.trim() === FENCE;

/** The number after `format` in the first line of a file, on its own or between the brackets of `pages`. */
export function formatOfHead(tokens: readonly Token[]): number | undefined {
  const at = tokens.findIndex(({ kind, value }) => kind === 'word' && (value === FORMAT_KEYWORD || value.startsWith(`${FORMAT_KEYWORD}:`)));
  const word = tokens[at]?.value.slice(FORMAT_KEYWORD.length + 1);
  const next = tokens[at + 1];
  const written = word || (next?.kind === 'punct' && next.value === ':' ? tokens[at + 2]?.value : next?.value);
  return at >= 0 && written !== undefined && isNumberText(written) ? Number(written) : undefined;
}

interface Opening {
  tokens: Token[];
  error?: LexError;
}

/** What is before the quotes that open a block, or undefined when the line does not open one. */
function openingOf(raw: string, first: Token | undefined, second: Token | undefined): Opening | undefined {
  if (first?.kind !== 'word' || first.value !== BLOCK_WORD || (second?.kind === 'word' && ARROWS.has(second.value))) return undefined;
  for (let at = raw.indexOf(FENCE); at >= 0; at = raw.indexOf(FENCE, at + 1)) {
    const before = raw.slice(0, at);
    const { tokens, errors, end } = tokenize(before);
    if (errors.length > 0 || end < before.length) continue;
    const start = at + FENCE.length;
    const after = raw.slice(start);
    if (after.includes(FENCE)) return undefined;
    const text = after.trimStart();
    const isRest = text !== '' && !text.startsWith('#');
    return { tokens, ...(isRest ? { error: { col: start + 1, endCol: raw.trimEnd().length + 1, message: dslTexts().data.afterBlock, hints: [{ kind: 'add', text: '\n', edits: [{ from: start, to: start, insert: '\n' }] }] } } : {}) };
  }
  return undefined;
}

/** Whether a line opens a block, in a file whose format has them. */
export function opensBlock(raw: string): boolean {
  if (!raw.includes(FENCE)) return false;
  const [first, second] = tokenize(raw).tokens;
  return openingOf(raw, first, second) !== undefined;
}

/** A line of a block without the indent of the line that opens it. */
function dedent(raw: string, width: number): string {
  let at = 0;
  for (let taken = 0; taken < width && (raw[at] === ' ' || raw[at] === '\t'); at++) taken += raw[at] === '\t' ? 4 : 1;
  return raw.slice(at);
}

/** Splits the text into lines with tokens and nests each line under the nearest previous line with a smaller indent. */
export function buildTree(text: string): SourceLine[] {
  const roots: SourceLine[] = [];
  const stack: SourceLine[] = [];
  const lines = text.split('\n').map((raw) => (raw.endsWith('\r') ? raw.slice(0, -1) : raw));
  let hasBlocks = false;
  let next = 0;
  while (next < lines.length) {
    const idx = next++;
    const raw = lines[idx] ?? '';
    const read = tokenize(raw);
    const opening: Opening | undefined = hasBlocks ? openingOf(raw, read.tokens[0], read.tokens[1]) : undefined;
    const tokens: Token[] = opening?.tokens ?? read.tokens;
    if (tokens.length === 0) continue;
    const line: SourceLine = { no: idx + 1, indent: indentOf(raw), raw, tokens, lexErrors: opening ? (opening.error ? [opening.error] : []) : read.errors, children: [] };
    if (opening) {
      const close = lines.findIndex((other, i) => i >= next && isFence(other));
      if (close < 0) line.lexErrors.push({ col: (tokens[0]?.start ?? 0) + 1, endCol: raw.trimEnd().length + 1, message: dslTexts().data.unclosedBlock });
      const end = close < 0 ? lines.length : close;
      line.block = lines.slice(next, end).map((other) => dedent(other, line.indent)).join('\n');
      next = end + 1;
    }
    if (roots.length === 0) hasBlocks = (formatOfHead(tokens) ?? 0) >= FORMAT_DATA;
    while (stack.length > 0 && (stack[stack.length - 1]?.indent ?? 0) >= line.indent) stack.pop();
    checkNesting(line, stack.length);
    const parent = stack[stack.length - 1];
    (parent ? parent.children : roots).push(line);
    stack.push(line);
  }
  return roots;
}

export function flatten(lines: SourceLine[]): SourceLine[] {
  return lines.flatMap((l) => [l, ...flatten(l.children)]);
}

/* ---------- Formatting (the inverse of the lexer) ---------- */

export const CROW_LEFT: Record<string, string> = { '||': 'one', '|o': 'zero-one', '}|': 'many', '}o': 'zero-many' };
export const CROW_RIGHT: Record<string, string> = { '||': 'one', 'o|': 'zero-one', '|{': 'many', 'o{': 'zero-many' };

export const ARROWS = new Set([
  '->', '-->', '<->', '->>', '-->>',
  '--|>', '..|>', '*--', 'o--', '..>', '--', '<|--', '<|..', '--*', '--o', '<--', '<..',
  ...Object.keys(CROW_LEFT).flatMap((l) => Object.keys(CROW_RIGHT).flatMap((r) => [`${l}--${r}`, `${l}..${r}`])),
]);

/** Arrow-shaped words that are not arrows (`=>`, `-->>>`): reported instead of read as label text. */
export const looksLikeArrow = (w: string): boolean => ARROWS.has(w) || (/^[<>|*o}{.=-]{2,}$/.test(w) && /[-=.]/.test(w) && /[<>-]/.test(w));

const NUMBER = /^-?\d+(\.\d+)?([eE][+-]?\d+)?$/;
/** `1e999` is text: as a number it would be Infinity, which no file can hold. */
export const isNumberText = (s: string): boolean => NUMBER.test(s) && Number.isFinite(Number(s));
export const isLiteralText = (s: string): boolean => NUMBER.test(s) || s === 'true' || s === 'false' || s === 'null';

export const quote = (s: string): string => JSON.stringify(s);

const BARE_WORD = /^[^\s"[\]{},#@]+$/;

/** A single token: ids, names, branch names. */
export function formatWord(s: string): string {
  const bare = BARE_WORD.test(s) && !s.startsWith(':') && !s.endsWith(':') && !ARROWS.has(s);
  return bare ? s : quote(s);
}

const firstWord = (s: string): string => s.split(/\s+/, 1)[0] ?? '';

/** Free text that runs to the end of a statement (labels, titles, messages). */
export function formatText(s: string): string {
  const unsafe =
    s === '' ||
    s !== s.trim() ||
    /["[\]{}#@\n\r\t]/.test(s) ||
    /^[-*:](\s|$)/.test(s) ||
    s.startsWith(':') ||
    looksLikeArrow(firstWord(s));
  return unsafe ? quote(s) : s;
}

/** Text inside an attribute value: bare when it is one plain word, quoted otherwise. */
export function formatAttrText(s: string, keepLiterals: boolean): string {
  const unsafe = s === '' || /\s/.test(s) || /["[\]{}#@,]/.test(s) || s.startsWith(':') || (!keepLiterals && isLiteralText(s));
  return unsafe ? quote(s) : s;
}
