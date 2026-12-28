import { menuTexts } from '../../i18n/menu.js';
import { stripMarks } from '../../model/search.js';
import { ownOf } from '../suggest/own.js';
import { clip, rankOf, type Option } from '../suggest/option.js';
import type { MenuItem, MenuWay } from '../types.js';

/** An item before it is known whether it is what a person looks for. */
export interface Entry extends MenuItem {
  /** Other words that find it, besides its label and its title. */
  search?: string;
  /** Its ways are also looked through: `mongo` finds a database. */
  hasFoundWays?: true;
}

export interface Group {
  title: string;
  entries: Entry[];
  /** Things of the file, which can be many. */
  isLong?: true;
}

export const group = (title: string, entries: Entry[], isLong?: true): Group => ({ title, entries, ...(isLong ? { isLong } : {}) });

const HELP_WORD_MIN = 5;
const longWords = (help: string): string => help.split(/[^\p{L}\p{N}]+/u).filter(({ length }) => length >= HELP_WORD_MIN).join(' ');

/** A suggestion with the name that its word has for a person. */
export function entryOf({ label, insert = label, help, picture, back, more, search = '' }: Option, title = ownOf(menuTexts().words, label)): Entry {
  return { label, insert, help: clip(help), picture, search: `${longWords(help)} ${search} ${ownOf(menuTexts().wordSearch, label) ?? ''}`, ...(title === undefined ? {} : { title }), ...(back ? { back } : {}), ...(more ? { more } : {}) };
}

const NEVER = 3;
const rankWith = (label: string, search: string, written: string): number => rankOf({ label, help: '', search, picture: { kind: 'glyph', name: 'word' } }, written) ?? NEVER;

interface Found {
  entry: Entry;
  rank: number;
}

function foundIn(entry: Entry, written: string): Found {
  const own = Math.min(rankWith(entry.label, entry.search ?? '', written), entry.title === undefined ? NEVER : rankWith(entry.title, '', written));
  const way = entry.hasFoundWays ? (entry.ways ?? []).findIndex(({ label }, i) => i > 0 && rankWith(label, '', written) < 2) : -1;
  return way > 0 && own > 1 ? { entry: withWay(entry, way), rank: 1 } : { entry, rank: own };
}

function withWay(entry: Entry, way: number): Entry {
  const picked: MenuWay | undefined = entry.ways?.[way];
  return picked ? { ...entry, way } : entry;
}

export const plainText = (text: string): string => stripMarks(text.trim().toLowerCase());

/** Of each group what is looked for, the best first; the groups in the order of their best one when `isSorted`. */
export function lookedFor(groups: readonly Group[], said: string, isSorted: boolean): Group[] {
  const written = plainText(said);
  if (written === '') return groups.filter(({ entries }) => entries.length > 0);
  const found = groups.flatMap((own) => {
    const hits = own.entries.map((entry) => foundIn(entry, written)).filter(({ rank }) => rank < NEVER).sort((a, b) => a.rank - b.rank);
    const [first] = hits;
    return first ? [{ own, hits, rank: first.rank }] : [];
  });
  const isWhole = found.some(({ hits }) => hits.some(({ entry }) => plainText(entry.label) === written || plainText(entry.title ?? '') === written));
  const kept = isWhole ? found.map((one) => ({ ...one, hits: one.hits.filter(({ rank }) => rank < 2) })).filter(({ hits }) => hits.length > 0) : found;
  if (isSorted) kept.sort((a, b) => a.rank - b.rank);
  return kept.map(({ own, hits }) => ({ ...own, entries: hits.map(({ entry }) => entry) }));
}
