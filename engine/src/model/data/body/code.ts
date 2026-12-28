import { isPrivateName } from '../private.js';
import type { Span } from './types.js';

/* The literals of SQL and GraphQL that belong to a private name. It reads words, not a grammar: when a value is made of parts, all its literals count. */

type Kind = 'text' | 'number' | 'comment' | 'word' | 'mark';
interface Piece {
  kind: Kind;
  text: string;
  start: number;
  end: number;
}

const QUOTED = String.raw`(?<![\p{L}\p{N}_$])(?:[nebx]|u&)?'(?:[^'\\]|''|\\[^])*'|"(?:[^"\\]|\\[^])*"`;
const pieceRule = (texts: readonly string[]): RegExp =>
  new RegExp(
    [
      String.raw`(?<comment>--[^\n]*|/\*(?:(?!\*/)[^])*\*/|#(?!>)[^\n]*)`,
      String.raw`(?<text>${texts.join('|')})`,
      String.raw`(?<word>[\p{L}_$@][\p{L}\p{N}_$]*)`,
      String.raw`(?<number>\d+(?:\.\d+)?)`,
      String.raw`(?<mark><>|!=|<=|>=|==|\|\||[^\s])`,
    ].join('|'),
    'iuy',
  );
const BLOCK_TEXTS = [String.raw`"""(?:(?!""")[^])*"""`, String.raw`\$(?<tag>[\p{L}_][\p{L}\p{N}_]*|)\$(?:(?!\$\k<tag>\$)[^])*\$\k<tag>\$`, String.raw`\x60[^\x60]*\x60`];
const PIECE = pieceRule([...BLOCK_TEXTS, QUOTED]);
/** For a quote that nothing closes: to look for its end again from each quote would take minutes in a text made for that. */
const PIECE_WITHOUT_QUOTES = pieceRule(BLOCK_TEXTS);
const QUOTE = /(?:[nebx]|u&)?'|"/iy;
const SPACES = /\s*/y;

/** Whether a text with this quote that is open at each place has an end. */
function closedFrom(text: string, quote: string): Uint8Array {
  const closed = new Uint8Array(text.length + 2);
  if (!text.includes(quote)) return closed;
  for (let i = text.length - 1; i >= 0; i--) {
    const isEscape = text[i] === '\\';
    const after = isEscape ? i + 1 + ((text.codePointAt(i + 1) ?? 0) > 0xffff ? 2 : 1) : i + 1;
    closed[i] = text[i] === quote ? 1 : (closed[after] ?? 0);
  }
  return closed;
}

const KINDS: readonly Kind[] = ['comment', 'text', 'word', 'number', 'mark'];
const COMMENT_MARKS = /--|\/\*|\*\/|#/g;

function piecesOf(text: string): { pieces: Piece[]; comments: Piece[] } {
  const closed: Readonly<Record<string, Uint8Array>> = { "'": closedFrom(text, "'"), '"': closedFrom(text, '"') };
  const all: Piece[] = [];
  const read = (rule: RegExp, at: number): RegExpExecArray | null => {
    rule.lastIndex = at;
    return rule.exec(text);
  };
  for (let at = 0; at < text.length; at = all.at(-1)?.end ?? text.length) {
    const start = at + (read(SPACES, at)?.[0].length ?? 0);
    const quote = read(QUOTE, start)?.[0];
    const isOpen = quote !== undefined && closed[quote.slice(-1)]?.[start + quote.length] !== 1;
    const found = read(isOpen ? PIECE_WITHOUT_QUOTES : PIECE, start);
    if (!found) break;
    all.push({ kind: KINDS.find((kind) => found.groups?.[kind] !== undefined) ?? 'mark', text: found[0], start, end: start + found[0].length });
  }
  return { pieces: all.filter(({ kind }) => kind !== 'comment'), comments: all.filter(({ kind }) => kind === 'comment') };
}

const CLOSES: Readonly<Record<string, string>> = { '(': ')', '[': ']', '{': '}' };
const COMPARES: ReadonlySet<string> = new Set([':', '=', '==', '<>', '!=', '<', '>', '<=', '>=', '~']);
const COMPARE_WORDS: ReadonlySet<string> = new Set(['like', 'ilike', 'in', 'is', 'not', 'similar', 'to', 'regexp', 'rlike', 'any', 'between']);
const JOINS: ReadonlySet<string> = new Set(['||', '+', '-', '*', '/', '.']);

const isMark = (piece: Piece | undefined, ...texts: string[]): boolean => piece?.kind === 'mark' && texts.includes(piece.text);
const isWord = (piece: Piece | undefined, ...words: string[]): boolean => piece?.kind === 'word' && words.includes(piece.text.toLowerCase());
const isLiteral = (piece: Piece | undefined): boolean => piece?.kind === 'text' || piece?.kind === 'number';

/** The place after the group that opens at `at`. */
function afterGroup(pieces: readonly Piece[], at: number): number {
  const open: string[] = [];
  for (let i = at; i < pieces.length; i++) {
    const { kind, text } = pieces[i] ?? { kind: 'mark', text: '' };
    if (kind !== 'mark') continue;
    const close = Object.hasOwn(CLOSES, text) ? CLOSES[text] : undefined;
    if (close !== undefined) open.push(close);
    else if (text === open.at(-1) && open.pop() && open.length === 0) return i + 1;
  }
  return pieces.length;
}

