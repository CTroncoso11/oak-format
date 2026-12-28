import { formatDuration } from '../duration.js';
import { lookTexts } from '../../i18n/look.js';
import { sceneTexts } from '../../i18n/scene.js';
import { suggest } from '../../suggest.js';
import { isCell, isCells } from '../data/cells.js';
import { PACKET_DATA, packetFieldProblems } from '../data/packet-rules.js';
import { COUNT_WITHS, WRITE_PARTS, WRITE_WITHS } from '../data/types.js';
import { BURST_FIGURES, RIPPLE_MAX, RIPPLE_MIN } from '../four/limits.js';
import { iconTextProblem } from '../icons/own.js';
import { ACTION_KINDS, EASES, PACKET_SHAPES, PAGE_TRANSITIONS, SHOW_WITHS, isArrowMotion, type Ease } from '../kinds.js';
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
import { between, isBetween, isNameRef, paint, solidPaint, words } from '../look/table.js';
import { amount, anyText, fieldProblems, isFields, isText, text, time, whole, within, yesNo, type Check, type Checks, type Fields } from './checks.js';

/* The rules of the animations, the packets, the own icons and the actions. Without Zod, as those of the look: the text, the schemas and the commands share them. */

/** The name for a message: `String` fails with an object whose `toString` is a field of the file. */
const written = (v: unknown): string => (typeof v === 'string' ? v : '');
const nameRef: Check = (v) => (isNameRef(v) ? undefined : lookTexts().badName(written(v)));

const over = (min: number, max: number): Check => time('over', 'overMs', min, max);
const motionTime: Check = (v) => (Number.isInteger(v) && isBetween(MOTION_MIN_MS, MOTION_MAX_MS, v) ? undefined : sceneTexts().motionTime(formatDuration(MOTION_MIN_MS), formatDuration(MOTION_MAX_MS)));

export const isEase = (v: unknown): v is Ease =>
  EASES.some((name) => name === v) || (Array.isArray(v) && v.length === 4 && v.every((n, i) => (i % 2 === 0 ? isBetween(EASE_TIME_MIN, EASE_TIME_MAX, n) : isBetween(EASE_VALUE_MIN, EASE_VALUE_MAX, n))));
const easeProblem: Check = (v) => (isEase(v) ? undefined : sceneTexts().ease(EASES.join(', ')));

/* ---------- animations ---------- */

/** What is wrong with a point of an animation or of a transition, after the one before it. `texts`: what each of them says of its place. */
export function frameProblems(frame: unknown, before: unknown, texts: { place: string; order: string }): LookProblem[] {
  if (!isFields(frame)) return problem([], sceneTexts().notObject('frames'));
  const { at, ease, ...look } = frame;
  const last = isFields(before) ? before.at : undefined;
  const isPlace = isBetween(0, 100, at);
  return [
    ...problem(['at'], !isPlace ? texts.place : typeof last === 'number' && Number(at) <= last ? texts.order : undefined),
    ...problem(['ease'], ease === undefined ? undefined : easeProblem(ease)),
    ...Object.entries(look).flatMap(([key, value]) => (value === undefined ? [] : problem([key], frameProblem(key, value)))),
  ];
}

/** Fewest and most sparks of an animation. */
export const BURST_MIN = 4;
export const BURST_MAX = 40;
const burstCheck: Check = (v) => (Number.isInteger(v) && isBetween(BURST_MIN, BURST_MAX, v) ? undefined : sceneTexts().data.burst(BURST_MIN, BURST_MAX));

const rippleCheck: Check = (v) => (Number.isInteger(v) && isBetween(RIPPLE_MIN, RIPPLE_MAX, v) ? undefined : sceneTexts().whole('ripple', RIPPLE_MIN, RIPPLE_MAX));

