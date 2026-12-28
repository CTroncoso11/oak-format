import { suggestTexts } from '../../i18n/suggest.js';
import { BRAND_PREFIX } from '../../model/icons/names.js';
import { OWN_PREFIX } from '../../model/icons/own.js';
import { stripMarks } from '../../model/search.js';
import type { Picture, Suggestion } from '../types.js';

/** Something that can go in a place, before it is cut to what is written there. */
export interface Option extends Omit<Suggestion, 'insert'> {
  /** The label, when it is missing. */
  insert?: string;
  /** Other words that find it. */
  search?: string;
  /** What goes in alone where the line has more after it, for one that brings a whole line. */
  word?: string;
}

type GlyphName = Extract<Picture, { kind: 'glyph' }>['name'];
export const glyph = (name: GlyphName): Picture => ({ kind: 'glyph', name });
export const icon = (name: string): Picture => ({ kind: 'icon', name });

/** `start` and `end`, with the caret between them. */
export const around = (label: string, start: string, end: string, help: string, picture: Picture): Option => ({ label, insert: start + end, back: end.length, help, picture });

/** Empty quotes to fill. */
export const quotes = (help = suggestTexts().text): Option => around('"…"', '"', '"', help, glyph('text'));

const HELP_MAX = 30;
/** The short words of a help, `para` or `with`, say nothing of what they are in. */
const HELP_WORD_MIN = 5;
const ITEMS_MAX = 60;

export const clip = (text: string): string => (text.length > HELP_MAX ? `${text.slice(0, HELP_MAX - 1).trimEnd()}…` : text);
export const plain = (text: string): string => stripMarks(text.toLowerCase());
const wordsIn = (text: string): string[] => plain(text).split(/[^\p{L}\p{N}]+/u);

const withoutPrefix = (label: string): string => [OWN_PREFIX, BRAND_PREFIX].reduce((name, prefix) => (name.startsWith(prefix) ? name.slice(prefix.length) : name), label);

/** 0 when it starts with the text, 1 when it has it inside, 2 when only its help or its other words do. */
export function rankOf({ label, help, search = '' }: Option, written: string): number | undefined {
  const name = plain(label);
  if (name.startsWith(written) || withoutPrefix(name).startsWith(written)) return 0;
  if (name.includes(written)) return 1;
  const words = [...wordsIn(help).filter(({ length }) => length >= HELP_WORD_MIN), ...wordsIn(search)];
  return written.length > 1 && words.some((word) => word.startsWith(written)) ? 2 : undefined;
}

/** The options that go with what is written, the best first. When one of them is already written, the help of the others says nothing. */
export function best(options: readonly Option[], written: string): Suggestion[] {
  const text = plain(written);
  const isWhole = text !== '' && options.some(({ label }) => plain(label) === text);
  const ranks: Option[][] = [[], [], []];
  const seen = new Set<string>();
  for (const option of options) {
    const rank = text === '' ? 0 : rankOf(option, text);
    if (rank === undefined || seen.has(option.label) || (isWhole && rank === 2)) continue;
    seen.add(option.label);
    ranks[rank]?.push(option);
  }
  return ranks
    .flat()
    .slice(0, ITEMS_MAX)
    .map(({ label, insert = label, help, picture, back, more }) => ({ label, insert, help: clip(help), picture, ...(back ? { back } : {}), ...(more ? { more } : {}) }));
}
