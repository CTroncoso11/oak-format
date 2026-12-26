import { boxContentWords } from '../../i18n/box-content.js';
import { columnAt } from '../../model/data/rows.js';
import type { Cell, Column, Dataset } from '../../model/data/types.js';
import type { SeenRows } from '../../scene/content/types.js';
import { TABLE, rowsSeen, type BoxContent } from '../../size/arch-content.js';
import { measure, type TextStyle } from '../../text.js';
import { drawLang } from '../../words.js';
import { decimalsOf, ellipsize, formatNumber } from '../chart-common.js';
import { r } from '../geometry.js';
import { contentText } from './content-text.js';

/* A live table: the last rows of a dataset, in a place whose size never changes. All is counted from its corner. */

const CELL_TEXT = { size: 10 } as const satisfies TextStyle;
const HEAD_TEXT = { size: 9, weight: 600 } as const satisfies TextStyle;
const CELL_PAD = 5;
/** The narrowest that a column gets while others have room to give. */
const COLUMN_LEAST = 24;
/** A key or a year has no thousands; an amount as long as these does. */
const GROUPED_FROM = 10_000;

interface ColumnView {
  /** Its place in the rows of the dataset. */
  at: number;
  column: Column;
  x: number;
  width: number;
}

export interface TableView {
  columns: readonly ColumnView[];
  width: number;
  /** The rows that are seen at once, and how high each one is. */
  rows: number;
  pitch: number;
  title?: string;
}

export function cellText(cell: Cell | undefined, isKey = false): string {
  if (cell === null || cell === undefined) return '—';
  if (typeof cell === 'boolean') return boxContentWords()[cell ? 'yes' : 'no'];
  if (typeof cell === 'string') return cell.replace(/\s+/g, ' ');
  const written = formatNumber(cell, decimalsOf(cell));
  return isKey || Math.abs(cell) < GROUPED_FROM ? written.split(drawLang() === 'en' ? ',' : '.').join('') : written;
}

/** The most that each one can have, so that the longest ones give the room that is missing. */
function fitWidths(asked: readonly number[], total: number): number[] {
  const sum = asked.reduce((all, one) => all + one, 0);
  if (sum <= total) return asked.map((one) => (one * total) / sum);
  const least = Math.min(COLUMN_LEAST, total / asked.length);
  let [low, high] = [least, Math.max(...asked)];
  for (let i = 0; i < 24; i++) {
    const most = (low + high) / 2;
    if (asked.reduce((all, one) => all + Math.min(one, most), 0) > total) high = most;
    else low = most;
  }
  const given = asked.map((one) => Math.min(one, low));
  const over = (total - given.reduce((all, one) => all + one, 0)) / asked.length;
  return given.map((one) => one + over);
}

/** The columns come from the rows that the dataset starts with, so they stay in their place. */
export function tableView(set: Dataset | undefined, { show, rows }: Pick<BoxContent, 'show' | 'rows'>, width: number, look: { pitch?: number; title?: string } = {}): TableView {
  const asked = set ? (show ? [...new Set(show.map((name) => columnAt(set, name)))].filter((at) => at >= 0) : set.columns.slice(0, TABLE.usualColumns).map((_, at) => at)) : [];
  const seen = asked.flatMap((at) => set?.columns[at] ? [{ at, column: set.columns[at] }] : []);
  const wishes = seen.map(({ at, column }) => Math.max(measure(column.name, HEAD_TEXT), ...(set?.rows ?? []).map((row) => measure(cellText(row[at], at === 0), CELL_TEXT))) * 1.05 + CELL_PAD * 2);
  const widths = seen.length === 0 ? [] : fitWidths(wishes, width);
  let x = 0;
  const columns = seen.map((one, i) => {
    const own = widths[i] ?? 0;
    const view = { ...one, x, width: own };
    x += own;
    return view;
  });
  return { columns, width, rows: rowsSeen({ rows }), pitch: look.pitch ?? TABLE.row, ...(look.title ? { title: look.title } : {}) };
}

/** How a row is seen besides its cells. */
export interface PaintedRow {
  row: readonly Cell[];
  /** Its place, in rows from the first one. */
  at: number;
  opacity?: number;
  /** Pixels to the side. */
  shift?: number;
  mark?: 'new' | 'gone' | 'chosen';
  /** The columns that have just changed. */
  changed?: ReadonlySet<number>;
  /** They still show the value before. */
  isOld?: boolean;
}

const MARKS = { new: ['+', 'var(--ok)', 'var(--ok-soft)'], gone: ['−', 'var(--risk)', 'var(--risk-soft)'], chosen: ['', 'var(--accent)', 'var(--prop-soft)'] } as const;

const tenths = (v: number): number => Math.round(v * 10) / 10;

