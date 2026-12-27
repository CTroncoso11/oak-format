import { dslTexts } from '../i18n/dsl.js';
import { sceneTexts } from '../i18n/scene.js';
import { EASES, PACKET_SHAPES } from '../model/kinds.js';
import { PACKET_OPENS } from '../model/data/types.js';
import { FRAMES_MAX } from '../model/limits.js';
import { SIDE_KEYS } from '../model/look/newer.js';
import { FRAME_KEYS, isFrameKey, isSetKey, type FrameKey, type SetKey } from '../model/look/animated.js';
import { isLookName } from '../model/look/rules.js';
import type { MotionDefinition, PacketDefinition } from '../model/scene/data.js';
import { iconProblems, motionProblems, packetProblems } from '../model/scene/rules.js';
import { formatCell, readCells } from './cells.js';
import { isPunct, suggest, writeAttrs, type AttrItem, type Out, type Path } from './context.js';
import { applyKnown, isFree, report } from './definition.js';
import type { DocParser } from './document.js';
import { durationMs, formatDuration } from '../model/duration.js';
import { idOf } from './families/shared.js';
import { addsAfter, fixesTime, type Hint } from './hints.js';
import { formatWord, isNumberText, quote, type SourceLine, type Token } from './lexer.js';
import { record, type FieldKind, type FieldTable, type JsonObject } from './values.js';
import { EDGE_LINES, EDGE_WEIGHTS, SHADOWS, SHAPE_COLORS } from './vocab.js';

/**
 * The animations, the packets and the own icons of a file:
 *   motion latido 600ms
 *     at 0% [scale: 1]
 *     at 50% [scale: 1.1, ease: out]
 *   packet pedido "Pedido" [color: amber, trail]
 *   icon caja "<svg …>"
 */
export const POINT_WORD = 'at';

export const EASE_FIELD: FieldTable = { ease: { enum: EASES } };

const GRADUAL: Record<FrameKey, FieldKind> = {
  scale: 'num',
  scaleX: 'num',
  scaleY: 'num',
  rotate: 'num',
  x: 'num',
  y: 'num',
  opacity: 'num',
  fill: 'str',
  stroke: 'str',
  textColor: 'str',
  color: 'str',
  weight: { enum: EDGE_WEIGHTS, num: true },
  shadowColor: 'str',
  shadowX: 'num',
  shadowY: 'num',
  shadowBlur: 'num',
  shadowOpacity: 'num',
  radius: 'num',
};
/** What `set` changes. */
export const SET_FIELDS: Record<SetKey, FieldKind> = { ...GRADUAL, fillTo: 'str', shadow: { enum: SHADOWS }, line: { enum: EDGE_LINES }, dash: 'any' };

/** What an older file has of these fields. */
export const withoutSides = (table: FieldTable): FieldTable => Object.fromEntries(Object.entries(table).filter(([key]) => !SIDE_KEYS.some((side) => side === key)));

export const POINT_FIELDS: FieldTable = { ...GRADUAL, ...EASE_FIELD };
const POINT_BEFORE = withoutSides(POINT_FIELDS);
const MOTION_FIELDS: FieldTable = { burst: 'num' };
export const PACKET_FIELDS: FieldTable = { icon: 'str', color: { enum: SHAPE_COLORS }, size: 'num', textColor: 'str', shape: { enum: PACKET_SHAPES }, trail: 'bool' };
const PACKET_FIELDS_3: FieldTable = { ...PACKET_FIELDS, open: { enum: PACKET_OPENS }, headers: 'bool', body: 'str' };
const PACKET_FIELD: FieldTable = { private: 'bool' };

/* ---------- reading ---------- */

/** `tok` is the first word that does not fit. */
const lineError = (doc: DocParser, line: SourceLine, message: string, tok = line.tokens[0], hint?: Hint): void => doc.error(line, message, tok, undefined, [], [hint]);

function percentOf(tok: Token | undefined): number | undefined {
  const digits = tok?.kind === 'word' && tok.value.endsWith('%') ? tok.value.slice(0, -1) : '';
  return isNumberText(digits) ? Number(digits) : undefined;
}

