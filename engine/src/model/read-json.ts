import { isObject, type Json, type JsonObject } from './model.js';

/* How raw data is read: what has not the right shape counts as nothing, because the schema already tells it. */

export const str = (v: unknown): string => (typeof v === 'string' ? v : '');
export const listOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
export const jsonList = (v: Json | undefined): Json[] => (Array.isArray(v) ? v : []);
export const objects = (v: unknown): JsonObject[] => (Array.isArray(v) ? v.filter(isObject) : []);
export const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []);
export const entriesOf = (v: Json | undefined): [string, Json][] => (isObject(v) ? Object.entries(v) : []);
/** The type of a diagram, as its file says it. */
export const typeOf = ({ type }: JsonObject): string => str(type);
