import { definitionsIn } from '../../model/look/definitions.js';
import type { Cell, Dataset } from '../../model/data/types.js';
import { isObject, type JsonObject } from '../../model/model.js';
import { shapeBox } from '../../model/shapes.js';
import { langOf } from '../../size/node.js';
import { drawPainted, drawTable, firstSeen, noteOf, tableView, type PaintedRow, type TableView } from '../../render/nodes/table.js';
import { ROWS_SLOT } from '../../render/nodes/content.js';
import { liveTable } from '../../render/table-shape.js';
import type { DrawLang } from '../../model/kinds.js';
import { wordsIn } from '../../words.js';
import { contentBoxes } from './boxes-in.js';
import { slowing } from './moments.js';
import type { ContentFrame, ContentSource, DataState, RowsTrack, SceneData, SeenRows } from './types.js';

/* The live tables during a scene: what comes in slides to its place, what changes shows for a moment what it was, and what goes fades. */

const FRAME_MS = 40;
const SLIDE_MS = 320;
const SLIDE_PX = 16;
/** A new row keeps its mark. */
const NEW_MS = 1300;
/** What a changed cell had, and then the mark of its new value. */
const OLD_MS = 550;
const CHANGED_MS = 1000;
/** A row that goes is seen struck out before it goes. */
const GONE_MS = 450;
const CLOSE_MS = 280;
const SELECT_MS = 200;

const keyOf = ([key]: readonly Cell[]): string => String(key);

interface Difference {
  added: ReadonlySet<string>;
  gone: ReadonlySet<string>;
  /** By the key of its row: the row before and the columns that are not the same. */
  changed: ReadonlyMap<string, { before: readonly Cell[]; columns: ReadonlySet<number> }>;
}

function differenceOf(before: Dataset, after: Dataset): Difference {
  const [old, now] = [new Map(before.rows.map((row) => [keyOf(row), row])), new Map(after.rows.map((row) => [keyOf(row), row]))];
  const changed = [...now].flatMap(([key, row]) => {
    const had = old.get(key);
    if (!had || had === row) return [];
    const columns = new Set(row.flatMap((cell, at) => (cell === had[at] ? [] : [at])));
    return columns.size > 0 ? [[key, { before: had, columns }] as const] : [];
  });
  return { added: new Set([...now.keys()].filter((key) => !old.has(key))), gone: new Set([...old.keys()].filter((key) => !now.has(key))), changed: new Map(changed) };
}

const seenIn = (view: TableView, set: Dataset): Map<string, { row: readonly Cell[]; at: number }> => new Map(set.rows.slice(firstSeen(view, set)).map((row, at) => [keyOf(row), { row, at }]));

/** The rows on their way from one state to another; `t` goes from 0 to 1. */
function between(view: TableView, before: Dataset, after: Dataset, { added, gone }: Difference, t: number): PaintedRow[] {
  const [from, to] = [seenIn(view, before), seenIn(view, after)];
  const way = slowing(t);
  const leaving = [...from].flatMap(([key, { row, at }]): PaintedRow[] => (to.has(key) ? [] : [gone.has(key) ? { row, at, opacity: 1 - way, mark: 'gone' } : { row, at: at - way, opacity: Math.max(0, 1 - way * 2) }]));
  const staying = [...to].map(([key, { row, at }]): PaintedRow => {
    const had = from.get(key);
    if (had) return { row, at: had.at + (at - had.at) * way };
    return added.has(key) ? { row, at, opacity: way, shift: -SLIDE_PX * (1 - way), mark: 'new' } : { row, at: at - (1 - way), opacity: way };
  });
  return [...leaving, ...staying];
}

type Drawn = Pick<ContentFrame, 'atMs' | 'enter' | 'overMs'> & { svg: string };

const steps = (fromMs: number, overMs: number): { atMs: number; t: number }[] => {
  const many = Math.max(1, Math.round(overMs / FRAME_MS));
  return Array.from({ length: many }, (_, i) => ({ atMs: fromMs + (i * overMs) / many, t: (i + 1) / many }));
};

