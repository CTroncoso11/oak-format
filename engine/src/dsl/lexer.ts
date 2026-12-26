import { dslTexts } from '../i18n/dsl.js';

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
}

export interface SourceLine {
  no: number;
  indent: number;
  raw: string;
  tokens: Token[];
  lexErrors: LexError[];
  children: SourceLine[];
}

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

export function tokenize(raw: string): { tokens: Token[]; errors: LexError[] } {
  const tokens: Token[] = [];
  const errors: LexError[] = [];
  let i = 0;
  while (i < raw.length) {
    const c = raw[i] ?? '';
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (c === '#') break;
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
  return { tokens, errors };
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

/** Splits the text into lines with tokens and nests each line under the nearest previous line with a smaller indent. */
export function buildTree(text: string): SourceLine[] {
  const roots: SourceLine[] = [];
  const stack: SourceLine[] = [];
  text.split('\n').forEach((rawLine, idx) => {
    const raw = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
    const { tokens, errors } = tokenize(raw);
    if (tokens.length === 0) return;
    const line: SourceLine = { no: idx + 1, indent: indentOf(raw), raw, tokens, lexErrors: errors, children: [] };
    while (stack.length > 0 && (stack[stack.length - 1]?.indent ?? 0) >= line.indent) stack.pop();
    checkNesting(line, stack.length);
    const parent = stack[stack.length - 1];
    (parent ? parent.children : roots).push(line);
    stack.push(line);
  });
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
