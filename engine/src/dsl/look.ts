import { dslTexts } from '../i18n/dsl.js';
import { lookTexts } from '../i18n/look.js';
import { packageProblems, transitionProblems, valueProblems } from '../model/four/rules.js';
import type { PackageCopy } from '../model/four/types.js';
import { ALL_DEFINITION_KEYS, inOrder } from '../model/look/definitions.js';
import { firstUse } from '../model/look/format.js';
import { isObject as isJsonObject } from '../model/model.js';
import { FORMAT_DATA, FORMAT_FIVE, FORMAT_FOUR, FORMAT_MAX, FORMAT_STYLES, colorProblems, formatProblem, isLookName, isStyleSelector, meantFormat, styleFormat, styleProblems, type LookProblem } from '../model/look/rules.js';
import { bodyProblems } from '../model/data/body-rules.js';
import { datasetProblems } from '../model/data/dataset-rules.js';
import { iconProblems, motionProblems, packetProblems } from '../model/scene/rules.js';
import type { Definitions } from '../specs/look.js';
import { readBody, writeBody } from './body.js';
import { readDataset, writeDataset } from './dataset.js';
import { applyKnown, isFree, report } from './definition.js';
import type { ReadError } from './hints.js';
import { BLOCK_WORD, FENCE, FORMAT_KEYWORD, flatten, isFence, quote, type SourceLine } from './lexer.js';
import { BLOCK_READERS, BLOCK_WORDS } from './scene-blocks.js';
import { POINT_WORD, readIcon, readMotion, readPacket, writeIcon, writeMoves, writePacket } from './moves.js';
import { isArrowTok, suggest, writeAttrs, type Out, type Path } from './context.js';
import type { DocParser } from './document.js';
import { isObject, record, type FieldTable, type JsonObject, type JsonValue } from './values.js';
import { EDGE_MARKERS, EDGE_ROUTES, SHAPE_COLORS, includes } from './vocab.js';
import { NEW_LOOK_FIELDS } from './families/dress.js';
import { CARGO_FIELDS, MOTION_FIELDS, SHADOW_FIELDS, STROKE_FIELDS, TEXT_FIELDS, idOf } from './families/shared.js';
import { FOUR_READERS, FOUR_WORDS, PACKAGE_HEAD_FIELDS, PACKAGE_WORDS, readPackage } from './four.js';
import { isWritableEffect, isWritableTemplate, writeEffect, writeTemplate, writeValue } from './four-write.js';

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

export const definitionWords = (format: number): readonly string[] =>
  format >= FORMAT_FOUR ? [...DEFINITION_WORDS, ...DATA_WORDS, ...FOUR_WORDS] : format >= FORMAT_DATA ? [...DEFINITION_WORDS, ...DATA_WORDS] : format >= FORMAT_STYLES ? DEFINITION_WORDS : [];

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
const STYLE_4: FieldTable = { class: 'str', ...STYLE };
const SHAPE_STYLE_4: FieldTable = { class: 'str', ...SHAPE_STYLE };
const STYLE_5: FieldTable = { ...STYLE_4, ...NEW_LOOK_FIELDS };
const SHAPE_STYLE_5: FieldTable = { ...SHAPE_STYLE_4, ...NEW_LOOK_FIELDS };

