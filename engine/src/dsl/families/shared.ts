import { dslTexts } from '../../i18n/dsl.js';
import { formatText, formatWord, quote, type SourceLine, type Token } from '../lexer.js';
import { isArrowTok, isPunct, writeAttrs, type Path, type AttrWriteOptions, type Tail } from '../context.js';
import type { DocParser, DocWriter } from '../document.js';
import { addsBefore, removes } from '../hints.js';
import { isObject, type FieldTable, type JsonObject } from '../values.js';
import { ARROW_MOTIONS, ARROW_SPEEDS, EDGE_LINES, EDGE_WEIGHTS, FONTS, SHADOWS, TEXT_ALIGNS, TEXT_VALIGNS } from '../vocab.js';

export const SHADOW_FIELDS: FieldTable = { shadow: { enum: SHADOWS, yields: true }, shadowColor: 'str', shadowX: 'num', shadowY: 'num', shadowBlur: 'num', shadowOpacity: 'num' };
export const EFFECT_FIELDS: FieldTable = { ...SHADOW_FIELDS, rotate: 'num' };
export const MOTION_FIELDS: FieldTable = { motion: { enum: ARROW_MOTIONS, yields: true }, speed: { enum: ARROW_SPEEDS, yields: true } };
/** The packet that always passes through a connection. */
export const CARGO_FIELDS: FieldTable = { carry: 'str', every: 'ms' };

/** `travel` is a plain text and not an enum, so no bare word is read as one: `both` is a kind of connection. */
export const STROKE_FIELDS: FieldTable = { line: { enum: EDGE_LINES }, dash: 'any', travel: 'str', weight: { enum: EDGE_WEIGHTS, num: true }, opacity: 'num', headSize: 'num' };

/** Styles and free colours of a box (`"#rrggbb"`), its border, stacking order `z`, shadow and turn. */
export const PAINT_FIELDS: FieldTable = {
  class: 'idOrIds',
  fill: 'str',
  fillTo: 'str',
  fillAngle: 'num',
  stroke: 'str',
  line: { enum: EDGE_LINES, yields: true },
  dash: 'any',
  weight: { enum: EDGE_WEIGHTS, num: true, yields: true },
  radius: 'num',
  opacity: 'num',
  z: 'num',
  motion: 'str',
  ...EFFECT_FIELDS,
};

/** Text look of a box; `textColor` is a palette name or `"#rrggbb"`. */
export const TEXT_FIELDS: FieldTable = {
  textColor: 'str',
  font: { enum: FONTS },
  fontSize: 'num',
  align: { enum: TEXT_ALIGNS },
  valign: { enum: TEXT_VALIGNS },
};

export const idOf = (tok: Token | undefined): string | undefined => (tok && tok.kind !== 'punct' ? tok.value : undefined);

export const join = (...parts: (string | undefined)[]): string => parts.filter((p): p is string => p !== undefined && p !== '').join(' ');

/** Reads `[: label] [attrs]` after the endpoints of a link (edge, transition, relation, message). */
export function readLinkTail(doc: DocParser, line: SourceLine, from: number, obj: JsonObject, path: Path, table: FieldTable, what: string): void {
  const t = line.tokens;
  const tail = doc.tail(line, from, false);
  if (from < tail.end) {
    if (isPunct(t[from], ':')) {
      const text = doc.text(line, from + 1, tail.end);
      if (text === undefined) doc.error(line, dslTexts().shared.missingLabel, t[from], undefined, [], [t[from] && removes(line, t[from])]);
      else {
        obj.label = text;
        doc.mark([...path, 'label'], line, t[from + 1], t[tail.end - 1]);
      }
    } else doc.error(line, dslTexts().shared.expectedColon(t[from]?.value ?? ''), t[from], undefined, [], [t[from] && !isArrowTok(t[from]) ? addsBefore(t[from], ':', ': ') : undefined]);
  }
  doc.applyAttrs(line, tail.attrs, table, obj, path, what);
}

/** `@ x,y` in the own `x` and `y` of an object. */
export function placeFields(doc: DocParser, line: SourceLine, { pos }: Tail, obj: JsonObject, path: Path, what: string): void {
  if (!pos) return;
  if (pos.locked) doc.error(line, dslTexts().shared.lockedNotAllowed(what), pos.last, undefined, [], [removes(line, pos.last)]);
  obj.x = pos.x;
  obj.y = pos.y;
  for (const key of ['x', 'y']) doc.mark([...path, key], line, pos.first, pos.last);
}

/**
 * Reads `[label] [attrs] of a declaration whose label starts at token `from`. `@ x,y` goes to the `positions`
 * record (`true`) or to the object's own `x` and `y` fields (`'fields'`, for shapes and comments).
 */
