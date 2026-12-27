import type { Fix } from '../analysis/types.js';

/** The text after one tap. */
export const applyFix = (text: string, { edits }: Pick<Fix, 'edits'>): string =>
  [...edits].sort((a, b) => b.from - a.from).reduce((now, { from, to, insert }) => now.slice(0, from) + insert + now.slice(to), text);
