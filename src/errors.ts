import type { OakProblem } from './types.ts';

/** Why a text could not be drawn. `errors` is empty when the text is not to blame, for example when a file did not load. */
export class OakError extends Error {
  override readonly name = 'OakError';

  constructor(
    readonly errors: readonly OakProblem[],
    message = errors.map(({ line, column, message: text }) => `${line}:${column} ${text}`).join('\n'),
  ) {
    super(message);
  }
}
