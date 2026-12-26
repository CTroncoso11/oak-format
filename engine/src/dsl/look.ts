import { dslTexts } from '../i18n/dsl.js';
import { lookTexts } from '../i18n/look.js';
import { inOrder } from '../model/look/definitions.js';
import { FORMAT_MAX, FORMAT_STYLES, colorProblems, formatProblem, isLookName, isStyleSelector, looksDefined, styleProblems } from '../model/look/rules.js';
import type { MotionDefinition, PacketDefinition } from '../model/scene/data.js';
import { iconProblems, motionProblems, packetProblems } from '../model/scene/rules.js';
import type { Definitions, StyleRule } from '../specs/look.js';
import type { Diagnostic } from '../source-map.js';
import { applyKnown, isFree, report } from './definition.js';
import { quote, type SourceLine } from './lexer.js';
import { POINT_WORD, readIcon, readMotion, readPacket, writeIcon, writeMotion, writePacket } from './moves.js';
import { isArrowTok, suggest, writeAttrs, type Out, type Path } from './context.js';
import type { DocParser } from './document.js';
import { isObject, record, type FieldTable, type JsonObject, type JsonValue } from './values.js';
import { EDGE_MARKERS, EDGE_ROUTES, SHAPE_COLORS, includes } from './vocab.js';
import { CARGO_FIELDS, MOTION_FIELDS, SHADOW_FIELDS, STROKE_FIELDS, TEXT_FIELDS, idOf } from './families/shared.js';

/**
 * The definitions of a file, only when its first line has a `format`; the last three words are in moves.ts:
 *   color marca "#c33c00"
 *   style .critico [fill: "#fde8e8", stroke: marca]
 */
export const FORMAT_KEYWORD = 'format';
/** With a `format`, a top-level line that starts with one of these is never a box. */
export const DEFINITION_WORDS = ['color', 'style', 'motion', 'packet', 'icon'] as const;

const STYLE: FieldTable = {
  order: 'num',
  fill: 'any',
  fillTo: 'str',
  fillAngle: 'num',
  stroke: 'str',
  radius: 'num',
  color: { enum: SHAPE_COLORS },
  ...TEXT_FIELDS,
  ...SHADOW_FIELDS,
  ...STROKE_FIELDS,
  route: { enum: EDGE_ROUTES },
  start: { enum: EDGE_MARKERS },
  end: { enum: EDGE_MARKERS },
  ...MOTION_FIELDS,
  ...CARGO_FIELDS,
};
/** `on` can be the name of a colour, but a free shape takes no colour there. */
const SHAPE_STYLE: FieldTable = { ...STYLE, fill: 'bool' };

export { formatProblem as formatIssue };
/** A file for a newer program: the rest of it is not read. */
export const isTooNew = (format: JsonValue | undefined): boolean => typeof format === 'number' && Number.isInteger(format) && format > FORMAT_MAX;
export const isWritableFormat = (format: unknown): format is number => typeof format === 'number' && Number.isInteger(format) && format >= FORMAT_STYLES;

/** `a -> b` and, in a class diagram, `a "1" --> "*" b` are connections. */
export function isDefinitionLine(line: SourceLine, type?: JsonValue): boolean {
  const [word, next, third] = line.tokens;
  return word?.kind === 'word' && includes(DEFINITION_WORDS, word.value) && !isArrowTok(next) && !(type === 'class' && isArrowTok(third));
}

/** What was meant with `line`: a definition of a file that does not say its `format`, or a point of an animation that lost its place. */
const isMeant = ({ tokens: [word, next], raw }: SourceLine): boolean => word?.kind === 'word' && next !== undefined && looksDefined(word.value, raw.slice(next.start));

/**
 * The errors of the definitions of a file without a `format` say what they lack, once: one number fixes all of them. With one, an
 * animation point that is not under its line says where it goes. A line that is right as a box stays one.
 */
export function explainDefinitions(errors: Diagnostic[], lines: readonly SourceLine[], hasFormat: boolean): void {
  const meant = lines.filter((line) => isMeant(line) && (!hasFormat || line.tokens[0]?.value === POINT_WORD));
  if (meant.length === 0) return;
  const at = new Set(meant.flatMap((line) => [line.no, ...line.children.map(({ no }) => no)]));
  const first = errors.findIndex(({ line }) => at.has(line));
  const found = errors[first];
  if (!found) return;
  const message = hasFormat ? dslTexts().look.loosePoint : lookTexts().needsFormat(FORMAT_STYLES);
  const owner = meant.find((line) => line.no === found.line || line.children.some(({ no }) => no === found.line));
  const kept = errors.filter(({ line }, i) => i === first || !at.has(line)).map((error) => (error === found && owner ? { line: owner.no, col: owner.indent + 1, endCol: owner.raw.trimEnd().length + 1, message, path: '' } : error));
  errors.splice(0, errors.length, ...kept);
}

