import { ALL_DEFINITION_KEYS } from '../model/look/definitions.js';
import { isObject } from '../model/model.js';

/* The names that some data give, at any depth and also when the data are wrong. */

/** The names that the pieces of a diagram take for themselves. */
export function idsIn(data: unknown): string[] {
  if (Array.isArray(data)) return data.flatMap(idsIn);
  if (!isObject(data)) return [];
  return [...(typeof data.id === 'string' ? [data.id] : []), ...Object.values(data).flatMap(idsIn)];
}

/** Every name that another line can use: those of the pieces, of the branches and of the definitions. */
export function declaredIn(data: unknown): string[] {
  if (Array.isArray(data)) return data.flatMap(declaredIn);
  if (!isObject(data)) return [];
  const own = [data.id, data.branch].filter((name) => typeof name === 'string');
  const defined = ALL_DEFINITION_KEYS.flatMap((key) => (isObject(data[key]) ? Object.keys(data[key]).map((name) => name.replace(/^\./, '')) : []));
  return [...own, ...defined, ...Object.values(data).flatMap(declaredIn)];
}
