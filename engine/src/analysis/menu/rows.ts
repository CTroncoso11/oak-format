import { isArrowTok, isPunct } from '../../dsl/context.js';
import type { Token } from '../../dsl/lexer.js';
import { PARTICIPANT_KINDS } from '../../dsl/vocab.js';
import { boxWords } from '../suggest/families.js';
import type { Facts } from '../suggest/facts.js';
import { outlineOf, type LineKind, type Visit } from '../suggest/outline.js';
import type { Spot } from '../suggest/spot.js';
import { tailStart } from '../suggest/tail.js';
import type { TextEdit } from '../types.js';

/* The lines that the file has already, to write in them from another place. */

export interface Row {
  visit: Visit;
  /** The offset of its first letter. */
  start: number;
}

/** The lines of the diagram that has the caret. */
export function allRowsOf(text: string, { env }: Spot): Row[] {
  const starts = [0];
  for (let at = text.indexOf('\n'); at >= 0; at = text.indexOf('\n', at + 1)) starts.push(at + 1);
  return outlineOf(text)
    .filter((visit) => visit.env.page === env?.page)
    .map((visit) => ({ visit, start: starts[visit.line.no - 1] ?? 0 }));
}

/** The same without the one that is being written. */
export const rowsOf = (text: string, spot: Spot): Row[] => allRowsOf(text, spot).filter(({ start }) => start !== spot.start);

const NAMED: readonly LineKind[] = ['box', 'zone', 'entity', 'class', 'participant'];
const KIND_WORDS = ['zone', 'lane', 'entity', 'class', 'namespace', ...PARTICIPANT_KINDS];

const isKind = (word: string, type: string): boolean => KIND_WORDS.includes(word) || boxWords(type).includes(word);

/** The place of the name of a new thing, also of one that the diagram does not have yet. */
export function idAt({ visit: { line } }: Row, type: string): number {
  const [first, second] = line.tokens;
  return first && second?.kind === 'word' && isKind(first.value, type) ? 1 : 0;
}

/** The place of the name among the words of a line that makes something. */
export function nameAt({ visit }: Row, { type }: Facts, names: ReadonlySet<string>): number {
  if (!NAMED.includes(visit.kind)) return -1;
  const { tokens } = visit.line;
  const isName = (at: number): boolean => {
    const word = tokens[at]?.value.replace(/\?$/, '') ?? '';
    return tokens[at]?.kind !== 'punct' && names.has(word);
  };
  const first = tokens[0]?.value ?? '';
  return isKind(first, type) && isName(1) ? 1 : isName(0) ? 0 : -1;
}

export interface ArrowRow {
  row: Row;
  from: string;
  to: string;
}

/** The lines with only one connection. */
export function arrowRows(rows: readonly Row[]): ArrowRow[] {
  return rows.flatMap((row) => {
    const { tokens } = row.visit.line;
    const [from, arrow, to] = tokens;
    const isOne = row.visit.kind === 'edge' && from && to && (arrow?.value === '->' || arrow?.value === '<->') && !tokens.slice(2).some((tok) => isArrowTok(tok));
    return isOne ? [{ row, from: from.value, to: to.value }] : [];
  });
}

interface Tail {
  /** Where the words of the line end. */
  end: number;
  open?: Token;
  close?: Token;
  isEmpty: boolean;
  words: readonly Token[];
}

/** Undefined for a line whose brackets go on in others, or that is wrong. */
export function tailOf({ visit: { line } }: Row): Tail | undefined {
  const { tokens, block, lexErrors } = line;
  if (block !== undefined || lexErrors.length > 0) return undefined;
  const at = tailStart(tokens, 1);
  const last = tokens[at - 1];
  if (!last) return undefined;
  const open = tokens[at];
  if (!open || !isPunct(open, '[')) return { end: last.end, isEmpty: true, words: [] };
  let depth = 0;
  for (let i = at; i < tokens.length; i++) {
    const tok = tokens[i];
    if (isPunct(tok, '[') || isPunct(tok, '{')) depth++;
    else if (isPunct(tok, ']') || isPunct(tok, '}')) depth--;
    if (depth === 0 && tok) return { end: last.end, open, close: tok, isEmpty: i === at + 1, words: tokens.slice(at + 1, i) };
  }
  return undefined;
}

export const hasKey = (row: Row, key: string): boolean => tailOf(row)?.words.some(({ value }) => value === key || value.startsWith(`${key}:`)) ?? true;

/** Writes at the end of the brackets of a line, or gives it some. */
export function inTail(row: Row, written: string): TextEdit | undefined {
  const tail = tailOf(row);
  if (!tail) return undefined;
  const at = row.start + (tail.close?.start ?? tail.end);
  return { from: at, to: at, insert: tail.close ? `${tail.isEmpty ? '' : ', '}${written}` : ` [${written}]` };
}

const isUnder = ({ holder }: Visit, top: Visit): boolean => holder !== undefined && (holder === top || isUnder(holder, top));

/** The offset where a line ends, with all that it holds. */
export function endWithin(rows: readonly Row[], { visit, start }: Row): number {
  const last = rows.filter((row) => isUnder(row.visit, visit)).at(-1);
  const end = last ? last.start + last.visit.line.raw.trimEnd().length : 0;
  return Math.max(end, start + visit.line.raw.trimEnd().length);
}
