import { lookTexts } from '../../i18n/look.js';
import { sceneTexts } from '../../i18n/scene.js';
import { SOLID_HEX, isDark, isPaletteName, luminance } from '../../specs/color.js';
import { suggest } from '../../suggest.js';
import { formatDuration } from '../duration.js';
import { ACTIONS_MAX, ACTION_LEVELS_MAX, FRAMES_MAX, MOTION_MAX_MS, MOTION_MIN_MS } from '../limits.js';
import { colorProblems, isLookName, problem, styleChainProblems, styleProblems, type LookProblem } from '../look/rules.js';
import { isBetween } from '../look/table.js';
import { isObject, type JsonObject } from '../model.js';
import { fieldProblems, isFields, within, type Check, type Checks, type Fields } from '../scene/checks.js';
import { actionProblems, countActions, frameProblems, iconProblems, motionProblems, packetProblems } from '../scene/rules.js';
import { partsProblems } from './parts.js';
import { PACKAGE_LICENSES, PACKAGE_NAME, PACKAGE_VERSION_MAX } from './limits.js';
import { EFFECT_TARGET, PACKAGE_CONTENT_KEYS, type PackageContent, type PackagePalette } from './types.js';

/* The rules of format 4, without Zod: the text, the schemas and the panel share them. */

type Problems = (name: string, value: unknown) => LookProblem[];

/** The name goes first: with a bad one nothing else is said. */
const named =
  (problemsOf: (value: unknown) => LookProblem[]): Problems =>
  (name, value) =>
    isLookName(name) ? problemsOf(value) : problem([], lookTexts().badName(name));

export const valueProblems: Problems = named((value) => {
  if (typeof value !== 'string') return problem([], lookTexts().valueText);
  const inner = [...value.matchAll(/\{\{([^{}]*)\}\}/g)].map(([, name = '']) => name).find(isLookName);
  return problem([], inner === undefined ? undefined : lookTexts().valuePlaceholder(inner));
});

const TEMPLATE_BANNED = ['id', 'x', 'y', 'locked'] as const;

export const templateProblems: Problems = named((value) =>
  isObject(value)
    ? [...TEMPLATE_BANNED.flatMap((key) => (value[key] === undefined ? [] : problem([key], lookTexts().templateKey(key)))), ...(value.parts === undefined ? [] : within(['parts'], partsProblems(value.parts)))]
    : problem([], lookTexts().templateObject),
);

/* ---------- transitions ---------- */

const isPoints = (v: unknown): v is unknown[] => Array.isArray(v) && v.length > 0 && v.length <= FRAMES_MAX;
const TRANSITION: Checks = {
  durationMs: (v) => (Number.isInteger(v) && isBetween(MOTION_MIN_MS, MOTION_MAX_MS, v) ? undefined : lookTexts().transitionTime(formatDuration(MOTION_MIN_MS), formatDuration(MOTION_MAX_MS))),
  frames: (v) => (isPoints(v) ? undefined : lookTexts().transitionFrames(FRAMES_MAX)),
};

export const transitionProblems: Problems = named((value) => {
  if (!isFields(value)) return problem([], lookTexts().transitionObject);
  const { frames } = value;
  return [...fieldProblems(value, TRANSITION, ['durationMs', 'frames']), ...(isPoints(frames) ? frames.flatMap((point, i) => within(['frames', i], frameProblems(point, frames[i - 1], { place: lookTexts().transitionAt, order: lookTexts().transitionOrder }))) : [])];
});

/* ---------- effects ---------- */

const isTargetLine = (v: unknown): boolean => isFields(v) && v.from === EFFECT_TARGET && v.to === EFFECT_TARGET;
const isTarget = (v: unknown): boolean => v === EFFECT_TARGET || isTargetLine(v);
/** `to` is a piece only in `camera`: `count` goes to a number. */
const targetKeys = (action: Fields): readonly string[] => (action.do === 'camera' ? ['to'] : ['on', 'path']);

function targetProblems(action: Fields): LookProblem[] {
  return targetKeys(action).flatMap((key) => {
    const value = action[key];
    if (Array.isArray(value)) return value.flatMap((item, i) => problem([key, i], isTarget(item) ? undefined : lookTexts().effectTarget));
    return problem([key], value === undefined || isTarget(value) ? undefined : lookTexts().effectTarget);
  });
}

