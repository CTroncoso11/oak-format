import type { Dataset } from '../model/data/types.js';
import { tableRows, type TableLike } from '../model/table.js';
import { measure, wrap, type TextStyle } from '../text.js';
import { TABLE } from '../size/arch-content.js';
import { r, type Box } from './geometry.js';
import { cornerInset, rowsCorner, sliceD } from './geometry/paths.js';
import { drawTable, tableView, type TableView } from './nodes/table.js';
import { text } from './pen.js';
import { SHAPE_TEXT, lineHeight } from './text-style.js';

const CELL_PAD = 6;
const CELL_PAD_Y = 4;
const MIN_ROW = 24;
const HEADER_BAND = 28;
const LINE_H = lineHeight(SHAPE_TEXT.size);
const NORMAL_STYLE: TextStyle = { size: SHAPE_TEXT.size, weight: SHAPE_TEXT.weight };
const HEADER_STYLE: TextStyle = { size: SHAPE_TEXT.size, weight: 700 };

/** What the drawing of a table or list depends on, from the schema or as written in the document. */
interface TableShape extends TableLike {
  header?: unknown;
  listStyle?: unknown;
  radius?: unknown;
  table?: unknown;
  show?: unknown;
  tableRows?: unknown;
}

const LIVE_PAD = 8;
/** The lowest that a row of a live table is. */
const LIVE_ROW = 13;
const LIVE_USUAL = 5;

export interface LiveTable {
  view: TableView;
  /** Where its rows start, from the corner of the shape. */
  at: number;
  set?: Dataset;
}

/** A shape that shows the rows of a dataset; undefined for one with its own cells. The rows that it says always fit in it. */
export function liveTable({ kind, table, show, tableRows: asked }: TableShape, { width, height }: Pick<Box, 'width' | 'height'>, datasets: Readonly<Record<string, Dataset>> = {}): LiveTable | undefined {
  if (kind !== 'table' || typeof table !== 'string') return undefined;
  const set = Object.hasOwn(datasets, table) ? datasets[table] : undefined;
  const room = Math.max(LIVE_ROW, height - LIVE_PAD * 2 - TABLE.more - TABLE.header);
  const rows = Math.min(typeof asked === 'number' ? asked : LIVE_USUAL, Math.max(1, Math.floor(room / LIVE_ROW)));
  const names = Array.isArray(show) ? show.filter((name): name is string => typeof name === 'string') : undefined;
  return { view: tableView(set, { show: names, rows }, Math.max(1, width - LIVE_PAD * 2), { pitch: Math.min(TABLE.row * 1.5, room / rows), title: set?.title }), at: LIVE_PAD, ...(set ? { set } : {}) };
}

function drawLiveTable({ view, at, set }: LiveTable, box: Box, radius: number): string {
  return (
    `<rect class="sh-body" x="${r(box.x)}" y="${r(box.y)}" width="${r(box.width)}" height="${r(box.height)}"${radius > 0 ? ` rx="${r(radius)}"` : ''} data-body/>` +
    `<g transform="translate(${r(box.x + at)} ${r(box.y + at)})"><g data-slot="rows">${drawTable(view, set && { set })}</g></g>`
  );
}

/** How round a corner can be for a row of this height to keep its text inside. */
const CORNER_PER_ROW = 0.7;

function cleanWeights(raw: unknown, count: number): number[] {
  const values: readonly unknown[] = Array.isArray(raw) ? raw : [];
  if (values.length !== count) return Array.from({ length: count }, () => 1);
  return Array.from({ length: count }, (_, i) => {
    const value = values[i];
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 1;
  });
}

function spanSizes(total: number, weights: readonly number[], min: number): number[] {
  const n = weights.length;
  if (n === 0) return [];
  if (total <= n * min) return weights.map(() => total / n);
  const sizes = Array.from({ length: n }, () => min);
  const fixed = Array.from({ length: n }, () => false);
  let remaining = total;
  let remainingWeight = weights.reduce((sum, w) => sum + w, 0);
  for (let round = 0; round <= n; round++) {
    let changed = false;
    for (let i = 0; i < n; i++) {
      if (fixed[i]) continue;
      const weight = weights[i] ?? 1;
      if (remaining * (weight / remainingWeight) < min) {
        fixed[i] = true;
        remaining -= min;
        remainingWeight -= weight;
        changed = true;
      }
    }
    if (!changed) {
      for (let i = 0; i < n; i++) {
        if (fixed[i]) continue;
        sizes[i] = remaining * ((weights[i] ?? 1) / remainingWeight);
      }
      break;
    }
  }
  return sizes;
}

function offsets(start: number, sizes: readonly number[]): number[] {
  const out: number[] = [];
  let at = start;
  for (const size of sizes) {
    out.push(at);
    at += size;
  }
  return out;
}

function clipLine(line: string, width: number, style: TextStyle, force = false): string {
  const plain = line.replace(/…+$/, '');
  if (!force && measure(line, style) <= width + 0.01) return line;
  const ellipsis = '…';
  let lo = 0;
  let hi = plain.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const candidate = `${plain.slice(0, mid).trimEnd()}${ellipsis}`;
    if (measure(candidate, style) <= width) lo = mid;
    else hi = mid - 1;
  }
  const head = plain.slice(0, lo).trimEnd();
  return head.length > 0 ? `${head}${ellipsis}` : ellipsis;
}

