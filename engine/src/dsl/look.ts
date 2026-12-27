import { dslTexts } from '../i18n/dsl.js';
import { lookTexts } from '../i18n/look.js';
import { inOrder } from '../model/look/definitions.js';
import { FORMAT_DATA, FORMAT_MAX, FORMAT_STYLES, colorProblems, formatProblem, isLookName, isStyleSelector, meantFormat, styleProblems } from '../model/look/rules.js';
import { bodyProblems } from '../model/data/body-rules.js';
import { datasetProblems } from '../model/data/dataset-rules.js';
import type { Body, Dataset } from '../model/data/types.js';
import { NEW_IN_MOTION, NEW_IN_PACKET, SIDE_KEYS } from '../model/look/newer.js';
import type { MotionDefinition, PacketDefinition } from '../model/scene/data.js';
import { iconProblems, motionProblems, packetProblems } from '../model/scene/rules.js';
import type { Definitions, StyleRule } from '../specs/look.js';
import { readBody, writeBody } from './body.js';
import { readDataset, writeDataset } from './dataset.js';
import { applyKnown, isFree, report } from './definition.js';
import type { ReadError } from './hints.js';
import { BLOCK_WORD, FENCE, FORMAT_KEYWORD, flatten, isFence, quote, type SourceLine } from './lexer.js';
import { BLOCK_READERS, BLOCK_WORDS } from './scene-blocks.js';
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
export { FORMAT_KEYWORD };
/** With a `format`, a top-level line that starts with one of these is never a box. */
export const DEFINITION_WORDS = ['color', 'style', 'motion', 'packet', 'icon'] as const;
/** The definitions of `format 3`, which a pages file shares too, and what each diagram has of its own. */
const SHARED_DATA_WORDS = ['dataset', 'body'] as const;
export const DATA_WORDS = [...SHARED_DATA_WORDS, ...BLOCK_WORDS] as const;

export const definitionWords = (format: number): readonly string[] => (format >= FORMAT_DATA ? [...DEFINITION_WORDS, ...DATA_WORDS] : format >= FORMAT_STYLES ? DEFINITION_WORDS : []);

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
export function isDefinitionLine(line: SourceLine, format: number, type?: JsonValue): boolean {
  const [word, next, third] = line.tokens;
  return word?.kind === 'word' && definitionWords(format).includes(word.value) && !isArrowTok(next) && !(type === 'class' && isArrowTok(third));
}

/** Whether a line of a pages file defines something for all its pages. */
export const isSharedLine = (line: SourceLine, format: number): boolean => isDefinitionLine(line, format) && !includes(BLOCK_WORDS, line.tokens[0]?.value);

/** The format that `line` was meant for: a definition of a file that does not say it, or a point of an animation that lost its place. */
const meantBy = ({ tokens: [word, next], raw }: SourceLine): number | undefined => (word?.kind === 'word' && next !== undefined ? meantFormat(word.value, raw.slice(next.start)) : undefined);

/** The lines that a definition takes: its own one, those under it and, of a body, all until its closing quotes. */
function linesOf(line: SourceLine, all: readonly SourceLine[]): number[] {
  const own = [line.no, ...line.children.map(({ no }) => no)];
  if (line.tokens[0]?.value !== BLOCK_WORD || !line.raw.includes(FENCE)) return own;
  const close = all.find(({ no, raw }) => no > line.no && isFence(raw));
  return [...own, ...all.flatMap(({ no }) => (no > line.no && no <= (close?.no ?? line.no) ? [no] : []))];
}

/**
 * The errors of the definitions of a file with a smaller `format` say what they lack, once: one number fixes all of them. With one, an
 * animation point that is not under its line says where it goes. A line that is right as a box stays one.
 */
export function explainDefinitions(errors: ReadError[], lines: readonly SourceLine[], format: number): void {
  const isPoint = (line: SourceLine): boolean => format >= FORMAT_STYLES && line.tokens[0]?.value === POINT_WORD;
  const meant = lines.filter((line) => (meantBy(line) ?? 0) > format || (isPoint(line) && meantBy(line) !== undefined));
  if (meant.length === 0) return;
  const all = flatten([...lines]);
  const taken = new Map(meant.map((line) => [line, new Set(linesOf(line, all))]));
  const isTaken = (no: number): boolean => meant.some((line) => taken.get(line)?.has(no));
  const first = errors.findIndex(({ line }) => isTaken(line));
  const found = errors[first];
  if (!found) return;
  const owner = meant.find((line) => taken.get(line)?.has(found.line));
  const message = owner && isPoint(owner) ? dslTexts().look.loosePoint : lookTexts().needsFormat(Math.max(...meant.map((line) => meantBy(line) ?? 0)));
  const word = owner?.tokens[0];
  const place = owner && word ? { line: owner.no, col: word.start + 1, endCol: word.end + 1 } : undefined;
  const kept = errors.filter(({ line }, i) => i === first || !isTaken(line)).map((error) => (error === found && place ? { ...place, message, path: '' } : error));
  errors.splice(0, errors.length, ...kept);
}