/** What the brackets of a style take. */
function styleFields(selector: string, format: number): FieldTable {
  if (selector === 'shape') return format >= FORMAT_FIVE ? SHAPE_STYLE_5 : format >= FORMAT_FOUR ? SHAPE_STYLE_4 : SHAPE_STYLE;
  return format >= FORMAT_FIVE ? STYLE_5 : format >= FORMAT_FOUR ? STYLE_4 : STYLE;
}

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
export const sharedWords = (format: number): readonly string[] => definitionWords(format).filter((word) => !includes(BLOCK_WORDS, word));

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
  const needed = styleFormat(selector);
  if (needed !== undefined && doc.format < needed) {
    doc.error(line, lookTexts().needsFormat(needed), t[1]);
    return;
  }
  if (!isFree(doc, line, 'styles', selector, t[1])) return;
  const path: Path = ['styles', selector];
  doc.mark(path, line, t[1]);
  const rule: JsonObject = { order: doc.nextOrder() };
  const table = styleFields(selector, doc.format);
  applyKnown(doc, line, tail.attrs, table, rule, path, dslTexts().look.style, (key) =>
    !doc.hasFour && key === 'class' ? lookTexts().needsFormat(FORMAT_FOUR) : !doc.hasFive && styleFormat(selector, key) !== undefined ? lookTexts().needsFormat(FORMAT_FIVE) : lookTexts().unknownProperty(key, suggest(key, Object.keys(table))),
  );
  if (isStyleSelector(selector)) record(doc.data, 'styles')[selector] = rule;
  report(doc, line, path, styleProblems(selector, rule));
}

type Reader = (doc: DocParser, line: SourceLine) => void;
/** What a file and a package read alike; `palette` is only of a package. */
const READERS: Record<(typeof PACKAGE_WORDS)[number], Reader> = { color: readColor, style: readStyle, motion: readMotion, packet: readPacket, icon: readIcon, ...FOUR_READERS };
const DATA_READERS: Record<(typeof DATA_WORDS)[number], Reader> = { dataset: readDataset, body: readBody, ...BLOCK_READERS };

function readOne(doc: DocParser, line: SourceLine, word: (typeof PACKAGE_WORDS)[number]): void {
  READERS[word](doc, line);
  const hasLines = word === 'motion' || word === 'template' || word === 'transition' || word === 'effect' || (word === 'packet' && doc.hasData);
  if (!hasLines && line.children[0]) doc.error(line.children[0], dslTexts().look.withChildren);
}

function readPackageLine(doc: DocParser, line: SourceLine): void {
  const word = line.tokens[0]?.value ?? '';
  const isKnown = includes(PACKAGE_WORDS, word);
  doc.consume(line, !isKnown);
  if (isKnown) readOne(doc, line, word);
  else doc.error(line, dslTexts().four.packageLine(PACKAGE_WORDS.join(', '), word), line.tokens[0]);
}

export function readDefinition(doc: DocParser, line: SourceLine): void {
  const word = line.tokens[0]?.value;
  doc.consume(line, word === BLOCK_WORD);
  if (includes(DATA_WORDS, word)) DATA_READERS[word](doc, line);
  else if (word === 'package') readPackage(doc, line, readPackageLine);
  else if (includes(PACKAGE_WORDS, word)) readOne(doc, line, word);
}

/* ---------- writing ---------- */

export type WritableDefinitions = Partial<Omit<Definitions, 'palette' | 'format'>>;
type WritableKey = keyof WritableDefinitions;
type IsRight = (name: string, value: unknown, format: number) => boolean;

const hasNo =
  (problemsOf: (name: string, value: unknown) => LookProblem[]): IsRight =>
  (name, value) =>
    problemsOf(name, value).length === 0;

/** A copy goes in lines whole or not at all: each of its parts has to have something. */
function isWritablePackage(name: string, copy: unknown): boolean {
  if (!isObject(copy) || packageProblems(name, copy).length > 0) return false;
  const { version: _version, order: _order, title: _title, author: _author, license: _license, hash: _hash, palette, ...content } = copy;
  const written = writableDefinitions(content, FORMAT_MAX);
  return (palette === undefined || (isObject(palette) && Object.keys(palette).length > 0)) && Object.keys(content).every((key) => Object.hasOwn(written, key));
}