export function readDeclTail(
  doc: DocParser,
  line: SourceLine,
  from: number,
  obj: JsonObject,
  path: Path,
  labelKey: string | undefined,
  table: FieldTable,
  what: string,
  positions: boolean | 'fields' = false,
): void {
  const tail = doc.tail(line, from, positions !== false);
  if (from < tail.end) {
    if (labelKey === undefined) doc.error(line, dslTexts().shared.unexpectedText(what), line.tokens[from], line.tokens[tail.end - 1]);
    else {
      const text = doc.text(line, from, tail.end);
      if (text !== undefined) {
        obj[labelKey] = text;
        doc.mark([...path, labelKey], line, line.tokens[from], line.tokens[tail.end - 1]);
      }
    }
  }
  doc.applyAttrs(line, tail.attrs, table, obj, path, what);
  if (positions === 'fields' && tail.pos) placeFields(doc, line, tail, obj, path, what);
  else if (positions === true && typeof obj.id === 'string') doc.position(line, obj.id, tail);
}

/** `from <arrow> to : label [attrs]` */
export function writeLink(w: DocWriter, depth: number, link: Record<string, unknown>, arrow: string, table: FieldTable, skip: readonly string[] = []): void {
  const label = typeof link.label === 'string' ? `: ${formatText(link.label)}` : undefined;
  const fixed = ['from', 'to', ...skip, ...(label ? ['label'] : [])];
  w.line(depth, join(formatWord(String(link.from)), arrow, formatWord(String(link.to)), label, writeAttrs(link, table, { skip: fixed })));
}

/** `keyword id "label" [attrs] @ x,y` */
export function declLine(parts: (string | undefined)[], label: unknown, obj: Record<string, unknown>, table: FieldTable, opts: AttrWriteOptions & { labelKey: string }, pos = ''): string {
  const hasLabel = typeof label === 'string';
  const skip = [...(opts.skip ?? []), ...(hasLabel ? [opts.labelKey] : [])];
  return join(...parts, hasLabel ? quote(label) : undefined, writeAttrs(obj, table, { ...opts, skip }), pos);
}

export type GroupPlan = ({ item: number } | { group: number; items: number[] })[];

/**
 * Lanes and namespaces list member ids. When every member is declared once, in order and contiguously, the members can be
 * written inside the group block; otherwise the caller writes the ids explicitly.
 */
function planGroups(items: unknown[], groups: unknown[], memberKey: string): GroupPlan | undefined {
  const index = new Map<string, number>();
  for (const [i, it] of items.entries()) {
    const id = isObject(it) ? it.id : undefined;
    if (typeof id !== 'string' || index.has(id)) return undefined;
    index.set(id, i);
  }
  const owner = new Map<number, number>();
  let lastFirst = -1;
  for (const [g, group] of groups.entries()) {
    const members = isObject(group) ? group[memberKey] : undefined;
    if (!Array.isArray(members)) return undefined;
    let prev = -1;
    for (const m of members) {
      const at = typeof m === 'string' ? index.get(m) : undefined;
      if (at === undefined || owner.has(at) || (prev >= 0 && at !== prev + 1)) return undefined;
      owner.set(at, g);
      prev = at;
    }
    const first = typeof members[0] === 'string' ? (index.get(members[0]) ?? -1) : -1;
    if (members.length > 0) {
      if (first < lastFirst) return undefined;
      lastFirst = first;
    }
  }
  const plan: GroupPlan = [];
  let next = 0;
  const flushEmpty = (upTo: number): void => {
    for (; next < upTo; next++) plan.push({ group: next, items: [] });
  };
  for (let i = 0; i < items.length; i++) {
    const g = owner.get(i);
    if (g === undefined) {
      plan.push({ item: i });
      continue;
    }
    flushEmpty(g);
    const members = (groups[g] as Record<string, unknown[]>)[memberKey] ?? [];
    plan.push({ group: g, items: members.map((_, k) => i + k) });
    i += members.length - 1;
    next = g + 1;
  }
  flushEmpty(groups.length);
  return plan;
}

/** Writes items and their groups (lanes, namespaces): members inside the group block when possible, else listed by id. */
export function writeGrouped(
  items: unknown[],
  groups: unknown[],
  memberKey: string,
  writeItem: (item: Record<string, unknown>, depth: number) => void,
  writeGroup: (group: Record<string, unknown>, explicit: boolean) => void,
): void {
  const plan = planGroups(items, groups, memberKey);
  if (!plan) {
    for (const it of items) writeItem(asRecord(it), 0);
    for (const g of groups) writeGroup(asRecord(g), true);
    return;
  }
  for (const step of plan) {
    if ('item' in step) writeItem(asRecord(items[step.item]), 0);
    else {
      writeGroup(asRecord(groups[step.group]), false);
      for (const i of step.items) writeItem(asRecord(items[i]), 1);
    }
  }
}

export const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
export const asRecord = (v: unknown): Record<string, unknown> => (isObject(v) ? v : {});