function readColor(doc: DocParser, line: SourceLine): void {
  const t = line.tokens;
  const name = idOf(t[1]);
  const value = idOf(t[2]);
  if (name === undefined || value === undefined || t.length > 3) {
    doc.error(line, dslTexts().look.badColor, t[3] ?? t[2] ?? t[1] ?? t[0]);
    return;
  }
  if (!isFree(doc, line, 'colors', name, t[1])) return;
  const problems = colorProblems(name, value);
  const isValueRight = problems.every(({ message }) => message !== dslTexts().spec.freeColor);
  doc.mark(['colors', name], line, isValueRight ? t[1] : t[2]);
  if (isLookName(name)) record(doc.data, 'colors')[name] = value;
  report(doc, line, ['colors', name], problems);
}

function readStyle(doc: DocParser, line: SourceLine): void {
  const t = line.tokens;
  const selector = idOf(t[1]);
  const tail = doc.tail(line, 1, false);
  if (selector === undefined || tail.end !== 2) {
    doc.error(line, dslTexts().look.badStyle, t[tail.end > 2 ? 2 : 0]);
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

type Reader = (doc: DocParser, line: SourceLine) => void;
const READERS: Record<(typeof DEFINITION_WORDS)[number], Reader> = { color: readColor, style: readStyle, motion: readMotion, packet: readPacket, icon: readIcon };
const DATA_READERS: Record<(typeof DATA_WORDS)[number], Reader> = { dataset: readDataset, body: readBody, ...BLOCK_READERS };

export function readDefinition(doc: DocParser, line: SourceLine): void {
  const word = line.tokens[0]?.value;
  doc.consume(line, word === BLOCK_WORD);
  if (includes(DATA_WORDS, word)) DATA_READERS[word](doc, line);
  if (!includes(DEFINITION_WORDS, word)) return;
  READERS[word](doc, line);
  if (word !== 'motion' && !(word === 'packet' && doc.hasData) && line.children[0]) doc.error(line.children[0], dslTexts().look.withChildren);
}

/* ---------- writing ---------- */

function areWritable<T>(v: unknown, isRight: (name: string, value: unknown) => boolean): v is Record<string, T> {
  const found = isObject(v) ? Object.entries(v) : [];
  return found.length > 0 && found.every(([name, value]) => isRight(name, value));
}

/** Whether a definition has what an older format cannot say in a line. */
const usesData = (v: unknown, keys: readonly string[]): boolean => isObject(v) && (keys.some((key) => v[key] !== undefined) || (Array.isArray(v.frames) && v.frames.some((frame) => usesData(frame, SIDE_KEYS))));

/** The definitions that lines can hold; the others are written with `set`. */
export function writableDefinitions({ colors, styles, motions, packets, icons, datasets, bodies }: Record<string, unknown>, format = FORMAT_DATA): Partial<Definitions> {
  if (format < FORMAT_STYLES) return {};
  const hasData = format >= FORMAT_DATA;
  return {
    ...(areWritable<string>(colors, (name, value) => colorProblems(name, value).length === 0) ? { colors } : {}),
    ...(areWritable<StyleRule>(styles, (selector, rule) => isObject(rule) && styleProblems(selector, rule).length === 0) ? { styles } : {}),
    ...(areWritable<MotionDefinition>(motions, (name, motion) => motionProblems(name, motion).length === 0 && (hasData || !usesData(motion, NEW_IN_MOTION))) ? { motions } : {}),
    ...(areWritable<PacketDefinition>(packets, (name, packet) => packetProblems(name, packet).length === 0 && !(isObject(packet) && Array.isArray(packet.fields) && packet.fields.length === 0) && (hasData || !usesData(packet, NEW_IN_PACKET))) ? { packets } : {}),
    ...(areWritable<string>(icons, (name, svg) => iconProblems(name, svg).length === 0) ? { icons } : {}),
    ...(hasData && areWritable<Dataset>(datasets, (id, set) => datasetProblems(id, set).length === 0) ? { datasets } : {}),
    ...(hasData && areWritable<Body>(bodies, (name, body) => bodyProblems(name, body).length === 0) ? { bodies } : {}),
  };
}

const byName = <T>(found: Record<string, T>): [string, T][] => Object.entries(found).sort(([a], [b]) => (a < b ? -1 : 1));

export function writeDefinitions(out: Out, { colors = {}, styles = {}, motions = {}, packets = {}, icons = {}, datasets = {}, bodies = {} }: Partial<Definitions>): void {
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
  for (const [id, set] of byName(datasets)) {
    out.blank();
    writeDataset(out, id, set);
  }
  for (const [name, body] of byName(bodies)) {
    out.blank();
    writeBody(out, name, body);
  }
}
