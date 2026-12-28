import { dslTexts } from '../i18n/dsl.js';
import { lookTexts } from '../i18n/look.js';
import { sceneTexts } from '../i18n/scene.js';
import { COUNT_WITHS, WRITE_PARTS, WRITE_WITHS } from '../model/data/types.js';
import { ACTION_KINDS, FORMAT_2_ACTIONS, SHOW_WITHS, type ActionKind } from '../model/kinds.js';
import { firstUse } from '../model/look/format.js';
import { FORMAT_DATA, FORMAT_FOUR, FORMAT_STYLES } from '../model/look/rules.js';
import type { Action, ActionTarget } from '../model/scene/data.js';
import { actionListProblems } from '../model/scene/rules.js';
import { cellsOf } from './cells.js';
import { isArrowTok, isPunct, suggest, valueStart, writeAttrs, type AttrItem, type Out, type Path } from './context.js';
import { DATA_HEADS, dataHeadText, freeItems, freeKeyOf, isNewAction, isOption } from './data-actions.js';
import { applyKnown } from './definition.js';
import type { DocParser } from './document.js';
import { idOf } from './families/shared.js';
import { addsBefore, removes, type Hint } from './hints.js';
import { formatWord, isNumberText, quote, type SourceLine, type Token } from './lexer.js';
import { EASE_FIELD, SET_FIELDS, SET_FIELDS_3, withoutSides } from './moves.js';
import { isObject, put, type FieldTable, type JsonObject, type JsonValue } from './values.js';
import { includes } from './vocab.js';

/**
 * What happens in a step. A line starts when the one it is indented under ends:
 *   send pedido app -> api -> db [over: 1s, count: 3]
 *     play latido on api [times: 2]
 *     set api -> db [color: red, over: 300ms]
 *     show aviso, api -> aviso [with: fade]
 * The ones that came with `format 3` are in data-actions.ts.
 */
const ON_WORD = 'on';
const TO = '->';

const TIMED: FieldTable = { over: 'ms', delay: 'ms' };
const SHOW: FieldTable = { ...TIMED, with: { enum: SHOW_WITHS }, ...EASE_FIELD };
/** What goes between the brackets of each action. */
const ACTION_FIELDS: Record<ActionKind, FieldTable> = {
  send: { ...TIMED, count: 'num', every: 'ms', ...EASE_FIELD },
  play: { ...TIMED, times: 'num' },
  set: { ...SET_FIELDS, ...TIMED, ...EASE_FIELD },
  show: SHOW,
  hide: SHOW,
  count: { before: 'str', after: 'str', with: { enum: COUNT_WITHS }, ...TIMED, ...EASE_FIELD },
  write: { with: { enum: WRITE_WITHS }, on: { enum: WRITE_PARTS }, ...TIMED },
  camera: { zoom: 'num', cut: 'bool', ...TIMED, ...EASE_FIELD },
  insert: TIMED,
  update: TIMED,
  delete: TIMED,
  select: TIMED,
  data: TIMED,
  value: TIMED,
  run: { delay: 'ms' },
};
/** What `set` had before `format 4`, and before `format 3`. */
const SET_3: FieldTable = { ...SET_FIELDS_3, ...TIMED, ...EASE_FIELD };
const SET_2 = withoutSides(SET_3);
/** What an action takes in a format. */
export const actionFields = (kind: ActionKind, format: number): FieldTable => (kind !== 'set' || format >= FORMAT_FOUR ? ACTION_FIELDS[kind] : format >= FORMAT_DATA ? SET_3 : SET_2);
/** The attributes whose field has another name in the data. */
const FIELDS = { over: 'overMs', delay: 'delayMs', every: 'everyMs' } as const;
const fieldOf = (kind: ActionKind, key: string): string => (kind === 'write' && key === ON_WORD ? 'part' : (Object.entries(FIELDS).find(([written]) => written === key)?.[1] ?? key));

/* ---------- reading ---------- */

const isTo = (tok: Token | undefined): boolean => tok?.kind === 'word' && tok.value === TO;

/** A comma between each two words in a row; none when there is more than words. */
function separates(tokens: readonly Token[]): Hint | undefined {
  if (tokens.some((tok) => tok.kind !== 'word' || isArrowTok(tok))) return undefined;
  return { kind: 'add', text: ',', edits: tokens.slice(0, -1).map(({ end }) => ({ from: end, to: end, insert: ',' })) };
}

