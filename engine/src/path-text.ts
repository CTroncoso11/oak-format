import { dslTexts } from './i18n/dsl.js';

export const pathText = (path: readonly (string | number)[]): string => (path.length > 0 ? path.join('.') : dslTexts().source.root);
/** A Zod issue path as JSON keys: Zod allows symbols, JSON never has them. */
export const jsonPath = (path: readonly PropertyKey[]): (string | number)[] => path.filter((k): k is string | number => typeof k !== 'symbol');
