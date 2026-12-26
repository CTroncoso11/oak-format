import { formatDuration } from '../duration.js';
import { lookTexts } from '../../i18n/look.js';
import { sceneTexts } from '../../i18n/scene.js';
import { suggest } from '../../suggest.js';
import { iconTextProblem } from '../icons/own.js';
import { ACTION_KINDS, EASES, PACKET_SHAPES, SHOW_WITHS, isArrowMotion, type Ease } from '../kinds.js';
import {
  ACTIONS_MAX,
  ACTION_LEVELS_MAX,
  EASE_TIME_MAX,
  EASE_TIME_MIN,
  EASE_VALUE_MAX,
  EASE_VALUE_MIN,
  FRAMES_MAX,
  MOTION_MAX_MS,
  MOTION_MIN_MS,
  PACKET_SIZE_MAX,
  PACKET_SIZE_MIN,
  REPEAT_MAX,
  SCENE_MAX_MS,
  SEND_LEGS_MAX,
} from '../limits.js';
import { frameProblem, setProblem } from '../look/animated.js';
import { isLookName, problem, type LookProblem } from '../look/rules.js';
import { between, isBetween, paint, words } from '../look/table.js';

/* The rules of the animations, the packets, the own icons and the actions. Without Zod, as those of the look: the text, the schemas and the commands share them. */

type Fields = Readonly<Record<string, unknown>>;
type Check = (value: unknown) => string | undefined;

const isFields = (v: unknown): v is Fields => typeof v === 'object' && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
/** The name for a message: `String` fails with an object whose `toString` is a field of the file. */
const written = (v: unknown): string => (typeof v === 'string' ? v : '');

const whole = (key: string, min: number, max: number): Check => (v) => (Number.isInteger(v) && isBetween(min, max, v) ? undefined : sceneTexts().whole(key, min, max));
/** A time of an action: `word` is its name in the text of a diagram. */
const time = (word: string, key: string, min: number, max: number): Check => (v) => (Number.isInteger(v) && isBetween(min, max, v) ? undefined : sceneTexts().time(word, key, formatDuration(min), formatDuration(max)));
const over = (min: number, max: number): Check => time('over', 'overMs', min, max);
const motionTime: Check = (v) => (Number.isInteger(v) && isBetween(MOTION_MIN_MS, MOTION_MAX_MS, v) ? undefined : sceneTexts().motionTime(formatDuration(MOTION_MIN_MS), formatDuration(MOTION_MAX_MS)));
const text = (key: string): Check => (v) => (isText(v) ? undefined : sceneTexts().text(key));

/** The problems of an object whose fields are all known; `required` are the ones that it must have. */
function fieldProblems(found: Fields, checks: Readonly<Record<string, Check>>, required: readonly string[] = []): LookProblem[] {
  const missing = required.filter((key) => found[key] === undefined);
  return [
    ...missing.flatMap((key) => problem([key], checks[key]?.(undefined))),
    ...Object.entries(found).flatMap(([key, value]) =>
      value === undefined ? [] : problem([key], Object.hasOwn(checks, key) ? checks[key]?.(value) : sceneTexts().unknownKey(key, suggest(key, Object.keys(checks)))),
    ),
  ];
}

const within = (at: LookProblem['path'], problems: readonly LookProblem[]): LookProblem[] => problems.map(({ path, message }) => ({ path: [...at, ...path], message }));

export const isEase = (v: unknown): v is Ease =>
  EASES.some((name) => name === v) || (Array.isArray(v) && v.length === 4 && v.every((n, i) => (i % 2 === 0 ? isBetween(EASE_TIME_MIN, EASE_TIME_MAX, n) : isBetween(EASE_VALUE_MIN, EASE_VALUE_MAX, n))));
const easeProblem: Check = (v) => (isEase(v) ? undefined : sceneTexts().ease(EASES.join(', ')));

/* ---------- animations ---------- */

function frameProblems(frame: unknown, before: unknown): LookProblem[] {
  if (!isFields(frame)) return problem([], sceneTexts().notObject('frames'));
  const { at, ease, ...look } = frame;
  const last = isFields(before) ? before.at : undefined;
  const isPlace = isBetween(0, 100, at);
  return [
    ...problem(['at'], !isPlace ? sceneTexts().frameAt : typeof last === 'number' && Number(at) <= last ? sceneTexts().frameOrder : undefined),
    ...problem(['ease'], ease === undefined ? undefined : easeProblem(ease)),
    ...Object.entries(look).flatMap(([key, value]) => (value === undefined ? [] : problem([key], frameProblem(key, value)))),
  ];
}

export function motionProblems(name: string, value: unknown): LookProblem[] {
  if (isArrowMotion(name)) return problem([], sceneTexts().builtInMotion(name));
  if (!isLookName(name)) return problem([], lookTexts().badName(name));
  if (!isFields(value)) return problem([], sceneTexts().notObject('motion'));
  const { frames } = value;
  const isList = Array.isArray(frames) && frames.length > 0 && frames.length <= FRAMES_MAX;
  return [
    ...fieldProblems(value, { durationMs: motionTime, frames: () => (isList ? undefined : sceneTexts().frames(FRAMES_MAX)) }, ['durationMs', 'frames']),
    ...(isList ? frames.flatMap((frame, i) => within(['frames', i], frameProblems(frame, frames[i - 1]))) : []),
  ];
}

/* ---------- packets and own icons ---------- */

const PACKET: Readonly<Record<string, Check>> = {
  label: text('label'),
  icon: text('icon'),
  color: paint,
  size: between('size', PACKET_SIZE_MIN, PACKET_SIZE_MAX),
  textColor: paint,
  shape: words('shape', PACKET_SHAPES),
  trail: (v) => (typeof v === 'boolean' ? undefined : sceneTexts().yesNo('trail')),
};

