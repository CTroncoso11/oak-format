import { dslTexts } from '../i18n/dsl.js';
import { lookTexts } from '../i18n/look.js';
import { FORMAT_DATA } from '../model/look/rules.js';
import { chartItems, isWritableChart, readChartShape } from './chart-shape.js';
import { formatWord, isNumberText, type SourceLine } from './lexer.js';
import { isArrowTok, isPunct, suggest, type Path } from './context.js';
import type { DocParser, DocWriter } from './document.js';
import { isObject, list, type FieldTable, type JsonObject } from './values.js';
import { EDGE_MARKERS, EDGE_ROUTES, EDGE_SIDES, FREE_DIRECTIONS, LIST_STYLES, SHAPE_COLORS, SHAPE_KINDS, includes } from './vocab.js';
import { EFFECT_FIELDS, MOTION_FIELDS, STROKE_FIELDS, TEXT_FIELDS, declLine, idOf, readDeclTail } from './families/shared.js';

/**
 * Free shapes and comments: the same top-level lines in every diagram type.
 *   shape r1 rect "Revisar" [width: 160, height: 60, color: amber, fill, group: g1] @ 40,20
 *   shape a1 arrow "texto" [color: red] @ 40,140 -> 220,140
 *   shape a2 arrow [from: r1, to: api, route: ortho] @ 40,140 -> 220,140      (tied to two elements: it follows them)
 *   shape v1 chart [chart: bar, data: pedidos, by: ciudad] @ 400,0          (format 3: chart-shape.ts)
 *   comment c1 "¿Esto va en Cloud Run?" [on: api, by: Ana, at: 2026-12-14T10:00:00Z] @ 300,40
 *     reply "Sí, con min 1" [by: Luis]
 */
export const OVERLAY_KEYWORDS = ['shape', 'comment'] as const;
const OVERLAY_KEYS = ['shapes', 'comments'] as const;

const SHAPE: FieldTable = {
  text: 'str',
  x: 'num',
  y: 'num',
  width: 'num',
  height: 'num',
  x2: 'num',
  y2: 'num',
  from: 'str',
  to: 'str',
  exit: { enum: EDGE_SIDES },
  enter: { enum: EDGE_SIDES },
  route: { enum: EDGE_ROUTES },
  class: 'idOrIds',
  color: { enum: SHAPE_COLORS },
  fill: 'bool',
  radius: 'num',
  ...STROKE_FIELDS,
  start: { enum: EDGE_MARKERS },
  end: { enum: EDGE_MARKERS },
  direction: { enum: FREE_DIRECTIONS },
  fixed: 'bool',
  icon: 'str',
  rows: 'rows',
  header: 'bool',
  colWidths: 'any',
  rowHeights: 'any',
  listStyle: { enum: LIST_STYLES, yields: true },
  sides: 'strs',
  ...TEXT_FIELDS,
  group: 'str',
  z: 'num',
  ...EFFECT_FIELDS,
  ...MOTION_FIELDS,
};
const SHAPE_3: FieldTable = { ...SHAPE, table: 'str', show: 'strs' };
const CHART = 'chart';
const COMMENT: FieldTable = { text: 'str', x: 'num', y: 'num', on: 'str', by: 'str', at: 'str', resolved: 'bool', replies: 'any' };
const REPLY: FieldTable = { text: 'str', by: 'str', at: 'str' };

/** Accepts the text at the end too (`comment c1 @ 300,40 [on: api] "texto"`): moves it to where labels go. */
function textFirst(line: SourceLine, from: number): SourceLine {
  const t = line.tokens;
  const last = t[t.length - 1];
  const before = t[t.length - 2];
  const closes = before !== undefined && (isPunct(before, ']') || (before.kind === 'word' && isNumberText(before.value)));
  if (last?.kind !== 'str' || t.length - 1 <= from || !closes) return line;
  return { ...line, tokens: [...t.slice(0, from), last, ...t.slice(from, -1)] };
}

export function isOverlayLine(line: SourceLine): boolean {
  const first = line.tokens[0];
  return first?.kind === 'word' && includes(OVERLAY_KEYWORDS, first.value) && !isArrowTok(line.tokens[1]);
}

