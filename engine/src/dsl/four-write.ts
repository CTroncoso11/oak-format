import { effectProblems, templateProblems } from '../model/four/rules.js';
import { isParts } from '../model/four/parts.js';
import { EFFECT_TARGET, type EffectDefinition, type Template } from '../model/four/types.js';
import { FORMAT_FOUR } from '../model/look/rules.js';
import { areWritableActions, writeActions } from './actions.js';
import { writeAttrs, type Out } from './context.js';
import { TEMPLATE_FIELDS } from './four.js';
import { quote } from './lexer.js';
import { writeParts } from './parts.js';
import { isObject, type FieldKind } from './values.js';

const isText = (v: unknown): v is string => typeof v === 'string';
const isNumber = (v: unknown): v is number => Number.isFinite(v);
const isJson = (v: unknown): boolean => v === null || isText(v) || typeof v === 'boolean' || isNumber(v) || (Array.isArray(v) ? v : isObject(v) ? Object.values(v) : [undefined]).every(isJson);

/** Whether a field between brackets gives back this same value. */
function fits(v: unknown, kind: FieldKind | undefined): boolean {
  if (typeof kind === 'object') return isText(v) || (kind.num === true && isNumber(v));
  switch (kind) {
    case 'str':
      return isText(v);
    case 'num':
      return isNumber(v);
    case 'bool':
      return typeof v === 'boolean';
    case 'strs':
      return Array.isArray(v) && v.every(isText);
    case 'idOrIds':
      return isText(v) || (Array.isArray(v) && v.every(isText));
    case 'any':
      return isJson(v);
    default:
      return false;
  }
}

/** Whether one line can hold a template: each of its fields has a name and a kind in the text. */
export const isWritableTemplate = (name: string, value: unknown): boolean =>
  isObject(value) && templateProblems(name, value).length === 0 && Object.entries(value).every(([key, item]) => item === undefined || (key === 'parts' && isObject(item) && Object.keys(item).length > 0) || (Object.hasOwn(TEMPLATE_FIELDS, key) && fits(item, TEMPLATE_FIELDS[key])));

export const isWritableEffect = (name: string, value: unknown): boolean =>
  isObject(value) && effectProblems(name, value).length === 0 && ((Array.isArray(value.actions) && value.actions.length === 0) || areWritableActions(value.actions, FORMAT_FOUR));

export const writeValue = (out: Out, name: string, value: string, depth: number): void => out.line(depth, 'value', name, quote(value));

export const writeTemplate = (out: Out, name: string, { parts, ...fields }: Template, depth: number): void => {
  out.line(depth, 'template', name, writeAttrs(fields, TEMPLATE_FIELDS) || (parts === undefined ? '[]' : ''));
  if (isParts(parts)) writeParts(out, parts, depth + 1);
};

export function writeEffect(out: Out, name: string, { actions }: EffectDefinition, depth: number): void {
  out.line(depth, 'effect', name, EFFECT_TARGET);
  writeActions(out, actions, depth + 1);
}
