import { dslTexts } from '../i18n/dsl.js';
import type { ActionKind } from '../model/kinds.js';
import type { Action, CameraAction, CountAction, DataAction, RowAction, ValueAction, WriteAction } from '../model/scene/data.js';
import { formatCell, formatCells, readCells } from './cells.js';
import type { AttrItem, Path } from './context.js';
import type { DocParser } from './document.js';
import { idOf, join } from './families/shared.js';
import { formatWord, isNumberText, quote, type SourceLine } from './lexer.js';
import type { FieldTable, JsonObject } from './values.js';

/**
 * The actions of `format 3`, before their brackets:
 *   count ventas 0 -> 1000            write pedido "Pagado"
 *   camera api · camera all · camera follow pedido
 *   insert pedidos 1013, Polera       update pedidos 1012 [estado: pagado]
 *   delete pedidos 1013               select pedidos [estado: pagado]
 *   data pedido "POST /cobros" [id: 1042, token: none]
 *   value stock 2
 */
export type DataActionKind = Exclude<ActionKind, 'send' | 'play' | 'set' | 'show' | 'hide' | 'run'>;
type HeadReader = (doc: DocParser, line: SourceLine, end: number, path: Path) => JsonObject | undefined;

const ALL = 'all';
const FOLLOW = 'follow';

/** The field where an action keeps what the file names as it likes. */
const FREE_KEYS = { update: 'cells', select: 'where', data: 'fields' } as const;
export const freeKeyOf = (kind: ActionKind): string | undefined => Object.entries(FREE_KEYS).find(([own]) => own === kind)?.[1];
/** With quotes, the name of an option is a name like any other. */
export const isOption = ({ key, first }: AttrItem, table: FieldTable): boolean => key !== undefined && first.kind !== 'str' && Object.hasOwn(table, key);

/** `tok` is the first word that does not fit, or the last one when more are missing. */
const bad = (doc: DocParser, line: SourceLine, message: string, tok = line.tokens[0]): undefined => {
  doc.error(line, message, tok);
};

const readCount: HeadReader = (doc, line, end, path) => {
  const [, piece, from, arrow, to] = line.tokens;
  const on = idOf(piece);
  const isRight = end === 5 && arrow?.value === '->' && from?.kind === 'word' && to?.kind === 'word' && isNumberText(from.value) && isNumberText(to.value);
  if (on === undefined || !isRight) return bad(doc, line, dslTexts().data.badCount, on === undefined ? line.tokens[0] : (line.tokens.slice(2, end).find((tok, i) => (i === 1 ? tok.value !== '->' : !isNumberText(tok.value)) || i > 2) ?? line.tokens[end - 1]));
  doc.mark([...path, 'on'], line, piece);
  doc.mark([...path, 'from'], line, from);
  doc.mark([...path, 'to'], line, to);
  return { on, from: Number(from.value), to: Number(to.value) };
};

const readWrite: HeadReader = (doc, line, end, path) => {
  const [, piece, first] = line.tokens;
  const on = idOf(piece);
  const text = doc.text(line, 2, end);
  if (on === undefined || text === undefined) return bad(doc, line, dslTexts().data.badWrite, piece ?? line.tokens[0]);
  doc.mark([...path, 'on'], line, piece);
  doc.mark([...path, 'text'], line, first, line.tokens[end - 1]);
  return { on, text };
};

const readCamera: HeadReader = (doc, line, end, path): JsonObject | undefined => {
  const [, first, second] = line.tokens;
  const word = first?.kind === 'word' ? first.value : undefined;
  if (end === 3 && word === FOLLOW && idOf(second) !== undefined) {
    doc.mark([...path, FOLLOW], line, second);
    return { [FOLLOW]: second?.value ?? '' };
  }
  const to = idOf(first);
  if (end !== 2 || to === undefined || word === FOLLOW) return bad(doc, line, dslTexts().data.badCamera, end > 2 ? line.tokens[end - 1] : (first ?? line.tokens[0]));
  if (word === ALL) return {};
  doc.mark([...path, 'to'], line, first);
  return { to };
};

/** The dataset of an action, or its datum, and the values after it. */
function readRowHead(doc: DocParser, line: SourceLine, end: number, path: Path): { data: string; cells: ReturnType<typeof readCells> } | undefined {
  const data = idOf(line.tokens[1]);
  if (data === undefined) return undefined;
  doc.mark([...path, 'data'], line, line.tokens[1]);
  return { data, cells: readCells(doc, line, 2, end) };
}

