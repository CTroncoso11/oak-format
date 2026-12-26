import { parseOak, type OakResult } from '@engine/dsl/index';
import { langFrom, uiLang } from '@engine/i18n/lang';
import type { OakLang, OakProblem } from './types.ts';

interface EngineProblem {
  line: number;
  col: number;
  message: string;
}

export const problemOf = ({ line, col, message }: EngineProblem): OakProblem => ({ line, column: col, message });

/** Runs `work`, which must be synchronous, with the engine speaking `lang`. */
export function speaking<T>(lang: OakLang, work: () => T): T {
  const before = uiLang();
  langFrom(() => lang);
  try {
    return work();
  } finally {
    langFrom(() => before);
  }
}

export const readOak = (text: string): OakResult => parseOak(String(text).replace(/^\uFEFF/, ''));
