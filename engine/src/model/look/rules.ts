import { dslTexts } from '../../i18n/dsl.js';
import { lookTexts } from '../../i18n/look.js';
import { LOOK_NAME, isHexColor, isPaletteName } from '../../specs/color.js';
import type { StyleSelector } from '../../specs/look.js';
import { STYLE_LEVELS_MAX } from '../four/limits.js';
import { wrongChains } from './chains.js';
import { boxMotionProblem, isLookKey, isNewLookKey, isOwnMotion, isPackageRef, selectorKeys, takesLook, valueProblem } from './table.js';

/* The rules of the format, the colours and the styles of a file. Without Zod: the text is also read in pages that do not carry it. The schemas of specs/look.ts use these same rules. */

export const FORMAT_STYLES = 2;
/** The first format with data: datasets, bodies, scenarios and what draws them. */
export const FORMAT_DATA = 3;
/** The first format with values, templates, transitions, effects and packages. */
export const FORMAT_FOUR = 4;
/** The first format that dresses every piece of every type, the zones and the page. */
export const FORMAT_FIVE = 5;
/** The first format with parts and ports in the templates. */
export const FORMAT_SIX = 6;
/** The highest format this program reads. */
export const FORMAT_MAX = 6;
/** Most colours, most styles, most animations and most packets in a file. */
export const LOOK_LIMIT = 100;

/** `path` starts at the definition: it is empty when its name or its whole value is wrong. */
export interface LookProblem {
  path: (string | number)[];
  message: string;
}

export const problem = (path: LookProblem['path'], message: string | undefined): LookProblem[] => (message === undefined ? [] : [{ path, message }]);

export { isHexColor };
export const isLookName = (v: string): boolean => LOOK_NAME.test(v);
/** The selectors that came with `format 5`. */
export const isNewSelector = (v: string): v is 'zone' | 'page' => v === 'zone' || v === 'page';
export const isStyleSelector = (v: string): v is StyleSelector => v === 'node' || v === 'edge' || v === 'shape' || isNewSelector(v) || (v.startsWith('.') && isLookName(v.slice(1)));

/** The format that a style needs for its selector, or for one of its properties. */
export const styleFormat = (selector: string, key?: string): number | undefined => (isNewSelector(selector) || (key !== undefined && isNewLookKey(key)) ? FORMAT_FIVE : undefined);

export function formatProblem(format: unknown): string | undefined {
  if (typeof format !== 'number' || !Number.isSafeInteger(format) || format < FORMAT_STYLES) return lookTexts().formatNumber;
  return format > FORMAT_MAX ? lookTexts().formatTooNew(format, FORMAT_MAX) : undefined;
}

export function colorProblems(name: string, value: unknown): LookProblem[] {
  if (!isHexColor(value)) return problem([], dslTexts().spec.freeColor);
  if (isPaletteName(name)) return problem([], lookTexts().paletteName(name));
  return problem([], isLookName(name) ? undefined : lookTexts().badName(name));
}

/** What is wrong with a property of a style. The type of the diagram is not known here: `style edge` takes what a flow connection does. */
function propertyProblem(selector: StyleSelector, key: string, value: unknown): string | undefined {
  if (isLookKey(key) && !selectorKeys(selector, 'flow').includes(key)) return lookTexts().notForSelector(key, selector);
  const wrong = valueProblem(key, value);
  if (wrong === undefined && key === 'motion' && (selector === 'node' || selector === 'zone') && !isPackageRef(value)) return boxMotionProblem(value);
  if (wrong !== undefined || key !== 'fill') return wrong;
  if ((selector === 'node' || isNewSelector(selector)) && !takesLook('node', key, value)) return lookTexts().paint;
  return selector === 'shape' && !takesLook('shape', key, value) ? lookTexts().shapeFill : undefined;
}

const isValue = (v: unknown): boolean => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' || (Array.isArray(v) && v.every((item) => typeof item === 'number' || typeof item === 'string'));

export function styleProblems(selector: string, rule: Readonly<Record<string, unknown>>): LookProblem[] {
  const { order, ...look } = rule;
  const properties = Object.entries(look);
  const unread = [...problem(['order'], Number.isSafeInteger(order) ? undefined : lookTexts().order), ...properties.flatMap(([key, value]) => problem([key], isValue(value) ? undefined : lookTexts().value))];
  if (unread.length > 0) return unread;
  if (!isStyleSelector(selector)) return problem([], lookTexts().badSelector(selector));
  return properties.flatMap(([key, value]) => problem([key], propertyProblem(selector, key, value)));
}

