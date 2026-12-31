import { sceneTexts } from '../../i18n/scene.js';
import { suggest } from '../../suggest.js';
import { BLUR_MAX, GLOW_MAX } from '../four/limits.js';
import { BLUR_STEPS, SCALE_MAX, SHIFT_MAX, TURN_MAX } from '../limits.js';
import { SHADOW_DETAILS, between, isLookKey, paint, valueProblem, type LookRole } from './table.js';

/* What an animation and `set` change in each kind of piece. */

/** `zone` is a zone, a lane or a namespace. */
export type AnimatedRole = LookRole | 'zone';

export const isLineRole = (role: AnimatedRole): boolean => role === 'edge' || role === 'relation' || role === 'arrow';

/** They change the drawing alone: neither the saved place of a box nor the way of its lines. */
const MOVES = ['scale', 'scaleX', 'scaleY', 'rotate', 'x', 'y'] as const;
const BODY = [...MOVES, 'opacity', 'weight', ...SHADOW_DETAILS, 'radius', 'blur', 'glow'] as const;
const LINE = ['opacity', 'color', 'weight'] as const;

/** They go from one value to the next one. */
export const FRAME_KEYS = [...BODY, 'fill', 'stroke', 'textColor', 'color'] as const;
export type FrameKey = (typeof FRAME_KEYS)[number];
/** They change at once, and only in `set`. */
export const SUDDEN_KEYS = ['shadow', 'dash', 'line', 'fillTo'] as const;
export type SuddenKey = (typeof SUDDEN_KEYS)[number];
export type SetKey = FrameKey | SuddenKey;

const GRADUAL: Record<AnimatedRole, readonly FrameKey[]> = {
  node: [...BODY, 'fill', 'stroke', 'textColor'],
  shape: [...BODY, 'color'],
  edge: LINE,
  relation: LINE,
  arrow: LINE,
  zone: [...MOVES, 'opacity', 'weight', 'blur', 'glow', 'fill', 'stroke'],
};
const SUDDEN: Record<AnimatedRole, readonly SuddenKey[]> = {
  node: SUDDEN_KEYS,
  shape: ['shadow', 'dash', 'line'],
  edge: ['dash', 'line'],
  relation: [],
  arrow: ['dash', 'line'],
  zone: [],
};

const MOVE_VALUES: Record<(typeof MOVES)[number], (value: unknown) => string | undefined> = {
  scale: between('scale', 0, SCALE_MAX),
  scaleX: between('scaleX', -SCALE_MAX, SCALE_MAX),
  scaleY: between('scaleY', -SCALE_MAX, SCALE_MAX),
  rotate: between('rotate', -TURN_MAX, TURN_MAX),
  x: between('x', -SHIFT_MAX, SHIFT_MAX),
  y: between('y', -SHIFT_MAX, SHIFT_MAX),
};
const isMove = (key: string): key is keyof typeof MOVE_VALUES => Object.hasOwn(MOVE_VALUES, key);

export const frameKeys = (role: AnimatedRole): readonly FrameKey[] => GRADUAL[role];
export const setKeys = (role: AnimatedRole): readonly SetKey[] => [...GRADUAL[role], ...SUDDEN[role]];
/** Whether the points of an animation change something in this kind of piece. One can be for boxes and for lines: each piece takes its own part. */
export const isSeenIn = (role: AnimatedRole, frames: readonly object[]): boolean => frames.some((frame) => GRADUAL[role].some((key) => key in frame));

export const isFrameKey = (key: string): key is FrameKey => FRAME_KEYS.some((k) => k === key);
export const isSetKey = (key: string): key is SetKey => isFrameKey(key) || SUDDEN_KEYS.some((k) => k === key);

/** What a point of a property takes of those of a round. */
export const pointsTaken = (key: string): number => (key === 'shadowBlur' || key === 'blur' || key === 'glow' ? BLUR_STEPS : 1);

const unknownKey = (key: string, known: readonly string[]): string => sceneTexts().notAnimated(key, suggest(key, known));
const BLUR_VALUES = { blur: between('blur', 0, BLUR_MAX), glow: between('glow', 0, GLOW_MAX) } as const;
const isFilterKey = (key: string): key is keyof typeof BLUR_VALUES => Object.hasOwn(BLUR_VALUES, key);

function animatedProblem(key: string, value: unknown): string | undefined {
  if (isMove(key)) return MOVE_VALUES[key](value);
  if (isFilterKey(key)) return BLUR_VALUES[key](value);
  if (key === 'fill') return paint(value);
  return isLookKey(key) ? valueProblem(key, value) : undefined;
}

/** What is wrong with a property of a point of an animation, or undefined. */
export function frameProblem(key: string, value: unknown): string | undefined {
  if (isFrameKey(key)) return animatedProblem(key, value);
  return isSetKey(key) ? sceneTexts().onlyInSet(key) : unknownKey(key, FRAME_KEYS);
}

/** What is wrong with a property of `set`, or undefined. */
export const setProblem = (key: string, value: unknown): string | undefined => (isSetKey(key) ? animatedProblem(key, value) : unknownKey(key, [...FRAME_KEYS, ...SUDDEN_KEYS]));

/** What is wrong with changing this property in this kind of piece, or undefined. */
export const roleProblem = (role: AnimatedRole, key: string): string | undefined =>
  setKeys(role).some((known) => known === key) ? undefined : sceneTexts().notHere(key, sceneTexts().pieces[role]);
