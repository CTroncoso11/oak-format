import { isObject, type Json, type JsonObject } from './model.js';
import { NESTING_MAX } from './limits.js';

/* How raw data is read: what has not the right shape counts as nothing, because the schema already tells it. */

export const str = (v: unknown): string => (typeof v === 'string' ? v : '');
export const listOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
export const jsonList = (v: Json | undefined): Json[] => (Array.isArray(v) ? v : []);
export const objects = (v: unknown): JsonObject[] => (Array.isArray(v) ? v.filter(isObject) : []);
export const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []);
export const entriesOf = (v: Json | undefined): [string, Json][] => (isObject(v) ? Object.entries(v) : []);
/** The type of a diagram, as its file says it. */
export const typeOf = ({ type }: JsonObject): string => str(type);

const nestsOver = (v: unknown, left: number): boolean => typeof v === 'object' && v !== null && (left === 0 || Object.values(v).some((child) => nestsOver(child, left - 1)));
/** Whether a document nests more than a file can. */
export const isTooDeep = (raw: unknown): boolean => nestsOver(raw, NESTING_MAX);
