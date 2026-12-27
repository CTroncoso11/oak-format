import { tokenize } from '../dsl/lexer.js';
import { definitionWords } from '../dsl/look.js';
import { DIAGRAM_TYPES, includes } from '../dsl/vocab.js';
import { FORMAT_MAX } from '../model/look/rules.js';
import { isAlike } from '../near.js';
import { COLUMN_TYPES } from '../model/data/types.js';
import { indentOf, isEmpty } from './lines.js';
import { familyOf } from './suggest/families.js';

/* What a line that nobody understands was going to say, as far as the lines after it tell. */

export const PAGES = 'pages';
const TYPES: readonly string[] = [...DIAGRAM_TYPES, PAGES];

export const firstWord = (raw: string | undefined): string | undefined => tokenize(raw ?? '').tokens[0]?.value;

/** Whether a line says the type of what is under it. */
export const isType = (raw: string): boolean => includes(TYPES, firstWord(raw));

const headWords = (type: string): readonly string[] => familyOf(type)?.headWord?.values ?? [];

/** The words that start lines in files of any type. */
const COMMON: readonly string[] = [...definitionWords(FORMAT_MAX), 'data', 'step', 'node'];

/** The words that start the lines of that type and not those of any. */
function wordsOf(type: string): readonly string[] {
  const family = familyOf(type);
  return type === PAGES ? ['page'] : [...(family?.keywords ?? []), ...Object.keys(family?.directives ?? {})].filter((word) => !COMMON.includes(word));
}

/** The fewest letters that can be another word badly written. */
const ALIKE_MIN = 3;

/** The types with the most of something, or all of them when none has any. */
function most(types: readonly string[], count: (type: string) => number): readonly string[] {
  const counts = types.map(count);
  const max = Math.max(...counts);
  return types.filter((_, i) => counts[i] === max);
}

/** The lines that can say the type in the place of one: of the type that it names or almost names; without a name, of those with the words of the lines after it. */
export function likelyTypes(raw: string, after: readonly string[]): string[] {
  const words = raw.toLowerCase().match(/[a-z]+/g) ?? [];
  const [first = ''] = words;
  const outer = Math.min(...after.filter((line) => !isEmpty(line)).map(indentOf));
  const starts = after.flatMap((line) => (indentOf(line) === outer ? (firstWord(line) ?? []) : []));
  const isNear = (type: string): boolean => first !== '' && (isAlike(first, type) || first.startsWith(type));
  const linesWith = (type: string, isWord: (start: string, word: string) => boolean): number => starts.filter((start) => wordsOf(type).some((word) => isWord(start, word))).length;
  const signs: readonly ((type: string) => number)[] = [
    (type) => Number(words.some((word) => word === type || headWords(type).includes(word))),
    (type) => Number(first.length >= ALIKE_MIN && isNear(type)),
    (type) => linesWith(type, (start, word) => start === word),
    (type) => Number(isNear(type)),
    (type) => linesWith(type, (start, word) => start.length >= ALIKE_MIN && isAlike(start, word)),
  ];
  const types = signs.reduce(most, TYPES);
  // Any text is an idea of a mind map, so nothing would look wrong in it.
  const sure = types.length > 1 ? types.filter((type) => type !== 'mindmap') : types;
  return sure.flatMap((type) => {
    if (type === 'topic') return [`${type} x-0`];
    const kinds = headWords(type);
    const own = words.filter((word) => kinds.includes(word));
    return kinds.length === 0 ? [type] : (own.length > 0 ? own : kinds).map((kind) => `${type} ${kind}`);
  });
}

export const withFormat = (head: string, format: number): string => `${head} ${head === PAGES ? `[format: ${format}]` : `format ${format}`}`;

/** The value that is there the most times; the last one of those that are the same times. */
function commonest<T>(values: readonly T[]): T | undefined {
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort(([, a], [, b]) => a - b).at(-1)?.[0];
}

/** What a line has between its commas, after its first word. */
const cellsOf = (raw: string): string[] =>
  raw
    .trim()
    .replace(/^\w+\s*/, '')
    .replace(/"(?:\\.|[^"\\])*"/g, 'text')
    .split(',');

function typeOf(cell: string): string {
  if (/^\s*-?[\d.]+\s*$/.test(cell)) return 'number';
  return /^\s*(?:true|false)\s*$/.test(cell) ? 'bool' : 'text';
}

/** The columns that the rows of a table seem to have: as many as most of them, each one of the type that is written or that of the most of its cells. */
export function likelyColumns(raw: string, rows: readonly string[]): string {
  const written = cellsOf(raw).map((cell) => cell.trim().split(/\s+/).at(-1) ?? '');
  const cells = rows.map(cellsOf);
  const count = commonest([...cells.map(({ length }) => length), written.length]) ?? written.length;
  const typeAt = (at: number): string => {
    const own = written.length === count ? written[at] : undefined;
    if (includes(COLUMN_TYPES, own)) return own;
    const types = cells.flatMap((row) => (row[at] === undefined || row[at].trim() === 'none' ? [] : [typeOf(row[at])]));
    // Almost all can be a text, so it only wins when it is more than the rest.
    return commonest([...types.filter((type) => type === 'text'), ...types.filter((type) => type !== 'text')]) ?? 'text';
  };
  return `columns ${Array.from({ length: count }, (_, at) => `c${at} ${typeAt(at)}`).join(', ')}`;
}
