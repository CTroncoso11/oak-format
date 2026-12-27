import { LOCKED_WORD, isPunct } from '../../dsl/context.js';
import type { Token } from '../../dsl/lexer.js';

const isOpen = (tok: Token | undefined): boolean => isPunct(tok, '[') || isPunct(tok, '{');
const isClose = (tok: Token | undefined): boolean => isPunct(tok, ']') || isPunct(tok, '}');

/** The place of the brackets that are still open at the end of these tokens, from the outer one. */
export function openAt(tokens: readonly Token[]): number[] {
  const open: number[] = [];
  tokens.forEach((tok, i) => {
    if (isOpen(tok)) open.push(i);
    else if (isClose(tok)) open.pop();
  });
  return open;
}

/** The bracket that the one in `close` closes, or -1. */
export function openerOf(tokens: readonly Token[], close: number): number {
  let depth = 0;
  for (let i = close; i >= 0; i--) {
    if (isClose(tokens[i])) depth++;
    else if (isOpen(tokens[i]) && --depth === 0) return i;
  }
  return -1;
}

/** Where the place of a box starts, `@ x,y` or `@ x,y locked`, when it is the last thing before `end`. */
function placeStart(tokens: readonly Token[], end: number): number | undefined {
  const last = end - (tokens[end - 1]?.value === LOCKED_WORD ? 1 : 0);
  return [last - 4, last - 2, last - 1].find((at) => at > 0 && isPunct(tokens[at], '@'));
}

/** Where the text of a line ends and its brackets and its place start, also while they are being written. */
export function tailStart(tokens: readonly Token[], from: number): number {
  let end = openAt(tokens).find((at) => at >= from) ?? tokens.length;
  for (;;) {
    const at = isPunct(tokens[end - 1], ']') ? openerOf(tokens, end - 1) : (placeStart(tokens, end) ?? -1);
    if (at < from) return end;
    end = at;
  }
}