interface WrittenTarget {
  target: ActionTarget;
  first: Token;
  last: Token;
}

/** `a, b -> c`: the pieces and the connections between two places of a line. */
export function readTargets(doc: DocParser, line: SourceLine, start: number, end: number): WrittenTarget[] | undefined {
  const t = line.tokens;
  const found: WrittenTarget[] = [];
  let k = start;
  while (k < end) {
    const from = t[k];
    if (!from || from.kind === 'punct') {
      doc.error(line, dslTexts().animate.expectedId(from?.value ?? ''), from ?? t[0]);
      return undefined;
    }
    if (isTo(t[k + 1])) {
      const to = t[k + 2];
      if (k + 2 >= end || !to || to.kind === 'punct') {
        doc.error(line, dslTexts().animate.missingTarget(from.value), t[k + 1]);
        return undefined;
      }
      found.push({ target: { from: from.value, to: to.value }, first: from, last: to });
      k += 3;
    } else {
      found.push({ target: from.value, first: from, last: from });
      k += 1;
    }
    if (k < end) {
      if (!isPunct(t[k], ',')) {
        doc.error(line, dslTexts().animate.separateIds(t[k]?.value ?? ''), t[k], undefined, [], [separates(t.slice(k - 1, end))]);
        return undefined;
      }
      k += 1;
      if (k >= end) {
        doc.error(line, dslTexts().animate.trailingComma, t[k - 1], undefined, [], [removes(line, t[k - 1] ?? from)]);
        return undefined;
      }
    }
  }
  return found;
}

/** `tok` is the first word that does not fit, or the last one when more are missing. */
const badLine = (doc: DocParser, line: SourceLine, message: string, tok = line.tokens[0], hint?: Hint): undefined => {
  doc.error(line, message, tok, undefined, [], [hint]);
};

function readSend(doc: DocParser, line: SourceLine, end: number, path: Path): JsonObject | undefined {
  const t = line.tokens;
  const packet = idOf(t[1]);
  const way = t.slice(2, end);
  const ids = way.filter((_, i) => i % 2 === 0);
  const isWay = way.length >= 3 && way.length % 2 === 1 && way.every((tok, i) => (i % 2 === 0 ? idOf(tok) !== undefined && !isTo(tok) : isTo(tok)));
  if (packet === undefined || !isWay) {
    const wrong = way.findIndex((tok, i) => (i % 2 === 0 ? idOf(tok) === undefined || isTo(tok) : !isTo(tok)));
    return badLine(doc, line, dslTexts().animate.badSend, packet === undefined ? t[0] : (way[wrong] ?? t[end - 1]));
  }
  doc.mark([...path, 'packet'], line, t[1]);
  doc.mark([...path, 'path'], line, t[2], t[end - 1]);
  ids.forEach((tok, i) => doc.mark([...path, 'path', i], line, tok));
  return { packet, path: ids.map(({ value }) => value) };
}

/** The only piece or connection of an action. */
function readOne(doc: DocParser, line: SourceLine, start: number, end: number, path: Path, message: string): JsonValue | undefined {
  const targets = readTargets(doc, line, start, end);
  if (!targets) return undefined;
  const [only, second] = targets;
  if (!only || second) return badLine(doc, line, message, second?.first ?? line.tokens[0]);
  doc.mark([...path, 'on'], line, only.first, only.last);
  return only.target;
}

/** `play latido on api`, `run aviso on api`: a name and the piece it is for. */
const readNamed =
  (key: 'motion' | 'effect', message: () => string) =>
  (doc: DocParser, line: SourceLine, end: number, path: Path): JsonObject | undefined => {
    const [, name, word] = line.tokens;
    const found = idOf(name);
    if (found === undefined || end < 4 || word?.kind !== 'word' || word.value !== ON_WORD) {
      const hint = found !== undefined && word && end === 3 && word.kind === 'word' && word.value !== ON_WORD ? addsBefore(word, ON_WORD, `${ON_WORD} `) : undefined;
      return badLine(doc, line, message(), found === undefined ? line.tokens[0] : (word ?? name), hint);
    }
    doc.mark([...path, key], line, name);
    const on = readOne(doc, line, 3, end, path, message());
    return on === undefined ? undefined : { [key]: found, on };
  };