/** All that is seen of one change, from its start until it is one more state of the table. The new rows are there when its action ends, as in a chart of the same data. */
function changeFrames(view: TableView, before: SeenRows, after: SeenRows, atMs: number, overMs: number): Drawn[] {
  const difference = differenceOf(before.set, after.set);
  const { added, gone, changed } = difference;
  const settled = drawTable(view, after);
  const plain = (set: Dataset, paint: (row: readonly Cell[], key: string) => Partial<PaintedRow>, note: SeenRows): string =>
    drawPainted(view, noteOf(view, note), [...seenIn(view, set)].map(([key, { row, at }]) => ({ row, at, ...paint(row, key) })));
  const [goneMs, slideMs, oldMs] = [gone.size > 0 ? GONE_MS : 0, added.size > 0 ? SLIDE_MS : gone.size > 0 ? CLOSE_MS : 0, changed.size > 0 ? OLD_MS : 0];
  const usualMs = goneMs + slideMs + (oldMs > 0 ? oldMs + SELECT_MS : 0);
  const share = usualMs > overMs ? overMs / usualMs : 1;
  const out: Drawn[] = [];
  let now = atMs;
  if (goneMs * share > 0) {
    out.push({ atMs: now, svg: plain(before.set, (_, key) => (gone.has(key) ? { mark: 'gone' } : {}), before) });
    now += goneMs * share;
  }
  if (slideMs * share > 0) {
    out.push(...steps(now, slideMs * share).map(({ atMs: at, t }) => ({ atMs: at, svg: drawPainted(view, noteOf(view, { set: after.set }), between(view, before.set, after.set, difference, t)) })));
    now += slideMs * share;
  }
  if (changed.size > 0) {
    const cells = (isOld: boolean): string =>
      plain(after.set, (_, key) => {
        const change = changed.get(key);
        return change ? { changed: change.columns, ...(isOld ? { row: change.before, isOld } : {}) } : added.has(key) ? { mark: 'new' } : {};
      }, after);
    if (share > 0) out.push({ atMs: now, svg: cells(true) });
    now += oldMs * share;
    out.push({ atMs: now, svg: cells(false), ...(share > 0 ? { enter: 'over', overMs: SELECT_MS * share } : {}) });
    now += CHANGED_MS;
  } else if (added.size > 0) now += NEW_MS;
  out.push({ atMs: now, svg: settled, ...(out.length > 0 || now === atMs ? { enter: 'over', overMs: SELECT_MS } : {}) });
  return out;
}

/** The start of a dataset and its states after it, one for each moment: what changes together is one change, also at the start. */
function momentsOf([start, ...points]: RowsTrack['points']): RowsTrack['points'][number][] {
  const byTime = new Map<number, RowsTrack['points'][number]>();
  for (const point of points) byTime.set(point.atMs, { ...point, overMs: Math.max(point.overMs, byTime.get(point.atMs)?.overMs ?? 0) });
  return [...(start ? [start] : []), ...[...byTime.values()].sort((a, b) => a.atMs - b.atMs)];
}

function framesOf(view: TableView, name: string, { rows }: SceneData, still: DataState): ContentFrame[] {
  const moments = momentsOf(rows.find(({ data }) => data === name)?.points ?? []);
  let seen = drawTable(view, still.rows(name));
  const drawn = moments.flatMap(({ atMs, rows: now, overMs }, i): Drawn[] => {
    const [before, next] = [moments[i - 1]?.rows, moments[i + 1]?.atMs ?? Number.POSITIVE_INFINITY];
    // What another change cuts is not seen.
    return (before ? changeFrames(view, before, now, atMs, overMs) : [{ atMs, svg: drawTable(view, now) }]).filter((frame) => frame.atMs < next);
  });
  return drawn.flatMap(({ svg, ...frame }) => {
    if (svg === seen) return [];
    seen = svg;
    return [{ ...frame, content: { svg } }];
  });
}

function sourceOf(piece: string, name: string, view: TableView, lang: DrawLang): ContentSource {
  return {
    piece,
    slot: ROWS_SLOT,
    reads: { data: [name] },
    draw: (state) => wordsIn(lang, () => drawTable(view, state.rows(name))),
    frames: (data, still) => wordsIn(lang, () => framesOf(view, name, data, still)),
  };
}

/** The tables of the boxes and the free ones. */
export function tableSources(diagram: JsonObject): ContentSource[] {
  const datasets = definitionsIn(diagram).datasets ?? {};
  const lang = langOf(diagram);
  const setOf = (name: string): Dataset | undefined => (Object.hasOwn(datasets, name) ? datasets[name] : undefined);
  const boxes = contentBoxes(diagram).flatMap(({ node, width }) => {
    const { id, table } = node;
    const set = table === undefined ? undefined : setOf(table);
    return table !== undefined && set ? [sourceOf(id, table, wordsIn(lang, () => tableView(set, node, width)), lang)] : [];
  });
  const shapes = (Array.isArray(diagram.shapes) ? diagram.shapes.filter(isObject) : []).flatMap((shape) => {
    const { w, h } = shapeBox(shape);
    const live = wordsIn(lang, () => liveTable(shape, { width: w, height: h }, datasets));
    return live?.set && typeof shape.id === 'string' && typeof shape.table === 'string' ? [sourceOf(shape.id, shape.table, live.view, lang)] : [];
  });
  return [...boxes, ...shapes];
}