const readInsert: HeadReader = (doc, line, end, path) => {
  const head = readRowHead(doc, line, end, path);
  if (!head || head.cells.length === 0) return bad(doc, line, dslTexts().data.badInsert, line.tokens[1] ?? line.tokens[0]);
  doc.mark([...path, 'row'], line, line.tokens[2], line.tokens[end - 1]);
  head.cells.forEach(({ first, last }, i) => doc.mark([...path, 'row', i], line, first, last));
  return { data: head.data, row: head.cells.map(({ cell }) => cell) };
};

const keyReader =
  (message: () => string): HeadReader =>
  (doc, line, end, path) => {
    const head = readRowHead(doc, line, end, path);
    const [key, more] = head?.cells ?? [];
    if (!head || !key || key.cell === null || more) return bad(doc, line, message(), more?.first ?? line.tokens[end - 1]);
    doc.mark([...path, 'key'], line, key.first, key.last);
    return { data: head.data, key: key.cell };
  };

const readSelect: HeadReader = (doc, line, end, path) => {
  const data = idOf(line.tokens[1]);
  if (data === undefined || end !== 2) return bad(doc, line, dslTexts().data.badSelect, line.tokens[end - 1]);
  doc.mark([...path, 'data'], line, line.tokens[1]);
  return { data };
};

const readData: HeadReader = (doc, line, end, path): JsonObject | undefined => {
  const [, name, first] = line.tokens;
  const packet = idOf(name);
  if (packet === undefined) return bad(doc, line, dslTexts().data.badData);
  doc.mark([...path, 'packet'], line, name);
  const title = doc.text(line, 2, end);
  if (title === undefined) return { packet };
  doc.mark([...path, 'title'], line, first, line.tokens[end - 1]);
  return { packet, title };
};

const readValue: HeadReader = (doc, line, end, path) => {
  const head = readRowHead(doc, line, end, path);
  const [value, more] = head?.cells ?? [];
  if (!head || !value || more) return bad(doc, line, dslTexts().data.badValue, more?.first ?? line.tokens[end - 1]);
  doc.mark([...path, 'to'], line, value.first, value.last);
  return { data: head.data, to: value.cell };
};

export const DATA_HEADS: Record<DataActionKind, HeadReader> = {
  count: readCount,
  write: readWrite,
  camera: readCamera,
  insert: readInsert,
  update: keyReader(() => dslTexts().data.badUpdate),
  delete: keyReader(() => dslTexts().data.badDelete),
  select: readSelect,
  data: readData,
  value: readValue,
};

/* ---------- writing ---------- */

const cameraText = ({ to, follow }: CameraAction): string => (follow !== undefined ? `${FOLLOW} ${formatWord(follow)}` : to === undefined ? ALL : to === ALL || to === FOLLOW ? quote(to) : formatWord(to));

export type NewAction = CountAction | WriteAction | CameraAction | RowAction | DataAction | ValueAction;
export const isNewAction = (action: Action): action is NewAction => Object.hasOwn(DATA_HEADS, action.do);

export function dataHeadText(action: NewAction): string {
  switch (action.do) {
    case 'count':
      return `${formatWord(action.on)} ${action.from} -> ${action.to}`;
    case 'write':
      return `${formatWord(action.on)} ${quote(action.text)}`;
    case 'camera':
      return cameraText(action);
    case 'insert':
      return `${formatWord(action.data)} ${action.row.map(formatCell).join(', ')}`;
    case 'update':
    case 'delete':
      return `${formatWord(action.data)} ${formatCell(action.key)}`;
    case 'select':
      return formatWord(action.data);
    case 'data':
      return join(formatWord(action.packet), action.title === undefined ? undefined : quote(action.title));
    case 'value':
      return `${formatWord(action.data)} ${formatCell(action.to)}`;
  }
}

const OPTIONS = ['over', 'delay'];

/** What goes between the brackets with the names of the file. */
export function freeItems(action: NewAction): string[] {
  if (action.do === 'update') return formatCells(action.cells, OPTIONS);
  if (action.do === 'select') return formatCells(action.where, OPTIONS);
  return action.do === 'data' ? formatCells(action.fields ?? {}, OPTIONS) : [];
}