export function motionProblems(name: string, value: unknown): LookProblem[] {
  if (isArrowMotion(name)) return problem([], sceneTexts().builtInMotion(name));
  if (!isLookName(name)) return problem([], lookTexts().badName(name));
  if (!isFields(value)) return problem([], sceneTexts().notObject('motion'));
  const { frames, burst, ripple, shine } = value;
  const isList = Array.isArray(frames) && (frames.length > 0 || burst !== undefined || ripple !== undefined || (shine !== undefined && shine !== false)) && frames.length <= FRAMES_MAX;
  return [
    ...fieldProblems(
      value,
      {
        durationMs: motionTime,
        frames: () => (isList ? undefined : sceneTexts().frames(FRAMES_MAX)),
        burst: burstCheck,
        burstColor: paint,
        burstFigure: words('burstFigure', BURST_FIGURES),
        ripple: rippleCheck,
        shine: yesNo('shine'),
      },
      ['durationMs', 'frames'],
    ),
    ...(isList ? frames.flatMap((frame, i) => within(['frames', i], frameProblems(frame, frames[i - 1], { place: sceneTexts().frameAt, order: sceneTexts().frameOrder }))) : []),
  ];
}

/* ---------- packets and own icons ---------- */

const PACKET: Checks = {
  label: text('label'),
  icon: text('icon'),
  color: solidPaint,
  size: between('size', PACKET_SIZE_MIN, PACKET_SIZE_MAX),
  textColor: solidPaint,
  shape: words('shape', PACKET_SHAPES),
  trail: yesNo('trail'),
  ...PACKET_DATA,
};

export function packetProblems(name: string, value: unknown): LookProblem[] {
  if (!isLookName(name)) return problem([], lookTexts().badName(name));
  return isFields(value) ? [...fieldProblems(value, PACKET), ...packetFieldProblems(value.fields)] : problem([], sceneTexts().notObject('packet'));
}

export const iconProblems = (name: string, svg: unknown): LookProblem[] => problem([], isLookName(name) ? iconTextProblem(svg) : lookTexts().badName(name));

/* ---------- actions ---------- */

const isEdge = (v: unknown): boolean => isFields(v) && isText(v.from) && isText(v.to) && Object.keys(v).length === 2;
const isTarget = (v: unknown): boolean => isText(v) || isEdge(v);
const onOne: Check = (v) => (isTarget(v) ? undefined : sceneTexts().target);
const onMany: Check = (v) => (Array.isArray(v) && v.length > 0 && v.every(isTarget) ? undefined : sceneTexts().targets);
/** A built-in transition or the name of one written in the file. */
const showWith: Check = (v) => (SHOW_WITHS.some((name) => name === v) || isNameRef(v) ? undefined : words('with', SHOW_WITHS)(v));

/** Empty when its colours do not exist: that is said apart (`sceneIssues`) and does not stop the drawing. */
const LOOK: Check = (v) => (isFields(v) ? undefined : sceneTexts().look);
const COMMON: Checks = {
  do: words('do', ACTION_KINDS),
  delayMs: time('delay', 'delayMs', 0, SCENE_MAX_MS),
  then: (v) => (Array.isArray(v) ? undefined : sceneTexts().actions),
};
/** `set`, `show` and `hide` can change at once. */
const CHANGE: Checks = { ...COMMON, overMs: over(0, SCENE_MAX_MS), ease: easeProblem };
/** They change at their own pace: without `ease`. */
const TIMED: Checks = { ...COMMON, overMs: over(0, SCENE_MAX_MS) };
const SHOW: Checks = { ...CHANGE, on: onMany, with: showWith };

export const CAMERA_ZOOM_MIN = 1;
export const CAMERA_ZOOM_MAX = 4;

const isMetrics = (v: unknown): boolean => isFields(v) && Object.keys(v).length > 0 && Object.values(v).every((value) => typeof value === 'number' && Number.isFinite(value));
const cells = (key: string): Check => (v) => (isCells(v) && Object.keys(v).length > 0 ? undefined : sceneTexts().data.values(key));
const rowKey: Check = (v) => (isCell(v) && v !== null ? undefined : sceneTexts().data.values('key'));