function readSet(doc: DocParser, line: SourceLine, end: number, path: Path): JsonObject | undefined {
  const on = readOne(doc, line, 1, end, path, dslTexts().animate.badSet);
  return on === undefined ? undefined : { on, look: {} };
}

function readShow(doc: DocParser, line: SourceLine, end: number, path: Path): JsonObject | undefined {
  const targets = readTargets(doc, line, 1, end);
  if (!targets) return undefined;
  if (targets.length === 0) return badLine(doc, line, dslTexts().animate.badShow(line.tokens[0]?.value ?? ''));
  targets.forEach(({ first, last }, i) => doc.mark([...path, 'on', i], line, first, last));
  return { on: targets.map(({ target }) => target) };
}

const HEADS: Record<ActionKind, (doc: DocParser, line: SourceLine, end: number, path: Path) => JsonObject | undefined> = { send: readSend, play: readNamed('motion', () => dslTexts().animate.badPlay), set: readSet, show: readShow, hide: readShow, run: readNamed('effect', () => dslTexts().animate.badRun), ...DATA_HEADS };

/** `cpu: 80` in a `set`: the value of a meter of the box. */
const isMetric = (item: AttrItem): boolean => item.value?.t === 'scalar' && item.value.bare && isNumberText(item.value.text) && !isOption(item, ACTION_FIELDS.set);

function readMetrics(doc: DocParser, line: SourceLine, items: readonly AttrItem[], path: Path): JsonObject {
  const metrics: JsonObject = {};
  for (const item of items) {
    const { key = '', value, first, last } = item;
    if (value?.t !== 'scalar') continue;
    if (Object.hasOwn(metrics, key)) doc.error(line, dslTexts().data.repeatedName(key), first, undefined, [], [removes(line, first, last)]);
    else put(metrics, key, Number(value.text));
    doc.mark([...path, key], line, valueStart(item), last);
  }
  return metrics;
}

/** What the brackets of an action say with the names of the file, by its field; and the rest, which are its options. */
function readFree(doc: DocParser, line: SourceLine, kind: ActionKind, items: readonly AttrItem[], path: Path): { free: JsonObject; options: readonly AttrItem[] } {
  const key = freeKeyOf(kind);
  if (key !== undefined) {
    const named = items.filter((item) => !isOption(item, ACTION_FIELDS[kind]));
    const cells = cellsOf(doc, line, named, [...path, key]);
    return { free: Object.keys(cells).length > 0 ? { [key]: cells } : {}, options: items.filter((item) => !named.includes(item)) };
  }
  const metrics = kind === 'set' && doc.hasData ? items.filter(isMetric) : [];
  return metrics.length === 0 ? { free: {}, options: items } : { free: { metrics: readMetrics(doc, line, metrics, [...path, 'metrics']) }, options: items.filter((item) => !metrics.includes(item)) };
}

function readAction(doc: DocParser, line: SourceLine, path: Path): JsonObject | undefined {
  doc.consume(line);
  const [word] = line.tokens;
  const kinds: readonly ActionKind[] = doc.hasData ? (doc.hasFour ? ACTION_KINDS : ACTION_KINDS.filter((known) => known !== 'run')) : FORMAT_2_ACTIONS;
  const kind = word?.kind === 'word' && includes(kinds, word.value) ? word.value : undefined;
  if (kind === undefined) {
    const found = word?.value ?? '';
    const newer = !doc.hasFour && found === 'run' ? lookTexts().needsFormat(FORMAT_FOUR) : !doc.hasData && includes(ACTION_KINDS, found) ? lookTexts().needsFormat(FORMAT_DATA) : undefined;
    doc.error(line, newer ?? (doc.hasData ? dslTexts().data.onlyActions(kinds.join(', '), found, suggest(found, kinds)) : dslTexts().animate.onlyActions(found, suggest(found, kinds))), word);
    return undefined;
  }
  doc.mark(path, line);
  const before = doc.errors.length;
  const tail = doc.tail(line, 1, false);
  const head = HEADS[kind](doc, line, tail.end, path);
  if (!head) return undefined;
  const written: JsonObject = {};
  const { free, options: attrs } = readFree(doc, line, kind, tail.attrs, path);
  const table = actionFields(kind, doc.format);
  const unknown = (key: string): string => {
    if (!doc.hasFour && kind === 'set' && (key === 'blur' || key === 'glow')) return lookTexts().needsFormat(FORMAT_FOUR);
    return (kind === 'set' ? sceneTexts().notAnimated : sceneTexts().unknownKey)(key, suggest(key, Object.keys(table)));
  };
  applyKnown(doc, line, attrs, table, written, path, dslTexts().what.action(kind), unknown);
  if (!doc.hasFour && (kind === 'show' || kind === 'hide') && typeof written.with === 'string' && !SHOW_WITHS.some((known) => known === written.with)) {
    const item = tail.attrs.find(({ key }) => key === 'with');
    doc.error(line, lookTexts().needsFormat(FORMAT_FOUR), item?.first ?? word, undefined, [...path, 'with']);
  }
  const look: JsonObject = {};
  const options: JsonObject = {};
  for (const [key, value] of Object.entries(written)) {
    if (kind === 'set' && Object.hasOwn(SET_FIELDS, key)) {
      look[key] = value;
      doc.markAs([...path, 'look', key], [...path, key]);
    } else {
      options[fieldOf(kind, key)] = value;
      doc.markAs([...path, fieldOf(kind, key)], [...path, key]);
    }
  }
  if (kind === 'set' && Object.keys(look).length === 0 && free.metrics === undefined && doc.errors.length > before) return undefined;
  return { do: kind, ...head, ...(kind === 'set' ? { look } : {}), ...free, ...options };
}