/** The place after the value that starts at `at`: a literal, a group, a call, or several of them joined. */
function afterValue(pieces: readonly Piece[], at: number): number {
  let i = at;
  while (isMark(pieces[i], '-', '+')) i++;
  const piece = pieces[i];
  if (piece?.kind === 'word' && isMark(pieces[i + 1], '(')) i = afterGroup(pieces, i + 1);
  else if (isMark(piece, '(', '[', '{')) i = afterGroup(pieces, i);
  else if (piece !== undefined && piece.kind !== 'mark') i++;
  else return i;
  return pieces[i]?.kind === 'mark' && JOINS.has(pieces[i]?.text ?? '') ? afterValue(pieces, i + 1) : i;
}

/** The start of what is given to the name at `at`, or undefined when nothing is. */
function valueOf(pieces: readonly Piece[], at: number): number | undefined {
  let i = isMark(pieces[at - 1], '[') && isMark(pieces[at + 1], ']') ? at + 2 : at + 1;
  const first = i;
  while ((pieces[i]?.kind === 'mark' && COMPARES.has(pieces[i]?.text ?? '')) || (pieces[i]?.kind === 'word' && COMPARE_WORDS.has(pieces[i]?.text.toLowerCase() ?? ''))) i++;
  if (i === first) return undefined;
  if (!isMark(pieces[first], ':')) return i;
  /* `$password: String! = "…"`: between the name and its value there is a type. */
  let type = i;
  while (pieces[type]?.kind === 'word' || isMark(pieces[type], '[', ']', '!')) type++;
  return isMark(pieces[type], '=') ? type + 1 : i;
}

const nameOf = ({ kind, text }: Piece): string => (kind === 'word' ? text : kind === 'text' ? text.slice(1, -1) : '');

/** The items of a list from `at` to the end of its group or to a word that ends it: the pieces of each one. */
function itemsFrom(pieces: readonly Piece[], at: number): { items: Piece[][]; end: number } {
  const items: Piece[][] = [[]];
  let i = at;
  while (i < pieces.length) {
    const piece = pieces[i];
    if (!piece || isMark(piece, ')', ';') || isWord(piece, 'from', 'where')) break;
    const next = isMark(piece, '(', '[', '{') ? afterGroup(pieces, i) : i + 1;
    if (isMark(piece, ',')) items.push([]);
    else items.at(-1)?.push(...pieces.slice(i, next));
    i = next;
  }
  return { items, end: i };
}

/** The literals of the rows of `insert into t (columns) values (…), (…)`, or of its `select`. */
function inserted(pieces: readonly Piece[], at: number): Piece[] {
  let i = at + 1;
  while (i < pieces.length && !isMark(pieces[i], '(', ';')) i++;
  if (!isMark(pieces[i], '(')) return [];
  const { items: columns, end } = itemsFrom(pieces, i + 1);
  const hidden = columns.map((column) => column.some((piece) => isPrivateName(nameOf(piece))));
  if (!hidden.includes(true)) return [];
  const found: Piece[] = [];
  const take = (from: number): number => {
    const row = itemsFrom(pieces, from);
    row.items.forEach((item, column) => hidden[column] && found.push(...(item.length === 1 ? item : item.filter(isLiteral))));
    return row.end;
  };
  i = end + 1;
  while (i < pieces.length && !isMark(pieces[i], ';') && !isWord(pieces[i], 'values', 'select')) i++;
  if (isWord(pieces[i], 'select')) take(i + 1);
  else if (isWord(pieces[i], 'values')) for (i++; isMark(pieces[i], '('); i += isMark(pieces[i], ',') ? 1 : 0) i = take(i + 1) + 1;
  return found;
}

export const isGraphqlOperation = (text: string): boolean => /^\s*(?:#.*\n\s*)*(?:query\b|mutation\b|subscription\b|fragment\b|\{)/.test(text);

/** The literals of SQL or GraphQL that are given to a private name. People write a value in a comment without quotes, so there all until the next space counts. */
export function codeSecrets(text: string, isComment = false): Span[] {
  const { pieces, comments } = piecesOf(text);
  const spans: Span[] = [];
  const hide = (found: readonly Piece[]): void => {
    for (const { start, end } of found) spans.push([start, end]);
  };
  for (let i = 0; i < pieces.length; i++) {
    const piece = pieces[i];
    if (!piece) continue;
    if (isWord(piece, 'into')) hide(inserted(pieces, i));
    if ((piece.kind !== 'word' && piece.kind !== 'text') || !isPrivateName(nameOf(piece))) continue;
    const from = valueOf(pieces, i);
    if (from === undefined) continue;
    const end = afterValue(pieces, from);
    hide(pieces.slice(from, end).filter(isLiteral));
    const given = pieces[from];
    if (isComment && given && isMark(pieces[from - 1], ':', '=')) spans.push([given.start, given.start + (/^[^\s,;]+/.exec(text.slice(given.start))?.[0].length ?? 0)]);
    i = Math.max(i, end - 1);
  }
  for (const comment of comments) {
    const inner = comment.text.replace(COMMENT_MARKS, (mark) => ' '.repeat(mark.length));
    spans.push(...codeSecrets(inner, true).map(([a, b]): Span => [a + comment.start, b + comment.start]));
  }
  return spans.sort(([a], [b]) => a - b);
}
