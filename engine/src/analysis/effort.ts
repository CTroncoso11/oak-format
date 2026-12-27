/** What one analysis can still spend on guesses: it runs at each letter, and in a text that is all wrong nobody reads so many. */
export interface Effort {
  /** The problems that are still told with what puts them right. */
  fixed: number;
  /** The small texts that are still read to know what a line was going to be. */
  readings: number;
}

export const newEffort = (): Effort => ({ fixed: 40, readings: 300 });
