import { dslTexts } from '../i18n/dsl.js';
import { sceneTexts } from '../i18n/scene.js';
import { ACTION_KINDS, SHOW_WITHS, type ActionKind } from '../model/kinds.js';
import type { Action, ActionTarget } from '../model/scene/data.js';
import { actionListProblems } from '../model/scene/rules.js';
import { isPunct, suggest, writeAttrs, type Out, type Path } from './context.js';
import { applyKnown } from './definition.js';
import type { DocParser } from './document.js';
import { idOf } from './families/shared.js';
import { formatWord, type SourceLine, type Token } from './lexer.js';
import { EASE_FIELD, SET_FIELDS } from './moves.js';
import type { FieldTable, JsonObject, JsonValue } from './values.js';
import { includes } from './vocab.js';

/**
 * What happens in a step. A line starts when the one it is indented under ends:
 *   send pedido app -> api -> db [over: 1s, count: 3]
 *     play latido on api [times: 2]
 *     set api -> db [color: red, over: 300ms]
 *     show aviso, api -> aviso [with: fade]
 */
const ON_WORD = 'on';
const TO = '->';

const TIMED: FieldTable = { over: 'ms', delay: 'ms' };
const SHOW: FieldTable = { ...TIMED, with: { enum: SHOW_WITHS }, ...EASE_FIELD };
/** What goes between the brackets of each action. */
export const ACTION_FIELDS: Record<ActionKind, FieldTable> = {
  send: { ...TIMED, count: 'num', every: 'ms', ...EASE_FIELD },
  play: { ...TIMED, times: 'num' },
  set: { ...SET_FIELDS, ...TIMED, ...EASE_FIELD },
  show: SHOW,
  hide: SHOW,
};
/** The attributes whose field has another name in the data. */
const FIELDS = { over: 'overMs', delay: 'delayMs', every: 'everyMs' } as const;
const fieldOf = (key: string): string => Object.entries(FIELDS).find(([written]) => written === key)?.[1] ?? key;

/* ---------- reading ---------- */

const isTo = (tok: Token | undefined): boolean => tok?.kind === 'word' && tok.value === TO;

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
        doc.error(line, dslTexts().animate.missingTarget(from.value), from, t[k + 1]);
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
        doc.error(line, dslTexts().animate.separateIds(t[k]?.value ?? ''), t[k], t[end - 1]);
        return undefined;
      }
      k += 1;
      if (k >= end) {
        doc.error(line, dslTexts().animate.trailingComma, t[k - 1]);
        return undefined;
      }
    }
  }
  return found;
}

const badLine = (doc: DocParser, line: SourceLine, message: string): undefined => {
  doc.error(line, message, line.tokens[0], line.tokens.at(-1));
};

function readSend(doc: DocParser, line: SourceLine, end: number, path: Path): JsonObject | undefined {
  const t = line.tokens;
  const packet = idOf(t[1]);
  const way = t.slice(2, end);
  const ids = way.filter((_, i) => i % 2 === 0);
  const isWay = way.length >= 3 && way.length % 2 === 1 && way.every((tok, i) => (i % 2 === 0 ? idOf(tok) !== undefined && !isTo(tok) : isTo(tok)));
  if (packet === undefined || !isWay) return badLine(doc, line, dslTexts().animate.badSend);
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
  if (!only || second) return badLine(doc, line, message);
  doc.mark([...path, 'on'], line, only.first, only.last);
  return only.target;
}

function readPlay(doc: DocParser, line: SourceLine, end: number, path: Path): JsonObject | undefined {
  const [, name, word] = line.tokens;
  const motion = idOf(name);
  if (motion === undefined || end < 4 || word?.kind !== 'word' || word.value !== ON_WORD) return badLine(doc, line, dslTexts().animate.badPlay);
  doc.mark([...path, 'motion'], line, name);
  const on = readOne(doc, line, 3, end, path, dslTexts().animate.badPlay);
  return on === undefined ? undefined : { motion, on };
}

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

const HEADS: Record<ActionKind, (doc: DocParser, line: SourceLine, end: number, path: Path) => JsonObject | undefined> = { send: readSend, play: readPlay, set: readSet, show: readShow, hide: readShow };

function readAction(doc: DocParser, line: SourceLine, path: Path): JsonObject | undefined {
  doc.consume(line);
  const [word] = line.tokens;
  const kind = word?.kind === 'word' && includes(ACTION_KINDS, word.value) ? word.value : undefined;
  if (kind === undefined) {
    doc.error(line, dslTexts().animate.onlyActions(word?.value ?? '', suggest(word?.value ?? '', ACTION_KINDS)), word);
    return undefined;
  }
  doc.mark(path, line);
  const before = doc.errors.length;
  const tail = doc.tail(line, 1, false);
  const head = HEADS[kind](doc, line, tail.end, path);
  if (!head) return undefined;
  const written: JsonObject = {};
  const unknown = (key: string): string => (kind === 'set' ? sceneTexts().notAnimated : sceneTexts().unknownKey)(key, suggest(key, Object.keys(ACTION_FIELDS[kind])));
  applyKnown(doc, line, tail.attrs, ACTION_FIELDS[kind], written, path, dslTexts().what.action(kind), unknown);
  const look: JsonObject = {};
  const options: JsonObject = {};
  for (const [key, value] of Object.entries(written)) {
    if (kind === 'set' && Object.hasOwn(SET_FIELDS, key)) {
      look[key] = value;
      doc.markAs([...path, 'look', key], [...path, key]);
    } else {
      options[fieldOf(key)] = value;
      doc.markAs([...path, fieldOf(key)], [...path, key]);
    }
  }
  if (kind === 'set' && Object.keys(look).length === 0 && doc.errors.length > before) return undefined;
  return { do: kind, ...head, ...(kind === 'set' ? { look } : {}), ...options };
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
  switch (action.do) {
    case 'send':
      return `${action.packet} ${action.path.map(formatWord).join(` ${TO} `)}`;
    case 'play':
      return `${action.motion} ${ON_WORD} ${targetText(action.on)}`;
    case 'set':
      return targetText(action.on);
    default:
      return action.on.map(targetText).join(', ');
  }
}

/** The fields of an action that go between brackets, by the names of the text. */
function attrsOf(action: Action): Record<string, unknown> {
  const found: Record<string, unknown> = { ...action, ...(action.do === 'set' ? action.look : {}) };
  return Object.fromEntries(Object.keys(ACTION_FIELDS[action.do]).map((key) => [key, found[fieldOf(key)]]));
}

const hasEmptyThen = ({ then }: Action): boolean => then !== undefined && (then.length === 0 || then.some(hasEmptyThen));

/** Whether lines can hold these actions: they are well written and none has an empty list under it. */
export const areWritableActions = (v: unknown): v is Action[] => Array.isArray(v) && v.length > 0 && actionListProblems(v).length === 0 && !(v as Action[]).some(hasEmptyThen);

export function writeActions(out: Out, actions: readonly Action[], depth: number): void {
  for (const action of actions) {
    out.line(depth, action.do, headText(action), writeAttrs(attrsOf(action), ACTION_FIELDS[action.do]));
    writeActions(out, action.then ?? [], depth + 1);
  }
}
