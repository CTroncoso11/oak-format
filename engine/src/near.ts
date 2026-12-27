import { dslTexts } from './i18n/dsl.js';
import { suggest } from './suggest.js';

/* The word that a person meant. */

/** The word that a message already suggests. */
export function suggestedIn(message: string): string | undefined {
  const [before = '', after = ''] = dslTexts().didYouMean('\0').split('\0');
  const at = message.lastIndexOf(before);
  const end = message.indexOf(after, at + before.length);
  return at < 0 || end < 0 ? undefined : message.slice(at + before.length, end);
}

/** A message without the word that it suggests, which depends on what else is in the file. */
export function withoutSuggestion(message: string): string {
  const word = suggestedIn(message);
  return word === undefined ? message : message.replace(dslTexts().didYouMean(word), '');
}

/** The fewest letters that say what a word starts with. */
const START_MIN = 3;

/** Whether one word can be the other badly written: two letters that change make another word of a short one. */
export function isAlike(word: string, other: string): boolean {
  if (word !== '' && other.toLowerCase().startsWith(word.toLowerCase())) return true;
  const left = [...other.toLowerCase()];
  const shared = [...word.toLowerCase()].filter((letter) => {
    const at = left.indexOf(letter);
    if (at >= 0) left.splice(at, 1);
    return at >= 0;
  }).length;
  return shared * 3 >= Math.max(word.length, other.length) * 2;
}

/** Whether two letters side by side changed their places, which is the most common slip. */
function isSwapped(word: string, other: string): boolean {
  const at = [...word].findIndex((letter, i) => letter !== other[i]);
  return at >= 0 && word.slice(0, at) + (word[at + 1] ?? '') + (word[at] ?? '') + word.slice(at + 2) === other;
}

/** The nearest of the options, or the only one that starts with what is written. */
export function nearest(word: string, options: readonly string[]): string | undefined {
  const near = options.find((option) => isSwapped(word, option)) ?? suggestedIn(suggest(word, options));
  if (near !== undefined && near !== word && isAlike(word, near)) return near;
  const longer = word.length < START_MIN ? [] : options.filter((option) => option !== word && option.toLowerCase().startsWith(word.toLowerCase()));
  return longer.length === 1 ? longer[0] : undefined;
}