function readPoint(doc: DocParser, line: SourceLine, path: Path): JsonObject | undefined {
  doc.consume(line);
  const [word, place] = line.tokens;
  const tail = doc.tail(line, 1, false);
  const at = word?.kind === 'word' && word.value === POINT_WORD && tail.end === 2 ? percentOf(place) : undefined;
  if (at === undefined) {
    const isWord = word?.value === POINT_WORD;
    const isBare = isWord && tail.end === 2 && place?.kind === 'word' && isNumberText(place.value);
    lineError(doc, line, dslTexts().look.badPoint, isWord ? (line.tokens[tail.end > 2 && percentOf(place) !== undefined ? 2 : 1] ?? word) : word, isBare ? addsAfter(place, '%') : undefined);
    return undefined;
  }
  const frame: JsonObject = { at };
  const table = doc.hasData ? POINT_FIELDS : POINT_BEFORE;
  doc.mark(path, line);
  doc.mark([...path, 'at'], line, place);
  applyKnown(doc, line, tail.attrs, table, frame, path, dslTexts().look.point, (key) => (isSetKey(key) && !isFrameKey(key) ? sceneTexts().onlyInSet(key) : sceneTexts().notAnimated(key, suggest(key, [...FRAME_KEYS, 'ease'].filter((known) => Object.hasOwn(table, known))))));
  if (line.children[0]) doc.error(line.children[0], dslTexts().look.pointWithChildren);
  return frame;
}

export function readMotion(doc: DocParser, line: SourceLine): void {
  const t = line.tokens;
  const name = t[1]?.kind === 'word' ? t[1].value : undefined;
  const duration = t[2]?.kind === 'word' ? durationMs(t[2].value) : undefined;
  const tail = doc.hasData ? doc.tail(line, 1, false) : { end: t.length, attrs: [] };
  if (name === undefined || duration === undefined || tail.end !== 3) {
    lineError(doc, line, dslTexts().look.badMotion, name === undefined ? t[0] : duration === undefined ? (t[2] ?? t[1]) : t[3], name !== undefined && duration === undefined && t[2] && tail.end === 3 ? fixesTime(t[2]) : undefined);
    return;
  }
  if (!isFree(doc, line, 'motions', name, t[1])) return;
  const path: Path = ['motions', name];
  doc.mark(path, line, t[1]);
  doc.mark([...path, 'durationMs'], line, t[2]);
  doc.mark([...path, 'frames'], line.children[FRAMES_MAX] ?? line);
  const frames: JsonObject[] = [];
  for (const child of line.children) {
    const frame = readPoint(doc, child, [...path, 'frames', frames.length]);
    if (frame) frames.push(frame);
  }
  const motion: JsonObject = { durationMs: duration, frames };
  applyKnown(doc, line, tail.attrs, MOTION_FIELDS, motion, path, dslTexts().look.motion, (key) => sceneTexts().unknownKey(key, suggest(key, Object.keys(MOTION_FIELDS))));
  if (isLookName(name)) record(doc.data, 'motions')[name] = motion;
  if (frames.length > 0 || line.children.length === 0) report(doc, line, path, motionProblems(name, motion));
}

/** Bare, `open` leaves the packet open all the time. */
const opened = (item: AttrItem): AttrItem => (item.flag === 'open' ? { key: 'open', value: { t: 'scalar', value: 'always', bare: true, text: 'always' }, first: item.first, last: item.last } : item);

