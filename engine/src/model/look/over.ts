import type { JsonObject } from '../model.js';
import { togetherProblems } from './rules.js';

/* One look over another one. */

/** Without what cannot go together (`togetherProblems`): the movement stays, or gives way to the rest. */
export function settled(look: JsonObject, movementStays: boolean): JsonObject {
  const clashes = togetherProblems(look).map(({ path }) => (movementStays ? path[0] : 'motion'));
  return clashes.length === 0 ? look : Object.fromEntries(Object.entries(look).filter(([key]) => !clashes.includes(key)));
}

/** `strong` over `weak`. What clashes in `strong` itself is an error of whoever wrote it, and stays. A `dash` would hide the `line` that is stronger than it. */
export const over = (weak: JsonObject, strong: JsonObject): JsonObject => {
  const { dash, ...rest } = weak;
  const look = { ...(dash === undefined || strong.line !== undefined ? rest : weak), ...strong };
  return togetherProblems(strong).length > 0 ? look : settled(look, strong.motion !== undefined);
};
