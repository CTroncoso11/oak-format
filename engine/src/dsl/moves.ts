import { dslTexts } from '../i18n/dsl.js';
import { sceneTexts } from '../i18n/scene.js';
import { EASES, PACKET_SHAPES } from '../model/kinds.js';
import { FRAMES_MAX } from '../model/limits.js';
import { FRAME_KEYS, isSetKey, type FrameKey, type SetKey } from '../model/look/animated.js';
import { isLookName } from '../model/look/rules.js';
import type { MotionDefinition, PacketDefinition } from '../model/scene/data.js';
import { iconProblems, motionProblems, packetProblems } from '../model/scene/rules.js';
import { suggest, writeAttrs, type Out, type Path } from './context.js';
import { applyKnown, isFree, report } from './definition.js';
import type { DocParser } from './document.js';
import { durationMs, formatDuration } from '../model/duration.js';
import { idOf } from './families/shared.js';
import { isNumberText, quote, type SourceLine, type Token } from './lexer.js';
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

export const POINT_FIELDS: FieldTable = { ...GRADUAL, ...EASE_FIELD };
export const PACKET_FIELDS: FieldTable = { icon: 'str', color: { enum: SHAPE_COLORS }, size: 'num', textColor: 'str', shape: { enum: PACKET_SHAPES }, trail: 'bool' };

/* ---------- reading ---------- */

const lineError = (doc: DocParser, line: SourceLine, message: string): void => doc.error(line, message, line.tokens[0], line.tokens.at(-1));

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
    lineError(doc, line, dslTexts().look.badPoint);
    return undefined;
  }
  const frame: JsonObject = { at };
  doc.mark(path, line);
  doc.mark([...path, 'at'], line, place);
  applyKnown(doc, line, tail.attrs, POINT_FIELDS, frame, path, dslTexts().look.point, (key) => (isSetKey(key) ? sceneTexts().onlyInSet(key) : sceneTexts().notAnimated(key, suggest(key, [...FRAME_KEYS, 'ease']))));
  if (line.children[0]) doc.error(line.children[0], dslTexts().look.pointWithChildren);
  return frame;
}

export function readMotion(doc: DocParser, line: SourceLine): void {
  const t = line.tokens;
  const name = t[1]?.kind === 'word' ? t[1].value : undefined;
  const duration = t[2]?.kind === 'word' ? durationMs(t[2].value) : undefined;
  if (name === undefined || duration === undefined || t.length > 3) {
    lineError(doc, line, dslTexts().look.badMotion);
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
  if (isLookName(name)) record(doc.data, 'motions')[name] = motion;
  if (frames.length > 0 || line.children.length === 0) report(doc, line, path, motionProblems(name, motion));
}

export function readPacket(doc: DocParser, line: SourceLine): void {
  const t = line.tokens;
  const name = t[1]?.kind === 'word' ? t[1].value : undefined;
  const tail = doc.tail(line, 1, false);
  const label = tail.end === 3 && t[2]?.kind === 'str' ? t[2] : undefined;
  if (name === undefined || (tail.end !== 2 && !label)) {
    lineError(doc, line, dslTexts().look.badPacket);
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
  applyKnown(doc, line, tail.attrs, PACKET_FIELDS, packet, path, dslTexts().look.packet, (key) => sceneTexts().unknownKey(key, suggest(key, Object.keys(PACKET_FIELDS))));
  if (isLookName(name)) record(doc.data, 'packets')[name] = packet;
  report(doc, line, path, packetProblems(name, packet));
}

export function readIcon(doc: DocParser, line: SourceLine): void {
  const t = line.tokens;
  const name = idOf(t[1]);
  const svg = t[2]?.kind === 'str' ? t[2].value : undefined;
  if (name === undefined || svg === undefined || t.length > 3) {
    lineError(doc, line, dslTexts().look.badIcon);
    return;
  }
  if (!isFree(doc, line, 'icons', name, t[1])) return;
  doc.mark(['icons', name], line, t[1], t[2]);
  if (isLookName(name)) record(doc.data, 'icons')[name] = svg;
  report(doc, line, ['icons', name], iconProblems(name, svg));
}

/* ---------- writing ---------- */

export function writeMotion(out: Out, name: string, { durationMs: duration, frames }: MotionDefinition): void {
  out.line(0, 'motion', name, formatDuration(duration));
  for (const { at, ...look } of frames) out.line(1, POINT_WORD, `${at}%`, writeAttrs(look, POINT_FIELDS));
}

export const writePacket = (out: Out, name: string, { label, ...look }: PacketDefinition): void => out.line(0, 'packet', name, label === undefined ? undefined : quote(label), writeAttrs(look, PACKET_FIELDS));

export const writeIcon = (out: Out, name: string, svg: string): void => out.line(0, 'icon', name, quote(svg));
