import { dslTexts } from '../i18n/dsl.js';
import { lookTexts } from '../i18n/look.js';
import { METER_KINDS } from '../model/data/types.js';
import { PACKAGE_NAME, PACKAGE_VERSION_MAX } from '../model/four/limits.js';
import { effectProblems, packageProblems, templateProblems, transitionProblems, valueProblems } from '../model/four/rules.js';
import { EFFECT_TARGET } from '../model/four/types.js';
import { durationMs } from '../model/duration.js';
import { FRAMES_MAX } from '../model/limits.js';
import { isHexColor, isLookName } from '../model/look/rules.js';
import { readActions } from './actions.js';
import { suggest, type Path } from './context.js';
import { applyKnown, isFree, report } from './definition.js';
import type { DocParser } from './document.js';
import { idOf, PAINT_FIELDS, TEXT_FIELDS } from './families/shared.js';
import { isNumberText, type SourceLine } from './lexer.js';
import { readFrames } from './moves.js';
import { readParts } from './parts.js';
import { put, record, type FieldTable, type JsonObject } from './values.js';
import { BPMN_MARKERS, COMPONENT_PORTS, SHAPE_COLORS, STATUSES } from './vocab.js';

export const FOUR_WORDS = ['value', 'template', 'transition', 'effect', 'package'] as const;
export const PACKAGE_WORDS = ['palette', 'color', 'style', 'motion', 'packet', 'icon', 'value', 'template', 'transition', 'effect'] as const;

/** The fields of a box a template can give, except its id and its place. */
export const TEMPLATE_FIELDS: FieldTable = {
  label: 'str',
  title: 'str',
  sub: 'str',
  text: 'str',
  name: 'str',
  tech: 'str',
  kind: 'str',
  marker: { enum: BPMN_MARKERS },
  icon: 'str',
  status: { enum: STATUSES },
  w: 'num',
  h: 'num',
  width: 'num',
  height: 'num',
  source: 'str',
  stereotype: 'str',
  lines: 'strs',
  variant: 'str',
  box3d: 'bool',
  entry: 'str',
  exit: 'str',
  do: 'str',
  note: 'str',
  ports: { enum: COMPONENT_PORTS },
  table: 'str',
  show: 'strs',
  rows: 'num',
  meter: 'str',
  meterAs: { enum: METER_KINDS },
  value: 'num',
  warn: 'num',
  crit: 'num',
  max: 'num',
  unit: 'str',
  endpoints: 'any',
  attributes: 'strs',
  methods: 'strs',
  columns: 'any',
  states: 'any',
  children: 'any',
  items: 'strs',
  checked: 'bool',
  start: 'str',
  after: 'idOrIds',
  lag: 'str',
  duration: 'str',
  end: 'str',
  milestone: 'bool',
  progress: 'num',
  owner: 'str',
  date: 'str',
  collapsed: 'bool',
  color: { enum: SHAPE_COLORS },
  ...PAINT_FIELDS,
  ...TEXT_FIELDS,
  as: 'str',
};

export const PACKAGE_HEAD_FIELDS: FieldTable = { title: 'str', author: 'str', license: 'str', hash: 'str', order: 'num' };

/* ---------- reading ---------- */

function readValue(doc: DocParser, line: SourceLine): void {
  const t = line.tokens;
  const name = idOf(t[1]);
  const text = t[2];
  if (name === undefined || text?.kind !== 'str' || t.length !== 3) {
    doc.error(line, dslTexts().four.badValue, t[2]?.kind === 'str' ? (t[3] ?? t[2]) : (t[2] ?? t[1] ?? t[0]));
    return;
  }
  if (!isFree(doc, line, 'values', name, t[1])) return;
  const path: Path = ['values', name];
  const problems = valueProblems(name, text.value);
  doc.mark(path, line, problems.length > 0 ? t[1] : text);
  if (isLookName(name)) put(record(doc.data, 'values'), name, text.value);
  report(doc, line, path, problems);
}

function readTemplate(doc: DocParser, line: SourceLine): void {
  const t = line.tokens;
  const name = idOf(t[1]);
  const tail = doc.tail(line, 2, false);
  if (name === undefined || tail.end !== 2) {
    doc.error(line, dslTexts().four.badTemplate, tail.end > 2 ? t[2] : (t[1] ?? t[0]));
    return;
  }
  if (!isFree(doc, line, 'templates', name, t[1])) return;
  const path: Path = ['templates', name];
  doc.mark(path, line, t[1]);
  const template: JsonObject = {};
  const unknown = (key: string): string => dslTexts().context.unknownField(key, dslTexts().what.template, suggest(key, Object.keys(TEMPLATE_FIELDS)));
  applyKnown(doc, line, tail.attrs, TEMPLATE_FIELDS, template, path, dslTexts().what.template, unknown);
  readParts(doc, line, template, path);
  if (isLookName(name)) put(record(doc.data, 'templates'), name, template);
  report(doc, line, path, templateProblems(name, template));
}

