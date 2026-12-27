import { dslTexts } from '../i18n/dsl.js';
import { NONE_WORD, cellOfWord } from '../model/data/cells.js';
import type { Cell, Cells } from '../model/data/types.js';
import { isPunct, valueStart, type AttrItem, type Path } from './context.js';
import type { DocParser } from './document.js';
import { addsAfter, addsBefore, removes } from './hints.js';
import { formatAttrText, formatWord, quote, type SourceLine, type Token } from './lexer.js';
import { put, type JsonObject, type ParsedValue } from './values.js';

/* The values of a row, of a packet and of what an action looks for: `none` is null, and what does not say its type is a text. */

export interface WrittenCell {
  cell: Cell;
  first: Token;
  last: Token;
}

/** The tokens between two places of a line, cut at the commas. */
export function splitAtCommas(tokens: readonly Token[], start: number, end: number): Token[][] {
  const groups: Token[][] = [[]];
  for (const tok of tokens.slice(start, end)) {
    if (isPunct(tok, ',')) groups.push([]);
    else groups.at(-1)?.push(tok);
  }
  return groups;
}

function cellFrom(doc: DocParser, line: SourceLine, group: readonly Token[]): WrittenCell | undefined {
  const first = group[0];
  const last = group.at(-1);
  if (!first || !last) return undefined;
  if (first.kind === 'str') {
    if (group.length > 1) doc.error(line, dslTexts().context.extraAfterQuotes, group[1], last);
    return { cell: first.value, first, last };
  }
  return { cell: cellOfWord(line.raw.slice(first.start, last.end)), first, last };
}

/** `1001, Las Condes, "a, b", none` */
export function readCells(doc: DocParser, line: SourceLine, start: number, end: number): WrittenCell[] {
  const near = line.tokens[Math.max(0, start - 1)];
  if (!near || start >= end) return [];
  let at = start;
  return splitAtCommas(line.tokens, start, end).map((group) => {
    at += group.length;
    // The comma after an empty place, or the last one of the line.
    const comma = line.tokens[Math.min(at, end - 1)] ?? near;
    const isLast = at === end;
    at += 1;
    const found = cellFrom(doc, line, group);
    if (!found) doc.error(line, dslTexts().data.emptyCell, comma, undefined, [], [isLast ? addsAfter(comma, NONE_WORD, ` ${NONE_WORD}`) : addsBefore(comma, NONE_WORD, line.raw[comma.start - 1] === ' ' ? NONE_WORD : ` ${NONE_WORD}`)]);
    return found ?? { cell: null, first: near, last: near };
  });
}

const cellOfValue = (v: ParsedValue): Cell | undefined => (v.t !== 'scalar' ? undefined : v.bare ? cellOfWord(v.text) : v.text);

/** `estado: pagado, total: 10`, already cut in items. */
export function cellsOf(doc: DocParser, line: SourceLine, items: readonly AttrItem[], path: Path): JsonObject {
  const cells: JsonObject = {};
  for (const item of items) {
    const { key, flag, value, first, last } = item;
    if (key === undefined) {
      doc.error(line, dslTexts().context.missingValue(flag ?? ''), first, last);
      continue;
    }
    if (!value) continue;
    const cell = cellOfValue(value);
    if (cell === undefined) doc.error(line, dslTexts().data.badCell(key), valueStart(item), last);
    else if (Object.hasOwn(cells, key)) doc.error(line, dslTexts().data.repeatedName(key), first, undefined, [], [removes(line, first, last)]);
    else {
      put(cells, key, cell);
      doc.mark([...path, key], line, valueStart(item), last);
    }
  }
  return cells;
}

/* ---------- writing ---------- */

const bareText = (text: string): string => formatAttrText(text, true);

/** A cell that reads back the same where nothing says its type. */
export function formatCell(cell: Cell): string {
  if (cell === null) return NONE_WORD;
  if (typeof cell !== 'string') return String(cell);
  return cellOfWord(cell) === cell ? bareText(cell) : quote(cell);
}

/** A cell of a column of texts: only `none` needs quotes to be one. */
export const formatTextCell = (cell: Cell): string => (typeof cell !== 'string' ? formatCell(cell) : cell === NONE_WORD ? quote(cell) : bareText(cell));

export const formatCells = (cells: Cells, quoted: readonly string[] = []): string[] => Object.entries(cells).map(([key, cell]) => `${quoted.includes(key) ? quote(key) : formatWord(key)}: ${formatCell(cell)}`);
