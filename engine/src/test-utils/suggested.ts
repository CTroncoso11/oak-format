import { suggestAt } from '../analysis/suggest-at.js';
import type { Suggestions } from '../analysis/types.js';

/** What is offered where the bar is. */
export function suggestedAt(marked: string): Suggestions | undefined {
  const caret = marked.indexOf('|');
  return suggestAt(marked.slice(0, caret) + marked.slice(caret + 1), caret);
}

export const offered = (marked: string): string[] | undefined => suggestedAt(marked)?.items.map(({ label }) => label);

/** The text after one of the suggestions is taken, with the bar where the caret stays. */
export function taken(marked: string, label: string): string | undefined {
  const found = suggestedAt(marked);
  const item = found?.items.find((option) => option.label === label);
  if (!found || !item) return undefined;
  const text = marked.replace('|', '');
  const caret = item.insert.length - (item.back ?? 0);
  return `${text.slice(0, found.from)}${item.insert.slice(0, caret)}|${item.insert.slice(caret)}${text.slice(found.to)}`;
}