export function packetProblems(name: string, value: unknown): LookProblem[] {
  if (!isLookName(name)) return problem([], lookTexts().badName(name));
  return isFields(value) ? fieldProblems(value, PACKET) : problem([], sceneTexts().notObject('packet'));
}

export const iconProblems = (name: string, svg: unknown): LookProblem[] => problem([], isLookName(name) ? iconTextProblem(svg) : lookTexts().badName(name));

/* ---------- actions ---------- */

const isEdge = (v: unknown): boolean => isFields(v) && isText(v.from) && isText(v.to) && Object.keys(v).length === 2;
const isTarget = (v: unknown): boolean => isText(v) || isEdge(v);
const onOne: Check = (v) => (isTarget(v) ? undefined : sceneTexts().target);
const onMany: Check = (v) => (Array.isArray(v) && v.length > 0 && v.every(isTarget) ? undefined : sceneTexts().targets);

/** Empty when its colours do not exist: that is said apart (`sceneIssues`) and does not stop the drawing. */
const LOOK: Check = (v) => (isFields(v) ? undefined : sceneTexts().look);
const COMMON: Readonly<Record<string, Check>> = {
  do: words('do', ACTION_KINDS),
  delayMs: time('delay', 'delayMs', 0, SCENE_MAX_MS),
  then: (v) => (Array.isArray(v) ? undefined : sceneTexts().actions),
};
/** `set`, `show` and `hide` can change at once. */
const CHANGE: Readonly<Record<string, Check>> = { ...COMMON, overMs: over(0, SCENE_MAX_MS), ease: easeProblem };
const SHOW: Readonly<Record<string, Check>> = { ...CHANGE, on: onMany, with: words('with', SHOW_WITHS) };

const ACTIONS: Readonly<Record<string, { checks: Readonly<Record<string, Check>>; required: readonly string[] }>> = {
  send: {
    checks: {
      ...COMMON,
      packet: (v) => (typeof v === 'string' && isLookName(v) ? undefined : lookTexts().badName(written(v))),
      path: (v) => (Array.isArray(v) && v.length >= 2 && v.length <= SEND_LEGS_MAX + 1 && v.every(isText) ? undefined : sceneTexts().path(SEND_LEGS_MAX + 1)),
      overMs: over(1, SCENE_MAX_MS),
      count: whole('count', 1, REPEAT_MAX),
      everyMs: time('every', 'everyMs', 1, SCENE_MAX_MS),
      ease: easeProblem,
    },
    required: ['packet', 'path'],
  },
  play: {
    checks: {
      ...COMMON,
      motion: (v) => (typeof v !== 'string' || !isLookName(v) ? lookTexts().badName(written(v)) : isArrowMotion(v) ? sceneTexts().builtInMotion(v) : undefined),
      on: onOne,
      overMs: over(MOTION_MIN_MS, MOTION_MAX_MS),
      times: whole('times', 1, REPEAT_MAX),
    },
    required: ['motion', 'on'],
  },
  set: { checks: { ...CHANGE, on: onOne, look: LOOK }, required: ['on', 'look'] },
  show: { checks: SHOW, required: ['on'] },
  hide: { checks: SHOW, required: ['on'] },
};

/** What is wrong with an action by itself, without what is under it. The names of what it uses may not exist. */
export function actionProblems(action: unknown): LookProblem[] {
  if (!isFields(action)) return problem([], sceneTexts().notObject('action'));
  const kind = typeof action.do === 'string' && Object.hasOwn(ACTIONS, action.do) ? ACTIONS[action.do] : undefined;
  if (kind === undefined) return problem(['do'], words('do', ACTION_KINDS)(action.do));
  const look = action.do === 'set' && isFields(action.look) ? action.look : {};
  return [...fieldProblems(action, kind.checks, kind.required), ...Object.entries(look).flatMap(([key, value]) => (value === undefined ? [] : problem(['look', key], setProblem(key, value))))];
}

/** The fields of a step. */
export const STEP_KEYS: readonly string[] = ['ids', 'edges', 'label', 'holdMs', 'actions'];

export const stepKeyProblems = (step: Fields): LookProblem[] => Object.keys(step).flatMap((key) => (STEP_KEYS.includes(key) ? [] : problem([key], sceneTexts().unknownKey(key, suggest(key, STEP_KEYS)))));

/** What is wrong with a list of actions and with everything under them; the paths start at the list. */
export function actionListProblems(actions: unknown, level = 1): LookProblem[] {
  if (!Array.isArray(actions)) return problem([], sceneTexts().actions);
  if (level > ACTION_LEVELS_MAX) return problem([], sceneTexts().tooDeep(ACTION_LEVELS_MAX));
  return actions.flatMap((action, i) => within([i], [...actionProblems(action), ...(isFields(action) && Array.isArray(action.then) ? within(['then'], actionListProblems(action.then, level + 1)) : [])]));
}

/** The place of each action of a list and of those under them, in the order of the file. */
const placesIn = (actions: unknown): LookProblem['path'][] =>
  Array.isArray(actions) ? actions.flatMap((action, i) => [[i], ...(isFields(action) ? placesIn(action.then).map((under) => [i, 'then', ...under]) : [])]) : [];

export const countActions = (actions: unknown): number => placesIn(actions).length;

/** The limit is for the whole diagram: the problem goes on the action that passes it. */
export function stepsProblems(steps: readonly { actions?: unknown }[]): LookProblem[] {
  const over = steps.flatMap(({ actions }, i) => placesIn(actions).map((place) => [i, 'actions', ...place]))[ACTIONS_MAX];
  return over === undefined ? [] : problem(over, sceneTexts().tooManyActions(ACTIONS_MAX));
}
