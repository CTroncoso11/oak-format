import { FENCE, isFence, tokenize, type SourceLine, type Token } from '../../dsl/lexer.js';
import { envOf, isTop, kindOf, outlineOf, type Env, type LineKind, type Visit } from './outline.js';

/** Where the caret is in a file. The columns start at 0. */
export interface Spot {
  /** The offset of the first letter of the line. */
  start: number;
  raw: string;
  /** The column of the caret. */
  col: number;
  /** The words up to the caret; the last one can be half written. */
  before: readonly Token[];
  /** All the words of the line. */
  tokens: readonly Token[];
  /** The caret is inside quotes that are open. */
  isQuoted: boolean;
  kind: LineKind;
  /** Undefined only before the first line of a file. */
  env?: Env;
  holder?: Visit;
  /** How many letters after the line the ones under it take, or the text of its block. */
  below: number;
  /** The lines before this one. */
  above: readonly Visit[];
}

const TAB = 4;
const widthOf = (blank: string): number => [...blank].reduce((width, c) => width + (c === '\t' ? TAB : 1), 0);
const indentOf = (raw: string): string => /^[ \t]*/.exec(raw)?.[0] ?? '';

interface Owner {
  holder?: Visit;
  env?: Env;
  isHead?: true;
}

/** The line that would hold one with this indent, after the ones that are already there. */
function ownerAt(visits: readonly Visit[], width: number): Owner {
  const [first] = visits;
  if (!first) return { isHead: true };
  const above = visits.filter(({ line }) => line.indent < width).at(-1);
  const holder = above?.kind === 'head' ? above.holder : above?.kind === 'pages' ? undefined : above;
  if (!holder) return { env: first.env };
  if (holder.kind !== 'page') return { holder, env: holder.env };
  const head = visits.slice(visits.indexOf(holder)).find(({ kind }) => kind === 'head');
  return head ? { holder, env: head.env } : { holder, env: holder.env, isHead: true };
}

const isInBlock = (last: Visit | undefined, lines: readonly string[]): boolean => last?.line.block !== undefined && !lines.slice(last.line.no).some(isFence);

function kindAt(line: SourceLine, { env, holder, isHead }: Owner): { kind: LineKind; env?: Env } {
  if (!env || isHead) {
    const own = envOf(line, env?.format, env?.page);
    return own.type === 'pages' && !env ? { kind: 'pages', env: own } : { kind: 'head', env: own };
  }
  if (env.type === 'pages' && isTop(holder) && line.tokens[0]?.value === 'page') return { kind: 'page', env };
  return { kind: kindOf(line, env, holder), env };
}

function belowAt(after: string, raw: string, width: number): number {
  const lines = after.split('\n').slice(1);
  const isBlock = raw.trimEnd().endsWith(FENCE);
  const close = isBlock ? lines.findIndex(isFence) : lines.findIndex((line) => line.trim() !== '' && widthOf(indentOf(line)) <= width);
  const count = close < 0 ? lines.length : close + (isBlock ? 1 : 0);
  return lines.slice(0, count).join('\n').trimEnd().length;
}

/** Undefined where nothing can be suggested: in a comment and in the text of a body. */
export function spotAt(text: string, offset: number): Spot | undefined {
  const start = text.lastIndexOf('\n', offset - 1) + 1;
  const end = text.indexOf('\n', offset);
  const raw = text.slice(start, end < 0 ? text.length : end).replace(/\r$/, '');
  const col = Math.min(offset - start, raw.length);
  const written = raw.slice(0, col);
  const { tokens: before, errors, end: read } = tokenize(written);
  if (read < col || written.includes(FENCE)) return undefined;
  const above = text.slice(0, start);
  const visits = outlineOf(above);
  if (isInBlock(visits.at(-1), above.split('\n')) || (visits.length === 0 && above.length > 0 && hasWords(above))) return undefined;
  const { tokens } = tokenize(raw);
  const indent = widthOf(tokens.length === 0 ? written : indentOf(raw));
  const owner = ownerAt(visits, indent);
  const line: SourceLine = { no: above.split('\n').length, indent, raw, tokens, lexErrors: [], children: [] };
  return { start, raw, col, before, tokens, isQuoted: errors.length > 0, below: end < 0 ? 0 : belowAt(text.slice(end), raw, indent), above: visits, ...kindAt(line, owner), ...(owner.holder ? { holder: owner.holder } : {}) };
}

/** Whether there is something written above: then no outline means that it nests more than the reader takes. */
const hasWords = (above: string): boolean => above.split('\n').some((raw) => tokenize(raw).tokens.length > 0);

const WORD_END = /[\s"[\]{},]/;

/** The end of the word that has the caret; before its colon when it is a name. */
export function wordEnd(raw: string, col: number, isName = true): number {
  let at = col;
  while (at < raw.length && !WORD_END.test(raw[at] ?? '') && !(isName && raw[at] === ':' && (at + 1 >= raw.length || WORD_END.test(raw[at + 1] ?? '')))) at++;
  return at;
}

/** The word that is being written, which touches the caret, or an empty one. */
export function wordAt({ before, col, raw, isQuoted }: Spot): { word: string; from: number; to: number; done: readonly Token[] } {
  const last = before.at(-1);
  const isWriting = !isQuoted && last?.kind === 'word' && last.end === col;
  const from = isWriting ? last.start : col;
  return { word: raw.slice(from, col), from, to: wordEnd(raw, col), done: isWriting ? before.slice(0, -1) : before };
}