const ACTIONS: Readonly<Record<string, { checks: Checks; required: readonly string[] }>> = {
  send: {
    checks: {
      ...COMMON,
      packet: nameRef,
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
      motion: (v) => (isArrowMotion(v) ? sceneTexts().builtInMotion(v) : nameRef(v)),
      on: onOne,
      overMs: over(MOTION_MIN_MS, MOTION_MAX_MS),
      times: whole('times', 1, REPEAT_MAX),
    },
    required: ['motion', 'on'],
  },
  set: { checks: { ...CHANGE, on: onOne, look: LOOK, metrics: (v) => (isMetrics(v) ? undefined : sceneTexts().data.values('metrics')) }, required: ['on', 'look'] },
  show: { checks: SHOW, required: ['on'] },
  hide: { checks: SHOW, required: ['on'] },
  count: {
    checks: { ...CHANGE, on: text('on'), from: amount('from'), to: amount('to'), before: anyText('before'), after: anyText('after'), with: words('with', COUNT_WITHS) },
    required: ['on', 'from', 'to'],
  },
  write: { checks: { ...TIMED, on: text('on'), text: anyText('text'), part: words('part', WRITE_PARTS), with: words('with', WRITE_WITHS) }, required: ['on', 'text'] },
  camera: { checks: { ...CHANGE, to: text('to'), follow: nameRef, zoom: between('zoom', CAMERA_ZOOM_MIN, CAMERA_ZOOM_MAX), cut: yesNo('cut') }, required: [] },
  insert: { checks: { ...TIMED, data: text('data'), row: (v) => (Array.isArray(v) && v.length > 0 && v.every(isCell) ? undefined : sceneTexts().data.values('row')) }, required: ['data', 'row'] },
  update: { checks: { ...TIMED, data: text('data'), key: rowKey, cells: cells('cells') }, required: ['data', 'key', 'cells'] },
  delete: { checks: { ...TIMED, data: text('data'), key: rowKey }, required: ['data', 'key'] },
  select: { checks: { ...TIMED, data: text('data'), where: cells('where') }, required: ['data', 'where'] },
  data: { checks: { ...TIMED, packet: nameRef, title: text('title'), fields: cells('fields') }, required: ['packet'] },
  value: { checks: { ...TIMED, data: text('data'), to: (v) => (isCell(v) ? undefined : sceneTexts().data.cell) }, required: ['data', 'to'] },
  run: { checks: { ...COMMON, effect: nameRef, on: onOne }, required: ['effect', 'on'] },
};

/** What is wrong with a transition between pages, or undefined. It can be one of the viewer or a transition of the file. */
export function pageTransitionProblem(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value === 'string' && (PAGE_TRANSITIONS.some((name) => name === value) || isNameRef(value))) return undefined;
  return sceneTexts().pageTransition(PAGE_TRANSITIONS.join(', '));
}

/** What is wrong with an action by itself, without what is under it. The names of what it uses may not exist. */
export function actionProblems(action: unknown): LookProblem[] {
  if (!isFields(action)) return problem([], sceneTexts().notObject('action'));
  const kind = typeof action.do === 'string' && Object.hasOwn(ACTIONS, action.do) ? ACTIONS[action.do] : undefined;
  if (kind === undefined) return problem(['do'], words('do', ACTION_KINDS)(action.do));
  const look = action.do === 'set' && isFields(action.look) ? action.look : {};
  const required = action.do === 'set' && action.metrics !== undefined ? kind.required.filter((key) => key !== 'look') : kind.required;
  const both = action.do === 'camera' && action.to !== undefined && action.follow !== undefined;
  return [...fieldProblems(action, kind.checks, required), ...problem(['follow'], both ? sceneTexts().data.cameraOne : undefined), ...Object.entries(look).flatMap(([key, value]) => (value === undefined ? [] : problem(['look', key], setProblem(key, value))))];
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
