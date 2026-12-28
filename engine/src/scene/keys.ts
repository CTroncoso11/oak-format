import { frameKeys, setKeys, type AnimatedRole, type FrameKey, type SetKey } from '../model/look/animated.js';
import type { SceneProperty, SceneValue, SceneValues } from './types.js';

/* The properties of each kind of piece, with the two sides of `scale`, which no drawing has of its own. */

export const BOX_SIDES = ['scaleX', 'scaleY'] as const;
export type BoxSide = (typeof BOX_SIDES)[number];

const withSides = <T extends string>(keys: readonly T[]): readonly (T | BoxSide)[] => (keys.some((key) => key === 'scale') ? [...new Set<T | BoxSide>([...keys, ...BOX_SIDES])] : keys);

export const movedKeys = (role: AnimatedRole): readonly (FrameKey | BoxSide)[] => withSides(frameKeys(role));
export const changedKeys = (role: AnimatedRole): readonly (SetKey | BoxSide)[] => withSides(setKeys(role));

const isSide = (property: SceneProperty): property is BoxSide => BOX_SIDES.some((side) => side === property);

/** What is seen of a property before anything moves; undefined for one that the piece does not take. */
export function stillOf(rest: SceneValues, property: SceneProperty): SceneValue | undefined {
  if (property === 'drawn') return 1;
  if (property === 'blur' || property === 'glow') return rest[property] ?? 0;
  return isSide(property) ? (rest.scale === undefined ? undefined : 1) : rest[property];
}
