import type { Menu, MenuItem, TextEdit, Writing } from '../analysis/types.js';

/** A text and the place of its caret. */
export interface Written {
  text: string;
  caret: number;
}

/** The text of a file with `|` where the caret is. */
export function atCaret(marked: string): Written {
  const caret = marked.indexOf('|');
  return { text: marked.slice(0, caret) + marked.slice(caret + 1), caret };
}

/** Writes a choice of the menu, in its place and in the others. */
export function chosen(text: string, { from, to }: Pick<Menu, 'from' | 'to'>, { insert, back = 0, also = [], isAway }: Writing): Written {
  const own: TextEdit = { from, to, insert };
  const target = isAway ? (also[0] ?? own) : own;
  let made = '';
  let last = 0;
  let caret = 0;
  for (const edit of [own, ...also].sort((a, b) => a.from - b.from)) {
    made += text.slice(last, edit.from) + edit.insert;
    last = edit.to;
    if (edit === target) caret = made.length - back;
  }
  return { text: made + text.slice(last), caret };
}

export const nameOf = ({ title, label }: MenuItem): string => title ?? label;
