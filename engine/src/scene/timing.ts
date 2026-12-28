import type { TransitionDefinition } from '../model/four/types.js';
import { SHOW_WITHS } from '../model/kinds.js';
import { LABELLED_STEP_MS, SEND_EVERY_MS, SEND_LEG_MS, SET_MS, SHOW_MS, STEP_MS } from '../model/limits.js';
import type { Action, MotionDefinition, PacketDefinition, SendAction } from '../model/scene/data.js';
import type { AnimateSpec, AnimateStep, MotionPreset } from '../motion/types.js';

/* How long the actions last. The compiler, the checks and the panel of the editor count with these same functions. */

/** What a diagram plays by itself: its preset, or `scene` when it has actions and does not name one. */
export const presetIn = (animate: AnimateSpec | undefined): MotionPreset | undefined => animate?.preset ?? (animate?.steps?.some(({ actions = [] }) => actions.length > 0) ? 'scene' : undefined);

/** What the actions of `format 3` take when they do not say it. */
const COUNT_MS = 1200;
const WRITE_MS = 500;
const CAMERA_MS = 800;
/** The part of a number that jumps in which it counts; in the rest its piece hops. */
export const HOP_AT = 0.6;
/** How long the card of a packet stays to be read when it arrives. */
export const CARD_MS = 1500;

type Motions = Readonly<Record<string, MotionDefinition>>;
type Transitions = Readonly<Record<string, TransitionDefinition>>;

const motionMs = (name: string, motions: Motions): number => (Object.hasOwn(motions, name) ? (motions[name]?.durationMs ?? 0) : 0);
const isBuiltInShow = (name: string): boolean => SHOW_WITHS.some((known) => known === name);
const transitionMs = (name: string | undefined, transitions: Transitions): number | undefined => (name !== undefined && !isBuiltInShow(name) && Object.hasOwn(transitions, name) ? transitions[name]?.durationMs : undefined);

/** The `over` of an action, or what it takes when it does not say it; 0 for a `play` whose animation does not exist. */
export function overMsOf(action: Action, motions: Motions = {}, transitions: Transitions = {}): number {
  if (action.do === 'camera' && action.cut) return 0;
  if (action.overMs !== undefined) return action.overMs;
  switch (action.do) {
    case 'send':
      return SEND_LEG_MS * (action.path.length - 1);
    case 'play':
      return motionMs(action.motion, motions);
    case 'show':
    case 'hide':
      return transitionMs(action.with, transitions) ?? SHOW_MS;
    case 'set':
      return SET_MS;
    case 'data':
      return SET_MS;
    case 'count':
      return COUNT_MS;
    case 'write':
      return WRITE_MS;
    case 'camera':
      return CAMERA_MS;
    case 'run':
      return 0;
    default:
      return SHOW_MS;
  }
}

/** From one packet of a `send` to the next one. */
export const sendEveryMs = ({ everyMs = SEND_EVERY_MS }: SendAction): number => everyMs;

/** From the start of an action to its end, with its `delay` and its repetitions and without what waits for it. */
export function actionMs(action: Action, motions: Motions = {}, transitions: Transitions = {}): number {
  const over = overMsOf(action, motions, transitions);
  const repeated = action.do === 'send' ? ((action.count ?? 1) - 1) * sendEveryMs(action) + over : action.do === 'play' ? (action.times ?? 1) * over : over;
  return (action.delayMs ?? 0) + repeated;
}

/** Until the last one of a list ends, with all that is under them. */
export const actionsMs = (actions: readonly Action[] = [], motions: Motions = {}, transitions: Transitions = {}): number =>
  Math.max(0, ...actions.map((action) => actionMs(action, motions, transitions) + actionsMs(action.then, motions, transitions)));

type Packets = Readonly<Record<string, PacketDefinition>>;
/** It shows its data next to it. */
export const hasCard = ({ fields = [], open }: PacketDefinition): boolean => fields.length > 0 || open !== undefined;

/** Until the last card of a list has been read; 0 without cards. */
export function cardsMs(actions: readonly Action[] = [], motions: Motions = {}, packets: Packets = {}, transitions: Transitions = {}): number {
  const ends = actions.flatMap((action): number[] => {
    const packet = action.do === 'send' && Object.hasOwn(packets, action.packet) ? packets[action.packet] : undefined;
    const under = cardsMs(action.then, motions, packets, transitions);
    return [...(packet && hasCard(packet) ? [actionMs(action, motions, transitions) + CARD_MS] : []), ...(under > 0 ? [actionMs(action, motions, transitions) + under] : [])];
  });
  return Math.max(0, ...ends);
}

/** How long a step lasts by itself: until its last action ends or its `hold`, the longest; without actions, as always. */
export function stepMs({ actions = [], holdMs, label }: AnimateStep, motions: Motions = {}, transitions: Transitions = {}): number {
  if (actions.length > 0) return Math.max(actionsMs(actions, motions, transitions), holdMs ?? 0);
  return holdMs ?? (label ? LABELLED_STEP_MS : STEP_MS);
}