function readTransition(doc: DocParser, line: SourceLine): void {
  // Its `transitions` are the connections between its states.
  if (doc.data.type === 'state') {
    for (const child of line.children) doc.consume(child);
    doc.error(line, dslTexts().four.transitionInState, line.tokens[0]);
    return;
  }
  const t = line.tokens;
  const name = idOf(t[1]);
  const duration = t[2]?.kind === 'word' ? durationMs(t[2].value) : undefined;
  if (name === undefined || duration === undefined || t.length !== 3) {
    doc.error(line, dslTexts().four.badTransition, name === undefined ? t[0] : (t[2] ?? t[1]));
    return;
  }
  if (!isFree(doc, line, 'transitions', name, t[1])) return;
  const path: Path = ['transitions', name];
  doc.mark(path, line, t[1]);
  doc.mark([...path, 'durationMs'], line, t[2]);
  doc.mark([...path, 'frames'], line.children[FRAMES_MAX] ?? line);
  const frames = readFrames(doc, line, path);
  const transition: JsonObject = { durationMs: duration, frames };
  if (isLookName(name)) put(record(doc.data, 'transitions'), name, transition);
  if (frames.length > 0 || line.children.length === 0) report(doc, line, path, transitionProblems(name, transition));
}

function readEffect(doc: DocParser, line: SourceLine): void {
  const t = line.tokens;
  const name = idOf(t[1]);
  const target = idOf(t[2]);
  if (name === undefined || target !== EFFECT_TARGET || t.length !== 3) {
    doc.error(line, dslTexts().four.badEffect, name === undefined ? t[0] : (t[2] ?? t[1]));
    return;
  }
  if (!isFree(doc, line, 'effects', name, t[1])) return;
  const path: Path = ['effects', name];
  doc.mark(path, line, t[1]);
  const before = doc.errors.length;
  const actions = readActions(doc, line.children, [...path, 'actions']);
  const effect: JsonObject = { actions };
  if (isLookName(name)) put(record(doc.data, 'effects'), name, effect);
  if (doc.errors.length === before) report(doc, line, path, effectProblems(name, effect));
}

function readPalette(doc: DocParser, line: SourceLine): void {
  const t = line.tokens;
  const name = idOf(t[1]);
  const light = t[2];
  const dark = t[3];
  const isColors = light?.kind === 'str' && dark?.kind === 'str' && isHexColor(light.value) && isHexColor(dark.value);
  if (name === undefined || !isColors || t.length !== 4) {
    doc.error(line, dslTexts().four.badPalette, t.length > 4 ? t[4] : (t[3] ?? t[2] ?? t[1] ?? t[0]), undefined, name === undefined ? [] : ['palette', name]);
    return;
  }
  if (!isFree(doc, line, 'palette', name, t[1])) return;
  const path: Path = ['palette', name];
  doc.mark(path, line, t[1]);
  if (!isLookName(name)) {
    doc.error(line, lookTexts().badName(name), t[1], undefined, path);
    return;
  }
  put(record(doc.data, 'palette'), name, [light.value, dark.value]);
}

/** `readLine` reads each line under it into the copy, as a line of a file. */
export function readPackage(doc: DocParser, line: SourceLine, readLine: (doc: DocParser, line: SourceLine) => void): void {
  const t = line.tokens;
  const [, nameTok, versionTok] = t;
  const name = idOf(nameTok);
  const tail = doc.tail(line, 3, false);
  const version = versionTok?.kind === 'word' && isNumberText(versionTok.value) ? Number(versionTok.value) : 0;
  const isNamed = name !== undefined && PACKAGE_NAME.test(name);
  const hasVersion = Number.isInteger(version) && version >= 1 && version <= PACKAGE_VERSION_MAX;
  if (!isNamed || !hasVersion || tail.end !== 3) {
    doc.error(line, dslTexts().four.badPackage, (!isNamed ? nameTok : !hasVersion ? (versionTok ?? nameTok) : t[3]) ?? t[0]);
    return;
  }
  if (!isFree(doc, line, 'packages', name, nameTok)) return;
  const path: Path = ['packages', name];
  const packages = record(doc.data, 'packages');
  const copy: JsonObject = { version, order: Object.keys(packages).length + 1 };
  doc.mark(path, line, nameTok);
  doc.mark([...path, 'version'], line, versionTok);
  const unknown = (key: string): string => dslTexts().context.unknownField(key, dslTexts().what.package, suggest(key, Object.keys(PACKAGE_HEAD_FIELDS)));
  applyKnown(doc, line, tail.attrs, PACKAGE_HEAD_FIELDS, copy, path, dslTexts().what.package, unknown);
  put(packages, name, copy);
  const child = doc.within(copy, path);
  for (const childLine of line.children) readLine(child, childLine);
  const said = new Set(doc.errors.map(({ path: where }) => where));
  for (const { path: where, message } of packageProblems(name, copy)) {
    const full = [...path, ...where];
    const key = full.join('.');
    if (said.has(key)) continue;
    said.add(key);
    doc.errors.push({ ...(doc.locate(full) ?? doc.span(line)), message, path: key });
  }
}

export const FOUR_READERS = {
  palette: readPalette,
  value: readValue,
  template: readTemplate,
  transition: readTransition,
  effect: readEffect,
};