function cellLines(value: string, width: number, style: TextStyle, maxLines: number): string[] {
  if (value === '') return [];
  const wrapped = wrap(value, Math.max(1, width), style).map((line) => clipLine(line, width, style));
  if (wrapped.length <= maxLines) return wrapped;
  const kept = wrapped.slice(0, maxLines);
  const lastIndex = kept.length - 1;
  kept[lastIndex] = clipLine(kept[lastIndex] ?? '', width, style, true);
  return kept;
}

function lineMarkup(cls: string, x1: number, y1: number, x2: number, y2: number): string {
  return `<line class="${cls}" x1="${r(x1)}" y1="${r(y1)}" x2="${r(x2)}" y2="${r(y2)}"/>`;
}

function listPrefix(style: unknown, itemNumber: number): string {
  if (style === 'bullet') return '• ';
  if (style === 'number') return `${itemNumber}. `;
  return '';
}

/** `datasets`: those of the diagram, for a live table. */
export function drawTableShape(shape: TableShape, box: Box, datasets?: Readonly<Record<string, Dataset>>): string {
  const cornerAsked = typeof shape.radius === 'number' ? rowsCorner({ radius: shape.radius }, 0, box.width, box.height) : 0;
  const live = liveTable(shape, box, datasets);
  if (live) return drawLiveTable(live, box, cornerAsked);
  const rows = tableRows(shape);
  const cols = rows[0]?.length ?? 1;
  const isList = shape.kind === 'list';
  const hasHeader = shape.header === true;

  const colWeights = cleanWeights(shape.colWidths, cols);
  const colWidths = spanSizes(box.width, colWeights, 0);
  const colX = offsets(box.x, colWidths);

  const rowWeights = cleanWeights(shape.rowHeights, rows.length);
  let rowHeights: number[];
  if (isList && hasHeader && rows.length > 0) {
    const headerH = Math.min(HEADER_BAND, box.height);
    const rest = rows.slice(1);
    const restWeights = cleanWeights(
      Array.isArray(shape.rowHeights) && shape.rowHeights.length === rows.length ? shape.rowHeights.slice(1) : undefined,
      rest.length,
    );
    const restHeights = spanSizes(Math.max(0, box.height - headerH), restWeights, MIN_ROW);
    rowHeights = [headerH, ...restHeights];
  } else {
    rowHeights = spanSizes(box.height, rowWeights, MIN_ROW);
  }
  const rowY = offsets(box.y, rowHeights);

  const rad = Math.min(cornerAsked, CORNER_PER_ROW * Math.min(rowHeights[0] ?? 0, rowHeights.at(-1) ?? 0));
  const inset = (at: number, size: number): number => cornerInset(rad, Math.min(at, size - at));

  const out: string[] = [];
  if (hasHeader && rows.length > 0) {
    const bandH = rowHeights[0] ?? 0;
    out.push(
      rad > 0
        ? `<path class="sh-band" d="${sliceD(box.x, box.y, box.width, box.height, rad, 0, bandH)}"/>`
        : `<rect class="sh-band" x="${r(box.x)}" y="${r(box.y)}" width="${r(box.width)}" height="${r(bandH)}"/>`,
    );
  }
  out.push(`<rect class="sh-body" x="${r(box.x)}" y="${r(box.y)}" width="${r(box.width)}" height="${r(box.height)}"${rad > 0 ? ` rx="${r(rad)}"` : ''} data-body/>`);

  for (let i = 1; i < rows.length; i++) {
    const y = rowY[i] ?? box.y;
    const side = inset(y - box.y, box.height);
    out.push(lineMarkup('sh-grid', box.x + side, y, box.x + box.width - side, y));
  }
  if (!isList) {
    for (let j = 1; j < cols; j++) {
      const x = colX[j] ?? box.x;
      const side = inset(x - box.x, box.width);
      out.push(lineMarkup('sh-grid', x, box.y + side, x, box.y + box.height - side));
    }
  }

  let itemNumber = 0;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i] ?? [];
    const isHeaderRow = hasHeader && i === 0;
    if (isList && !isHeaderRow) itemNumber++;
    for (let j = 0; j < cols; j++) {
      const raw = row[j] ?? '';
      if (raw === '') continue;
      const prefix = isList && !isHeaderRow && j === 0 ? listPrefix(shape.listStyle, itemNumber) : '';
      const value = prefix + raw;
      const style = isHeaderRow ? HEADER_STYLE : NORMAL_STYLE;
      const width = Math.max(1, (colWidths[j] ?? 0) - 2 * CELL_PAD);
      const height = rowHeights[i] ?? 0;
      const maxLines = Math.max(1, Math.floor((height - 2 * CELL_PAD_Y) / LINE_H));
      const lines = cellLines(value, width, style, maxLines);
      if (lines.length === 0) continue;
      const x = (colX[j] ?? box.x) + CELL_PAD;
      const blockH = lines.length * LINE_H;
      const top = (rowY[i] ?? box.y) + Math.max(CELL_PAD_Y, (height - blockH) / 2);
      const cls = isHeaderRow ? 'sh-t sh-th' : 'sh-t';
      lines.forEach((line, lineIndex) => {
        const baseline = top + lineIndex * LINE_H + LINE_H / 2 + SHAPE_TEXT.size * 0.35;
        out.push(text(x, baseline, line, cls, 'start', isHeaderRow));
      });
    }
  }
  return out.join('');
}