function effectActionProblems(action: unknown, level: number): LookProblem[] {
  if (level > ACTION_LEVELS_MAX) return problem([], sceneTexts().tooDeep(ACTION_LEVELS_MAX));
  if (!isFields(action)) return problem([], sceneTexts().notObject('action'));
  const { then, ...alone } = action;
  return [
    ...(action.do === 'run' ? problem(['do'], lookTexts().effectNoRun) : [...actionProblems(alone), ...targetProblems(action)]),
    ...(Array.isArray(then) ? then.flatMap((next, i) => within(['then', i], effectActionProblems(next, level + 1))) : problem(['then'], then === undefined ? undefined : sceneTexts().actions)),
  ];
}

const EFFECT: Checks = { actions: (v) => (Array.isArray(v) ? undefined : lookTexts().effectActions) };

export const effectProblems: Problems = named((value) => {
  if (!isFields(value)) return problem([], lookTexts().effectObject);
  const { actions } = value;
  const wrong = [...fieldProblems(value, EFFECT, ['actions']), ...(Array.isArray(actions) ? actions.flatMap((action, i) => within(['actions', i], effectActionProblems(action, 1))) : [])];
  return wrong.length > 0 || countActions(actions) <= ACTIONS_MAX ? wrong : problem(['actions'], sceneTexts().tooManyActions(ACTIONS_MAX));
});

/* ---------- packages ---------- */

/** The two colours of a name of the palette. */
export const isPalettePair = (pair: unknown): pair is PackagePalette[string] => Array.isArray(pair) && pair.length === 2 && pair.every((color) => typeof color === 'string' && SOLID_HEX.test(color));

const paletteProblems: Problems = (name, pair) => {
  if (!isPaletteName(name)) return problem([], lookTexts().packagePaletteName(name));
  return problem([], isPalettePair(pair) ? undefined : lookTexts().packagePaletteValue(name));
};

const CONTENT: Record<keyof PackageContent, Problems> = {
  palette: paletteProblems,
  colors: colorProblems,
  styles: (selector, rule) => (isObject(rule) ? styleProblems(selector, rule) : problem([], sceneTexts().notObject('style'))),
  motions: motionProblems,
  packets: packetProblems,
  icons: iconProblems,
  values: valueProblems,
  templates: templateProblems,
  transitions: transitionProblems,
  effects: effectProblems,
};

function contentProblems(copy: JsonObject): LookProblem[] {
  return PACKAGE_CONTENT_KEYS.flatMap((key) => {
    const list = copy[key];
    if (list === undefined) return [];
    if (!isObject(list)) return problem([key], key === 'palette' ? lookTexts().packagePaletteColor : sceneTexts().notObject(key));
    return within([key], [...Object.entries(list).flatMap(([name, value]) => within([name], CONTENT[key](name, value))), ...(key === 'styles' ? styleChainProblems(list) : [])]);
  });
}

const metaText =
  (key: string): Check =>
  (v) =>
    typeof v === 'string' ? undefined : lookTexts().packageText(key);
const isWholeFrom1 = (v: unknown, max = Number.MAX_SAFE_INTEGER): boolean => Number.isInteger(v) && isBetween(1, max, v);
const META: Checks = {
  version: (v) => (isWholeFrom1(v, PACKAGE_VERSION_MAX) ? undefined : lookTexts().packageVersion(PACKAGE_VERSION_MAX)),
  order: (v) => (isWholeFrom1(v) ? undefined : lookTexts().packageOrder),
  title: metaText('title'),
  author: metaText('author'),
  hash: metaText('hash'),
  license: (v) => (PACKAGE_LICENSES.some((known) => known === v) ? undefined : lookTexts().packageLicense(PACKAGE_LICENSES.join(', '))),
};

export function packageProblems(name: string, value: unknown): LookProblem[] {
  if (!PACKAGE_NAME.test(name)) return problem([], lookTexts().packageName(name));
  if (!isObject(value)) return problem([], lookTexts().packageObject);
  const isKnown = (key: string): boolean => Object.hasOwn(META, key) || PACKAGE_CONTENT_KEYS.some((known) => known === key);
  const meta = Object.fromEntries(Object.entries(value).filter(([key]) => Object.hasOwn(META, key)));
  return [
    ...Object.keys(value).flatMap((key) => problem([key], isKnown(key) ? undefined : lookTexts().packageUnknownKey(key))),
    ...fieldProblems(meta, META, ['version', 'order']),
    ...contentProblems(value),
  ];
}

export function contrastRatio(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const CONTRAST_MIN = 4.5;
/** The contrast of the text that the drawing puts over a colour, when it is too little to read. */
export function lowContrast(background: string): number | undefined {
  const ratio = contrastRatio(background, isDark(background) ? '#ffffff' : '#1e1a16');
  return ratio < CONTRAST_MIN ? ratio : undefined;
}

export const jsonBytes = (value: unknown): number => new TextEncoder().encode(JSON.stringify(value) ?? '').length;