/** The actions of these lines, which go in `path`. What is under one that is badly written is read too, only for its errors. */
export function readActions(doc: DocParser, lines: readonly SourceLine[], path: Path): JsonObject[] {
  const actions: JsonObject[] = [];
  const [first] = lines;
  if (first) doc.mark(path, first);
  for (const line of lines) {
    const at = [...path, actions.length];
    const action = readAction(doc, line, at);
    const then = readActions(doc, line.children, [...at, 'then']);
    if (action) actions.push({ ...action, ...(then.length > 0 ? { then } : {}) });
  }
  return actions;
}

/* ---------- writing ---------- */

const targetText = (target: ActionTarget): string => (typeof target === 'string' ? formatWord(target) : `${formatWord(target.from)} ${TO} ${formatWord(target.to)}`);

function headText(action: Action): string {
  if (isNewAction(action)) return dataHeadText(action);
  switch (action.do) {
    case 'send':
      return `${action.packet} ${action.path.map(formatWord).join(` ${TO} `)}`;
    case 'play':
      return `${action.motion} ${ON_WORD} ${targetText(action.on)}`;
    case 'set':
      return targetText(action.on);
    case 'run':
      return `${action.effect} ${ON_WORD} ${targetText(action.on)}`;
    default:
      return action.on.map(targetText).join(', ');
  }
}

/** The fields of an action that go between brackets, by the names of the text. */
function attrsOf(action: Action): Record<string, unknown> {
  const found: Record<string, unknown> = { ...action, ...(action.do === 'set' ? action.look : {}) };
  return Object.fromEntries(Object.keys(ACTION_FIELDS[action.do]).map((key) => [key, found[fieldOf(action.do, key)]]));
}

/** What an action says with the names of the file; one that is also an option goes between quotes. */
function namedItems(action: Action): string[] {
  if (action.do === 'set') return Object.entries(action.metrics ?? {}).map(([key, value]) => `${Object.hasOwn(ACTION_FIELDS.set, key) ? quote(key) : formatWord(key)}: ${value}`);
  return isNewAction(action) ? freeItems(action) : [];
}

const hasEmptyThen = ({ then }: Action): boolean => then !== undefined && (then.length === 0 || then.some(hasEmptyThen));

/** Whether lines can hold these actions: they are well written, none has an empty list under it and the format of the file has them. */
export const areWritableActions = (v: unknown, format: number): v is Action[] =>
  Array.isArray(v) && v.length > 0 && actionListProblems(v).length === 0 && !(v as Action[]).some(hasEmptyThen) && firstUse({ animate: { steps: [{ actions: v }] } }, Math.max(format, FORMAT_STYLES)) === undefined;

export function writeActions(out: Out, actions: readonly Action[], depth: number): void {
  for (const action of actions) {
    out.line(depth, action.do, headText(action), writeAttrs(attrsOf(action), ACTION_FIELDS[action.do], { first: namedItems(action) }));
    writeActions(out, action.then ?? [], depth + 1);
  }
}
