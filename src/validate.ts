import { enqueue } from './service.ts';
import { langOf } from './texts.ts';
import type { OakProblem, TextOptions } from './types.ts';

/**
 * Everything that is wrong in the text: its syntax, its fields, and the names that point to nothing. Empty when it can
 * be drawn. Names are checked by drawing, so of those each diagram gives the first one that is wrong.
 */
export async function validate(text: string, options: TextOptions = {}): Promise<OakProblem[]> {
  const answer = await enqueue({ kind: 'check', text: String(text), lang: langOf(options.lang) });
  return 'problems' in answer ? answer.problems : [];
}
