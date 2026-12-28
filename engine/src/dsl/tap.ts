import { dslTexts } from '../i18n/dsl.js';
import { sceneTexts } from '../i18n/scene.js';
import { tapProblems } from '../model/data/scenario-rules.js';
import { TAP_HINTS } from '../model/data/types.js';
import type { Tap } from '../model/scene/data.js';
import { areWritableActions, readActions, writeActions } from './actions.js';
import { suggest, writeAttrs, type Out, type Path } from './context.js';
import { report } from './definition.js';
import type { DocParser } from './document.js';
import { idOf } from './families/shared.js';
import { addsBefore, usesInstead, type Hint } from './hints.js';
import { formatWord, type SourceLine, type Token } from './lexer.js';
import { isObject, list, type FieldTable, type JsonObject } from './values.js';

/**
 * What happens when a person touches a piece:
 *   on tap api [hint: ring]
 *     send pedido api -> base
 */
export const ON_WORD = 'on';
const TAP_WORD = 'tap';
const TAP: FieldTable = { hint: { enum: TAP_HINTS } };

/** `on api` lacks its word, and in `on tpa api` it is badly written. */
function tapHint(tap: Token, piece: Token | undefined): Hint | undefined {
  if (tap.kind !== 'word' || tap.value === TAP_WORD) return undefined;
  if (piece === undefined || piece.kind === 'punct') return addsBefore(tap, TAP_WORD, `${TAP_WORD} `);
  return suggest(tap.value, [TAP_WORD]) === '' ? undefined : usesInstead(tap, TAP_WORD);
}

export function readTap(doc: DocParser, line: SourceLine): void {
  const [word, tap, piece] = line.tokens;
  const on = idOf(piece);
  const tail = doc.tail(line, 1, false);
  const isRight = tap?.kind === 'word' && tap.value === TAP_WORD && on !== undefined && tail.end === 3;
  const taps = isRight ? list(doc.data, 'taps') : [];
  const path: Path = ['taps', taps.length];
  if (!isRight) {
    doc.error(line, dslTexts().data.badTap, tail.end > 3 ? line.tokens[3] : (tap ?? word), undefined, [], [tap ? tapHint(tap, piece) : undefined]);
    readActions(doc, line.children, [...path, 'actions']);
    return;
  }
  doc.mark(path, line);
  doc.mark([...path, 'on'], line, piece);
  const fields: JsonObject = { on };
  doc.applyAttrs(line, tail.attrs, TAP, fields, path, dslTexts().data.tap);
  const before = doc.errors.length;
  const actions = readActions(doc, line.children, [...path, 'actions']);
  if (taps.some((other) => isObject(other) && other.on === on)) doc.error(line, sceneTexts().data.repeatedTap(on), piece, undefined, [...path, 'on']);
  const made: JsonObject = { ...fields, actions };
  taps.push(made);
  if (doc.errors.length === before) report(doc, line, path, tapProblems(made));
}

export const areWritableTaps = (v: unknown, format: number): v is Tap[] => Array.isArray(v) && v.length > 0 && v.every((tap) => tapProblems(tap).length === 0 && areWritableActions((tap as Tap).actions, format));

export function writeTap(out: Out, { on, hint, actions }: Tap): void {
  out.line(0, ON_WORD, TAP_WORD, formatWord(on), writeAttrs({ hint }, TAP));
  writeActions(out, actions, 1);
}
