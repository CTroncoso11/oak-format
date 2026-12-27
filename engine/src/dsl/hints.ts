import { DURATION } from '../model/duration.js';
import type { Diagnostic } from '../source-map.js';
import { nearest } from '../near.js';
import type { SourceLine, Token } from './lexer.js';

/** Replaces the text between two places of a line, counted from 0. */
export interface LineEdit {
  /** Its number. Without it, the line of the error. */
  line?: number;
  from: number;
  to: number;
  insert: string;
}

/** What puts an error right, when there is only one answer. `text` is what it writes. */
export interface Hint {
  kind: 'use' | 'add' | 'remove' | 'close';
  text: string;
  edits: LineEdit[];
}

export interface ReadError extends Diagnostic {
  hints?: Hint[];
}

export const usesInstead = (tok: Token, text: string): Hint => ({ kind: 'use', text, edits: [{ from: tok.start, to: tok.end, insert: text }] });

/** An arrow of another language, as this one writes it; undefined when it is not known where it points. */
export function arrowHint(tok: Token | undefined, right: string, both?: string): Hint | undefined {
  if (!tok || tok.kind !== 'word' || !/>$|[-=.]$/.test(tok.value)) return undefined;
  if (tok.value.startsWith('<')) return both && tok.value.endsWith('>') ? usesInstead(tok, both) : undefined;
  return usesInstead(tok, right);
}

/** The word of `known` that was meant, for a message that does not say it. One letter does not say which. */
export function nearHint(tok: Token | undefined, known: readonly string[]): Hint | undefined {
  const word = tok?.kind === 'word' && tok.value.length > 1 ? nearest(tok.value, known) : undefined;
  return tok && word !== undefined ? usesInstead(tok, word) : undefined;
}

const adds = (at: number, text: string, insert = text): Hint => ({ kind: 'add', text, edits: [{ from: at, to: at, insert }] });

export const addsAfter = (tok: Token, text: string, insert = text): Hint => adds(tok.end, text, insert);
export const addsBefore = (tok: Token, text: string, insert = text): Hint => adds(tok.start, text, insert);

const isTok = (tok: Token | undefined, value: string): boolean => tok?.kind === 'punct' && tok.value === value;

/** Takes away these tokens, with the comma that joined them to the others or the brackets that had nothing else. */
export function removes({ tokens }: Pick<SourceLine, 'tokens'>, first: Token, last: Token = first): Hint {
  const from = tokens.findIndex(({ end }) => end > first.start);
  const to = tokens.filter(({ start }) => start < last.end).length - 1;
  const cut = (a: number, b: number): Hint => ({ kind: 'remove', text: '', edits: [{ from: a, to: b, insert: '' }] });
  if (first === last && isTok(first, ',')) return cut(first.start, first.end);
  const [before, after] = [tokens[from - 1], tokens[to + 1]];
  if (before && isTok(before, ',')) return cut(before.start, last.end);
  if (after && isTok(after, ',')) return cut(first.start, tokens[to + 2]?.start ?? after.end);
  if (before && after && isTok(before, '[') && isTok(after, ']')) return cut(tokens[from - 2]?.end ?? before.start, after.end);
  return cut(before?.end ?? first.start, last.end);
}

/** A small number without its unit is of seconds and a big one of milliseconds; between them, only the person knows. */
const SECONDS_MAX = 20;
const MILLISECONDS_MIN = 100;

/** What makes a time of `2`, `800` or `1 s`. */
export function fixesTime(first: Token, last: Token = first): Hint | undefined {
  if (first.kind !== 'word') return undefined;
  if (last.start > first.start) {
    const text = `${first.value}${last.value}`;
    return DURATION.test(text) ? { kind: 'use', text, edits: [{ from: first.start, to: last.end, insert: text }] } : undefined;
  }
  const amount = /^\d+(\.\d+)?$/.test(first.value) ? Number(first.value) : 0;
  if (amount === 0 || (amount > SECONDS_MAX && amount < MILLISECONDS_MIN)) return undefined;
  return addsAfter(first, amount <= SECONDS_MAX ? 's' : 'ms');
}
