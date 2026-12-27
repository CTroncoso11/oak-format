import { tokenize } from '../dsl/lexer.js';

/** How many letters of space a line starts with. */
export const indentOf = (raw: string): number => raw.length - raw.trimStart().length;

export const isBlank = (raw: string | undefined): boolean => raw === undefined || raw.trim() === '';

/** Nothing is read in it. */
export const isEmpty = (raw: string | undefined): boolean => isBlank(raw) || (raw ?? '').trimStart().startsWith('#');

/** The line that holds another one: the last one before it that starts more to the left. */
export function holderOf(lines: readonly string[], line: number): number | undefined {
  const indent = indentOf(lines[line] ?? '');
  for (let i = line - 1; i >= 0 && indent > 0; i--) if (!isEmpty(lines[i]) && indentOf(lines[i] ?? '') < indent) return i;
  return undefined;
}

/** All the lines that hold another one, from the outside in. */
export function holdersOf(lines: readonly string[], line: number): number[] {
  const holders: number[] = [];
  for (let at = holderOf(lines, line); at !== undefined; at = holderOf(lines, at)) holders.unshift(at);
  return holders;
}

/** The last line that one holds, itself when it holds none. It looks at no more than `max` after it. */
export function lastInside(lines: readonly string[], line: number, max = Infinity): number {
  const indent = indentOf(lines[line] ?? '');
  let last = line;
  for (let i = line + 1; i < lines.length && i - line <= max; i++) {
    if (isEmpty(lines[i])) continue;
    if (indentOf(lines[i] ?? '') <= indent) break;
    last = i;
  }
  return last;
}

/** The last line of the block that a line is in. */
export function lastBeside(lines: readonly string[], line: number): number {
  const holder = holderOf(lines, line);
  return holder === undefined ? lines.length - 1 : lastInside(lines, holder);
}

/** The nearest line with something in it, going one way. */
export function nextTo(lines: readonly string[], line: number, by: 1 | -1): string {
  let at = line + by;
  while (at >= 0 && at < lines.length && isEmpty(lines[at])) at += by;
  return lines[at] ?? '';
}

/** The line that says the type of the file. */
export const headOf = (lines: readonly string[]): number => lines.findIndex((raw) => tokenize(raw).tokens.length > 0);