function readColor(doc: DocParser, line: SourceLine): void {
  const t = line.tokens;
  const name = idOf(t[1]);
  const value = idOf(t[2]);
  if (name === undefined || value === undefined || t.length > 3) {
    doc.error(line, dslTexts().look.badColor, t[0], t[t.length - 1]);
    return;
  }
  if (!isFree(doc, line, 'colors', name, t[1])) return;
  doc.mark(['colors', name], line, t[1], t[2]);
  if (isLookName(name)) record(doc.data, 'colors')[name] = value;
  report(doc, line, ['colors', name], colorProblems(name, value));
}

function readStyle(doc: DocParser, line: SourceLine): void {
  const t = line.tokens;
  const selector = idOf(t[1]);
  const tail = doc.tail(line, 1, false);
  if (selector === undefined || tail.end !== 2) {
    doc.error(line, dslTexts().look.badStyle, t[0], t[t.length - 1]);
    return;
  }
  if (!isFree(doc, line, 'styles', selector, t[1])) return;
  const path: Path = ['styles', selector];
  doc.mark(path, line, t[1]);
  const rule: JsonObject = { order: doc.nextOrder() };
  applyKnown(doc, line, tail.attrs, selector === 'shape' ? SHAPE_STYLE : STYLE, rule, path, dslTexts().look.style, (key) => lookTexts().unknownProperty(key, suggest(key, Object.keys(STYLE))));
  if (isStyleSelector(selector)) record(doc.data, 'styles')[selector] = rule;
  report(doc, line, path, styleProblems(selector, rule));
}

const READERS: Record<(typeof DEFINITION_WORDS)[number], (doc: DocParser, line: SourceLine) => void> = { color: readColor, style: readStyle, motion: readMotion, packet: readPacket, icon: readIcon };

export function readDefinition(doc: DocParser, line: SourceLine): void {
  doc.consume(line);
  const word = line.tokens[0]?.value;
  if (!includes(DEFINITION_WORDS, word)) return;
  READERS[word](doc, line);
  if (word !== 'motion' && line.children[0]) doc.error(line.children[0], dslTexts().look.withChildren);
}

/* ---------- writing ---------- */

function areWritable<T>(v: unknown, isRight: (name: string, value: unknown) => boolean): v is Record<string, T> {
  const found = isObject(v) ? Object.entries(v) : [];
  return found.length > 0 && found.every(([name, value]) => isRight(name, value));
}

/** The definitions that lines can hold; the others are written with `set`. */
export function writableDefinitions({ colors, styles, motions, packets, icons }: Record<string, unknown>): Partial<Definitions> {
  return {
    ...(areWritable<string>(colors, (name, value) => colorProblems(name, value).length === 0) ? { colors } : {}),
    ...(areWritable<StyleRule>(styles, (selector, rule) => isObject(rule) && styleProblems(selector, rule).length === 0) ? { styles } : {}),
    ...(areWritable<MotionDefinition>(motions, (name, motion) => motionProblems(name, motion).length === 0) ? { motions } : {}),
    ...(areWritable<PacketDefinition>(packets, (name, packet) => packetProblems(name, packet).length === 0) ? { packets } : {}),
    ...(areWritable<string>(icons, (name, svg) => iconProblems(name, svg).length === 0) ? { icons } : {}),
  };
}

const byName = <T>(found: Record<string, T>): [string, T][] => Object.entries(found).sort(([a], [b]) => (a < b ? -1 : 1));

export function writeDefinitions(out: Out, { colors = {}, styles = {}, motions = {}, packets = {}, icons = {} }: Partial<Definitions>): void {
  out.blank();
  for (const [name, value] of byName(colors)) out.line(0, 'color', name, quote(value));
  out.blank();
  inOrder(styles).forEach(([selector, { order, ...look }], i) => {
    out.line(0, 'style', selector, writeAttrs(order === i + 1 ? look : { order, ...look }, STYLE));
  });
  out.blank();
  for (const [name, motion] of byName(motions)) writeMotion(out, name, motion);
  out.blank();
  for (const [name, packet] of byName(packets)) writePacket(out, name, packet);
  out.blank();
  for (const [name, svg] of byName(icons)) writeIcon(out, name, svg);
}