/** Strips `-> x2,y2` (the end of an arrow) and stores it; returns the line without those tokens. */
function readEnd(doc: DocParser, line: SourceLine, shape: JsonObject, path: Path): SourceLine {
  const t = line.tokens;
  let k = t.length - 1;
  while (k > 2 && !(t[k]?.kind === 'word' && t[k]?.value === '->')) k--;
  if (k <= 2) return line;
  const x = t[k + 1];
  const y = t[k + 3];
  if (x && y && isPunct(t[k + 2], ',') && isNumberText(x.value) && isNumberText(y.value)) {
    shape.x2 = Number(x.value);
    shape.y2 = Number(y.value);
    for (const key of ['x2', 'y2']) doc.mark([...path, key], line, key === 'x2' ? x : y);
  } else doc.error(line, dslTexts().overlay.badEnd, t[k], y ?? t[t.length - 1]);
  return { ...line, tokens: [...t.slice(0, k), ...t.slice(k + 4)] };
}

/** A live table says how many of its rows are seen where another shape has the cells of its rows. */
function readShown(doc: DocParser, shape: JsonObject, path: Path): void {
  if (typeof shape.rows !== 'number') return;
  shape.tableRows = shape.rows;
  delete shape.rows;
  doc.markAs([...path, 'tableRows'], [...path, 'rows']);
}

function readShape(doc: DocParser, line: SourceLine): void {
  const t = line.tokens;
  const shapes = list(doc.data, 'shapes');
  const path: Path = ['shapes', shapes.length];
  const id = idOf(t[1]);
  const kindTok = t[2];
  if (id === undefined) {
    doc.error(line, dslTexts().overlay.missingShapeId, t[0]);
    return;
  }
  const kinds = doc.hasData ? SHAPE_KINDS : SHAPE_KINDS.filter((kind) => kind !== CHART);
  if (kindTok?.kind !== 'word' || !includes(kinds, kindTok.value)) {
    if (kindTok?.kind === 'word' && kindTok.value === CHART) {
      doc.error(line, lookTexts().needsFormat(FORMAT_DATA), kindTok);
      return;
    }
    const hint = kindTok ? suggest(kindTok.value, kinds) : '';
    doc.error(line, dslTexts().overlay.missingShapeKind(kinds.join(', '), kindTok?.value, hint), kindTok ?? t[1]);
    return;
  }
  const shape: JsonObject = { id, kind: kindTok.value };
  doc.mark(path, line);
  doc.mark([...path, 'id'], line, t[1]);
  doc.mark([...path, 'kind'], line, kindTok);
  const rest = textFirst(kindTok.value === 'arrow' ? readEnd(doc, line, shape, path) : line, 3);
  if (kindTok.value === CHART) readChartShape(doc, rest, shape, path, SHAPE_3);
  else readDeclTail(doc, rest, 3, shape, path, 'text', doc.dress(doc.hasData ? SHAPE_3 : SHAPE, 'shape'), dslTexts().what.shape, 'fields');
  if (doc.hasData) readShown(doc, shape, path);
  shapes.push(shape);
  for (const child of line.children) {
    doc.consume(child);
    doc.error(child, dslTexts().overlay.shapeWithChildren, child.tokens[0]);
  }
}

function readComment(doc: DocParser, line: SourceLine): void {
  const t = line.tokens;
  const comments = list(doc.data, 'comments');
  const path: Path = ['comments', comments.length];
  const id = idOf(t[1]);
  if (id === undefined) {
    doc.error(line, dslTexts().overlay.missingCommentId, t[0]);
    return;
  }
  const comment: JsonObject = { id };
  doc.mark(path, line);
  doc.mark([...path, 'id'], line, t[1]);
  readDeclTail(doc, textFirst(line, 2), 2, comment, path, 'text', COMMENT, dslTexts().what.comment, 'fields');
  comments.push(comment);
  for (const child of line.children) {
    doc.consume(child);
    const word = child.tokens[0];
    if (!(word?.kind === 'word' && word.value === 'reply')) {
      doc.error(child, dslTexts().overlay.onlyReplies, word);
      continue;
    }
    const replies = list(comment, 'replies');
    const replyPath: Path = [...path, 'replies', replies.length];
    const reply: JsonObject = {};
    doc.mark(replyPath, child);
    readDeclTail(doc, textFirst(child, 1), 1, reply, replyPath, 'text', REPLY, dslTexts().what.reply);
    replies.push(reply);
    if (child.children[0]) doc.error(child.children[0], dslTexts().overlay.replyWithChildren);
  }
}