function drawRow({ columns, width, pitch }: TableView, top: number, { row, at, opacity = 1, shift = 0, mark, changed, isOld }: PaintedRow): string {
  if (opacity <= 0) return '';
  const y = tenths(top + at * pitch);
  const base = tenths(y + pitch / 2 + CELL_TEXT.size * 0.35);
  const [sign, tone, soft] = mark ? MARKS[mark] : [];
  const back = mark ? `<rect x="0" y="${r(y + 1)}" width="${r(width)}" height="${r(pitch - 2)}" rx="3" style="fill:${soft}"/><rect x="0" y="${r(y + 1)}" width="2.5" height="${r(pitch - 2)}" rx="1" style="fill:${tone}"/>` : '';
  const cells = columns.map(({ at: cell, column, x, width: own }, i) => {
    const isNumber = column.type === 'number';
    const isChanged = changed?.has(cell) === true;
    const text = ellipsize(cellText(row[cell], cell === 0), own - CELL_PAD * 2, CELL_TEXT);
    const fill = isChanged ? (isOld ? 'var(--risk)' : 'var(--ink)') : cell === 0 || row[cell] === null ? 'var(--muted)' : 'var(--ink)';
    const flash = isChanged ? `<rect x="${r(x + 1)}" y="${r(y + 2)}" width="${r(own - 2)}" height="${r(pitch - 4)}" rx="3" style="fill:${isOld ? 'var(--risk-soft)' : 'var(--ok-soft)'};stroke:${isOld ? 'var(--risk)' : 'var(--ok)'};stroke-width:1"/>` : '';
    const signed = i === 0 && sign ? contentText(-1, base, sign, { weight: 700, fill: tone, anchor: 'end' }) : '';
    return `${signed}${flash}${contentText(isNumber ? x + own - CELL_PAD : x + CELL_PAD, base, text, { fill, ...(isNumber ? { anchor: 'end' } : {}), ...(isChanged && !isOld ? { weight: 700 } : {}), ...(mark === 'gone' || (isChanged && isOld) ? { strike: true } : {}) })}`;
  });
  const attrs = `${opacity < 1 ? ` opacity="${Math.round(opacity * 100) / 100}"` : ''}${shift === 0 ? '' : ` transform="translate(${tenths(shift)} 0)"`}`;
  return `<g${attrs}>${back}${cells.join('')}</g>`;
}

function drawHead({ columns, width, title }: TableView, note: string): string {
  const base = TABLE.more + TABLE.header / 2 + HEAD_TEXT.size * 0.35;
  const names = columns.map(({ column: { name, type }, x, width: own }) => {
    const isNumber = type === 'number';
    return contentText(isNumber ? x + own - CELL_PAD : x + CELL_PAD, base, ellipsize(name, own - CELL_PAD * 2, HEAD_TEXT), { size: HEAD_TEXT.size, weight: HEAD_TEXT.weight, fill: 'var(--muted)', ...(isNumber ? { anchor: 'end' } : {}) });
  });
  const line = TABLE.more + TABLE.header - 1;
  const room = measure(note, HEAD_TEXT) + CELL_PAD * 3;
  return (
    (title ? contentText(CELL_PAD, 9, ellipsize(title, width - room, HEAD_TEXT), { size: 10, weight: 600 }) : '') +
    (note ? contentText(width - CELL_PAD, 9, note, { size: 9, fill: 'var(--muted)', anchor: 'end' }) : '') +
    names.join('') +
    `<path d="M0 ${line}H${r(width)}" style="fill:none;stroke:var(--line);stroke-width:1.5"/>`
  );
}

const nothing = ({ width, rows, pitch }: TableView, words: string): string =>
  contentText(width / 2, TABLE.more + TABLE.header + (rows * pitch) / 2 + 3, words, { fill: 'var(--muted)', anchor: 'middle' });

/** The rows as they are given: a moment of a change. */
export function drawPainted(view: TableView, note: string, painted: readonly PaintedRow[]): string {
  const top = TABLE.more + TABLE.header;
  return `<g font-size="${CELL_TEXT.size}">${drawHead(view, note)}${painted.length === 0 ? nothing(view, boxContentWords().noRows) : painted.map((row) => drawRow(view, top, row)).join('')}</g>`;
}

/** The first of the rows that are seen. */
export const firstSeen = ({ rows }: TableView, set: Dataset): number => Math.max(0, set.rows.length - rows);

export function noteOf(view: TableView, { set, marked }: SeenRows): string {
  const hidden = firstSeen(view, set);
  if (hidden === 0) return '';
  const chosen = marked?.filter((at) => at < hidden).length ?? 0;
  return chosen > 0 ? boxContentWords().moreChosen(hidden, chosen) : boxContentWords().more(hidden);
}

/** Those that `select` does not mark, while others are. */
const FADED = 0.32;

export function drawTable(view: TableView, seen: SeenRows | undefined): string {
  if (!seen || view.columns.length === 0) return `<g font-size="${CELL_TEXT.size}">${nothing(view, boxContentWords().noData)}</g>`;
  const { set, marked } = seen;
  const first = firstSeen(view, set);
  const chosen = marked && new Set(marked);
  return drawPainted(
    view,
    noteOf(view, seen),
    set.rows.slice(first).map((row, i): PaintedRow => ({ row, at: i, ...(chosen ? (chosen.has(first + i) ? { mark: 'chosen' } : { opacity: FADED }) : {}) })),
  );
}