const IS_RIGHT: Record<WritableKey, IsRight> = {
  colors: hasNo(colorProblems),
  styles: (selector, rule) => isObject(rule) && styleProblems(selector, rule).length === 0,
  motions: hasNo(motionProblems),
  packets: (name, packet, format) => hasNo(packetProblems)(name, packet, format) && !(isObject(packet) && Array.isArray(packet.fields) && packet.fields.length === 0),
  icons: hasNo(iconProblems),
  datasets: hasNo(datasetProblems),
  bodies: hasNo(bodyProblems),
  values: hasNo(valueProblems),
  templates: isWritableTemplate,
  transitions: hasNo(transitionProblems),
  effects: isWritableEffect,
  packages: isWritablePackage,
};

const isWritable = <K extends WritableKey>(key: K, found: unknown, format: number): found is NonNullable<WritableDefinitions[K]> =>
  isJsonObject(found) && Object.keys(found).length > 0 && Object.entries(found).every(([name, value]) => IS_RIGHT[key](name, value, format)) && firstUse({ [key]: found }, format) === undefined;

function addWritable<K extends WritableKey>(to: WritableDefinitions, key: K, found: unknown, format: number): void {
  if (isWritable(key, found, format)) to[key] = found;
}

/** The definitions that lines can hold; the others are written with `set`. */
export function writableDefinitions(data: Record<string, unknown>, format: number): WritableDefinitions {
  const found: WritableDefinitions = {};
  if (format >= FORMAT_STYLES) for (const key of ALL_DEFINITION_KEYS) addWritable(found, key, data[key], format);
  return found;
}

const byName = <T>(found: Record<string, T>): [string, T][] => Object.entries(found).sort(([a], [b]) => (a < b ? -1 : 1));

function writePackage(out: Out, name: string, copy: PackageCopy, place: number): void {
  const { version, order, title, author, license, hash, palette = {}, ...content } = copy;
  out.line(0, 'package', name, String(version), writeAttrs({ title, author, license, hash, ...(order === place ? {} : { order }) }, PACKAGE_HEAD_FIELDS));
  for (const [key, pair] of byName(palette)) out.line(1, 'palette', key, ...pair.map(quote));
  writeDefinitions(out, content, 1);
}

/** `depth` is 1 for those of a package, which go together. */
export function writeDefinitions(
  out: Out,
  { colors = {}, styles = {}, motions = {}, packets = {}, icons = {}, datasets = {}, bodies = {}, values = {}, templates = {}, transitions = {}, effects = {}, packages = {} }: WritableDefinitions,
  depth = 0,
): void {
  const gap = (): void => (depth === 0 ? out.blank() : undefined);
  const inPlace = Object.entries(packages).sort(([a, { order: x }], [b, { order: y }]) => x - y || (a < b ? -1 : 1));
  for (const [i, [name, copy]] of inPlace.entries()) {
    gap();
    writePackage(out, name, copy, i + 1);
  }
  gap();
  for (const [name, value] of byName(values)) writeValue(out, name, value, depth);
  gap();
  for (const [name, template] of byName(templates)) writeTemplate(out, name, template, depth);
  gap();
  for (const [name, value] of byName(colors)) out.line(depth, 'color', name, quote(value));
  gap();
  inOrder(styles).forEach(([selector, { order, ...look }], i) => out.line(depth, 'style', selector, writeAttrs(order === i + 1 ? look : { order, ...look }, styleFields(selector, FORMAT_FIVE))));
  gap();
  for (const [name, motion] of byName(motions)) writeMoves(out, 'motion', name, motion, depth);
  gap();
  for (const [name, transition] of byName(transitions)) writeMoves(out, 'transition', name, transition, depth);
  gap();
  for (const [name, effect] of byName(effects)) writeEffect(out, name, effect, depth);
  gap();
  for (const [name, packet] of byName(packets)) writePacket(out, name, packet, depth);
  gap();
  for (const [name, svg] of byName(icons)) writeIcon(out, name, svg, depth);
  for (const [id, set] of byName(datasets)) {
    gap();
    writeDataset(out, id, set);
  }
  for (const [name, body] of byName(bodies)) {
    gap();
    writeBody(out, name, body);
  }
}