/** `total: 45990` or `token: "tok_9f2" [private]` */
function readField(doc: DocParser, line: SourceLine, path: Path): JsonObject | undefined {
  doc.consume(line);
  if (line.children[0]) doc.error(line.children[0], dslTexts().data.noChildren);
  const [name, colon] = line.tokens;
  const tail = doc.tail(line, 2, false);
  const found = name && name.kind !== 'punct' && isPunct(colon, ':') ? readCells(doc, line, 2, tail.end) : [];
  const [value, more] = found;
  if (!name || !value || more) {
    const isBare = name !== undefined && name.kind !== 'punct' && tail.end === 2 && line.tokens.length >= 2 && colon !== undefined && colon.kind !== 'punct';
    lineError(doc, line, dslTexts().data.badPacketField, more?.first ?? (isPunct(colon, ':') ? name : (colon ?? name)), isBare ? addsAfter(name, ':') : undefined);
    return undefined;
  }
  doc.mark(path, line);
  doc.mark([...path, 'name'], line, name);
  doc.mark([...path, 'value'], line, value.first, value.last);
  const field: JsonObject = { name: name.value, value: value.cell };
  doc.applyAttrs(line, tail.attrs, PACKET_FIELD, field, path, dslTexts().look.packet);
  return field;
}

function readFields(doc: DocParser, lines: readonly SourceLine[], path: Path): JsonObject[] {
  const fields: JsonObject[] = [];
  for (const line of lines) {
    const field = readField(doc, line, [...path, fields.length]);
    if (field) fields.push(field);
  }
  return fields;
}

export function readPacket(doc: DocParser, line: SourceLine): void {
  const t = line.tokens;
  const name = t[1]?.kind === 'word' ? t[1].value : undefined;
  const tail = doc.tail(line, 1, false);
  const label = tail.end === 3 && t[2]?.kind === 'str' ? t[2] : undefined;
  if (name === undefined || (tail.end !== 2 && !label)) {
    lineError(doc, line, dslTexts().look.badPacket, name === undefined ? t[0] : t[2]);
    return;
  }
  if (!isFree(doc, line, 'packets', name, t[1])) return;
  const path: Path = ['packets', name];
  doc.mark(path, line, t[1]);
  const packet: JsonObject = {};
  if (label) {
    packet.label = label.value;
    doc.mark([...path, 'label'], line, label);
  }
  const table = doc.hasData ? PACKET_FIELDS_3 : PACKET_FIELDS;
  applyKnown(doc, line, doc.hasData ? tail.attrs.map(opened) : tail.attrs, table, packet, path, dslTexts().look.packet, (key) => sceneTexts().unknownKey(key, suggest(key, Object.keys(table))));
  const fields = doc.hasData ? readFields(doc, line.children, [...path, 'fields']) : [];
  if (fields.length > 0) packet.fields = fields;
  if (isLookName(name)) record(doc.data, 'packets')[name] = packet;
  report(doc, line, path, packetProblems(name, packet));
}

export function readIcon(doc: DocParser, line: SourceLine): void {
  const t = line.tokens;
  const name = idOf(t[1]);
  const svg = t[2]?.kind === 'str' ? t[2].value : undefined;
  if (name === undefined || svg === undefined || t.length > 3) {
    lineError(doc, line, dslTexts().look.badIcon, t[3] ?? (name === undefined ? t[0] : (t[2] ?? t[1])));
    return;
  }
  if (!isFree(doc, line, 'icons', name, t[1])) return;
  doc.mark(['icons', name], line, isLookName(name) ? t[2] : t[1]);
  if (isLookName(name)) record(doc.data, 'icons')[name] = svg;
  report(doc, line, ['icons', name], iconProblems(name, svg));
}

/* ---------- writing ---------- */

export function writeMotion(out: Out, name: string, { durationMs: duration, frames, burst }: MotionDefinition): void {
  out.line(0, 'motion', name, formatDuration(duration), writeAttrs({ burst }, MOTION_FIELDS));
  for (const { at, ...look } of frames) out.line(1, POINT_WORD, `${at}%`, writeAttrs(look, POINT_FIELDS));
}

export function writePacket(out: Out, name: string, { label, fields = [], ...look }: PacketDefinition): void {
  out.line(0, 'packet', name, label === undefined ? undefined : quote(label), writeAttrs(look, PACKET_FIELDS_3));
  for (const { name: key, value, private: isPrivate } of fields) out.line(1, `${formatWord(key)}: ${formatCell(value)}`, writeAttrs({ private: isPrivate }, PACKET_FIELD));
}

export const writeIcon = (out: Out, name: string, svg: string): void => out.line(0, 'icon', name, quote(svg));
