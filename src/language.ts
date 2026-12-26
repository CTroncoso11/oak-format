import { toOak } from '@engine/dsl/index';
import { problemOf, readOak } from './reading.ts';
import { speaking } from './speaking.ts';
import { langOf } from './texts.ts';
import type { ParseResult, TextOptions } from './types.ts';

/** Reads .oak text into a plain object. It never throws: what is wrong in the text comes in `errors`. */
export function parse(text: string, options: TextOptions = {}): ParseResult {
  const { data, errors } = speaking(langOf(options.lang), () => readOak(text));
  return { data, errors: errors.map(problemOf) };
}

/** Writes a diagram object as .oak text, always in the same form. Throws if `data` is not a diagram. */
export const stringify = (data: unknown): string => toOak(data);