/** The styles of the same list that a style is based on. */
function basesIn(styles: Readonly<Record<string, unknown>>, selector: string): string[] {
  const rule = styles[selector];
  const names = typeof rule === 'object' && rule !== null && 'class' in rule ? [rule.class].flat() : [];
  return names.flatMap((name) => (typeof name === 'string' && Object.hasOwn(styles, `.${name}`) ? [`.${name}`] : []));
}

export const chainProblem = (kind: 'cycle' | 'deep', names: readonly string[]): string =>
  kind === 'cycle' ? lookTexts().styleCycle(names.join(' -> ')) : lookTexts().styleTooDeep(names.join(' -> '), STYLE_LEVELS_MAX);

/** The problems of the styles of a list that are based on a cycle or on too many; the path starts at the selector. */
export const styleChainProblems = (styles: Readonly<Record<string, unknown>>): LookProblem[] =>
  [...wrongChains(Object.keys(styles), (selector) => basesIn(styles, selector), (selector) => selector, STYLE_LEVELS_MAX)].map(([selector, { kind, items }]) => ({ path: [selector, 'class'], message: chainProblem(kind, items) }));

/** What a connection cannot say together. Only for what is written on it: between it and a style, its own value wins (`resolveLook`). */
export function togetherProblems(element: Readonly<Record<string, unknown>>): LookProblem[] {
  return [
    ...problem(['carry'], element.carry !== undefined && element.motion === 'dot' ? lookTexts().carryWithDot : undefined),
    ...problem(['speed'], element.speed !== undefined && element.carry === undefined && isOwnMotion(element.motion) ? lookTexts().speedWithOwnMotion : undefined),
  ];
}

/** What follows the first word of each definition line of a text, by the format that they came with. */
const DEFINITION_SHAPES: Readonly<Record<string, RegExp>> = {
  color: /^[a-z][a-z\d-]*\s+"#[\da-f]{6}(?:[\da-f]{2})?"$/i,
  style: /^(?:node|edge|shape|\.[a-z][a-z\d-]*)(?:\s*\[.*)?$/i,
  motion: /^[a-z][a-z\d-]*\s+\d+(?:\.\d+)?m?s$/i,
  packet: /^[a-z][a-z\d-]*\s*["[]/i,
  icon: /^[a-z][a-z\d-]*\s+"\s*<svg/i,
  at: /^\d+(?:\.\d+)?%/,
};
const DATA_SHAPES: Readonly<Record<string, RegExp>> = {
  dataset: /^[^\s"]+\s+"/,
  body: /^[a-z][a-z\d-]*\s+(?:json|xml|yaml|csv|form|multipart|sql|graphql|text)\s*(?:\[[^\]]*\]\s*)?"/i,
  scenario: /^[a-z][a-z\d-]*\s+"/i,
  on: /^tap\s+\S/,
  trace: /^".*"\s*\[\s*limit/,
  heat: /^\S+\s*\[\s*(?:data|on|time|max)\s*:/,
};

const FOUR_SHAPES: Readonly<Record<string, RegExp>> = {
  value: /^[a-z][a-z\d-]*\s+"/i,
  template: /^[a-z][a-z\d-]*\s*\[/i,
  transition: /^[a-z][a-z\d-]*\s+\d+(?:\.\d+)?m?s$/i,
  effect: /^[a-z][a-z\d-]*\s+target$/i,
  package: /^[a-z][a-z\d-]*\/[a-z][a-z\d-]*\s+\d+(?:\s*\[.*)?$/i,
  palette: /^[a-z][a-z\d-]*\s+"#[0-9a-f]{3,8}"\s+"#[0-9a-f]{3,8}"$/i,
  run: /^[a-z][a-z\d-]*(?:\.[a-z][a-z\d-]*)?\s+on\s+\S+/i,
};

const FIVE_SHAPES: Readonly<Record<string, RegExp>> = { style: /^(?:zone|page)\s*\[/i };

/** The format that a line without it was meant for: it has the exact shape of a definition, but it is read as a box. */
export function meantFormat(word: string, rest: string): number | undefined {
  const isIn = (shapes: typeof DEFINITION_SHAPES): boolean => Object.hasOwn(shapes, word) && (shapes[word]?.test(rest.trim()) ?? false);
  if (isIn(DEFINITION_SHAPES)) return FORMAT_STYLES;
  if (isIn(DATA_SHAPES)) return FORMAT_DATA;
  if (isIn(FOUR_SHAPES)) return FORMAT_FOUR;
  return isIn(FIVE_SHAPES) ? FORMAT_FIVE : undefined;
}
