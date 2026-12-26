import { LABELLED_STEP_MS, SEND_EVERY_MS, SEND_LEG_MS, SET_MS, SHOW_MS, STEP_MS } from '../model/limits.js';
import type { Action, MotionDefinition, SendAction } from '../model/scene/data.js';
import type { AnimateSpec, AnimateStep, MotionPreset } from '../motion/types.js';

/* How long the actions last. The compiler, the checks and the panel of the editor count with these same functions. */

/** What a diagram plays by itself: its preset, or `scene` when it has actions and does not name one. */
export const presetIn = (animate: AnimateSpec | undefined): MotionPreset | undefined => animate?.preset ?? (animate?.steps?.some(({ actions = [] }) => actions.length > 0) ? 'scene' : undefined);

type Motions = Readonly<Record<string, MotionDefinition>>;

const motionMs = (name: string, motions: Motions): number => (Object.hasOwn(motions, name) ? (motions[name]?.durationMs ?? 0) : 0);

/** The `over` of an action, or what it takes when it does not say it; 0 for a `play` whose animation does not exist. */
export function overMsOf(action: Action, motions: Motions = {}): number {
  if (action.overMs !== undefined) return action.overMs;
  switch (action.do) {
    case 'send':
      return SEND_LEG_MS * (action.path.length - 1);
    case 'play':
      return motionMs(action.motion, motions);
    case 'set':
      return SET_MS;
    default:
      return SHOW_MS;
  }
}

/** From one packet of a `send` to the next one. */
export const sendEveryMs = ({ everyMs = SEND_EVERY_MS }: SendAction): number => everyMs;

/** From the start of an action to its end, with its `delay` and its repetitions and without what waits for it. */
export function actionMs(action: Action, motions: Motions = {}): number {
  const over = overMsOf(action, motions);
  const repeated = action.do === 'send' ? ((action.count ?? 1) - 1) * sendEveryMs(action) + over : action.do === 'play' ? (action.times ?? 1) * over : over;
  return (action.delayMs ?? 0) + repeated;
}

/** Until the last one of a list ends, with all that is under them. */
export const actionsMs = (actions: readonly Action[] = [], motions: Motions = {}): number => Math.max(0, ...actions.map((action) => actionMs(action, motions) + actionsMs(action.then, motions)));

/** How long a step lasts by itself: until its last action ends or its `hold`, the longest; without actions, as always. */
export function stepMs({ actions = [], holdMs, label }: AnimateStep, motions: Motions = {}): number {
  if (actions.length > 0) return Math.max(actionsMs(actions, motions), holdMs ?? 0);
  return holdMs ?? (label ? LABELLED_STEP_MS : STEP_MS);
}