export function readOverlay(doc: DocParser, line: SourceLine): void {
  doc.consume(line);
  if (line.tokens[0]?.value === 'shape') readShape(doc, line);
  else readComment(doc, line);
}

/* ---------- writing ---------- */

const num = (v: unknown): v is number => typeof v === 'number';

const records = (v: unknown, ok: (item: Record<string, unknown>) => boolean): v is Record<string, unknown>[] =>
  Array.isArray(v) && v.length > 0 && v.every((item) => isObject(item) && ok(item));

/** What only `format 3` writes in the line of a shape. */
const fitsLine = (s: Record<string, unknown>, hasData: boolean): boolean => (s.kind === CHART ? hasData && isWritableChart(s) : !hasData || s.tableRows === undefined || (num(s.tableRows) && s.rows === undefined));

const LINEABLE: Record<(typeof OVERLAY_KEYS)[number], (item: Record<string, unknown>, hasData: boolean) => boolean> = {
  shapes: (s, hasData) => typeof s.id === 'string' && includes(SHAPE_KINDS, s.kind) && fitsLine(s, hasData),
  comments: (c) => typeof c.id === 'string',
};

/** Top-level keys written as `shape` / `comment` lines; anything else falls back to `set`. */
export function overlayKeys(data: Record<string, unknown>, format: number): string[] {
  return OVERLAY_KEYS.filter((key) => records(data[key], (item) => LINEABLE[key](item, format >= FORMAT_DATA)));
}

function placed(o: Record<string, unknown>): { pos: string; skip: string[] } {
  if (!num(o.x) || !num(o.y)) return { pos: '', skip: [] };
  const end = o.kind === 'arrow' && num(o.x2) && num(o.y2) ? ` -> ${o.x2},${o.y2}` : '';
  return { pos: `@ ${o.x},${o.y}${end}`, skip: end ? ['x', 'y', 'x2', 'y2'] : ['x', 'y'] };
}

function shapeLine(w: DocWriter, s: Record<string, unknown>): string {
  const { hasData } = w;
  const { pos, skip } = placed(s);
  const isChart = s.kind === CHART;
  const { tableRows, ...rest } = s;
  const written = hasData && tableRows !== undefined ? { ...rest, rows: tableRows } : s;
  const opts = { labelKey: 'text', skip: ['id', 'kind', ...skip, ...(isChart ? [CHART, 'data'] : [])], ...(isChart ? { first: chartItems(s) } : {}) };
  return declLine(['shape', formatWord(String(s.id)), String(s.kind)], s.text, written, w.dress(hasData ? SHAPE_3 : SHAPE, 'shape'), opts, pos);
}

function writeComment(w: DocWriter, c: Record<string, unknown>): void {
  const { pos, skip } = placed(c);
  const replies = records(c.replies, () => true) ? c.replies : [];
  const opts = { labelKey: 'text', skip: ['id', ...skip, ...(replies.length > 0 ? ['replies'] : [])] };
  w.line(0, declLine(['comment', formatWord(String(c.id))], c.text, c, COMMENT, opts, pos));
  for (const r of replies) w.line(1, declLine(['reply'], r.text, r, REPLY, { labelKey: 'text' }));
}

export function writeOverlay(w: DocWriter): void {
  const keys = overlayKeys(w.data, w.format);
  if (keys.includes('shapes') && Array.isArray(w.data.shapes)) {
    w.blank();
    for (const s of w.data.shapes) if (isObject(s)) w.line(0, shapeLine(w, s));
  }
  if (keys.includes('comments') && Array.isArray(w.data.comments)) {
    w.blank();
    for (const c of w.data.comments) if (isObject(c)) writeComment(w, c);
  }
}
