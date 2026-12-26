/** A dash written by numbers, as the drawing takes it. */
export interface OwnDash {
  /** The value of `stroke-dasharray`. */
  array: string;
  /** The value of `stroke-linecap`: a round end takes half the width of the line from each side of its gap. */
  cap: 'round' | 'butt';
}

const isOdd = (dash: readonly number[]): boolean => dash.length % 2 === 1;

/** The narrowest gap that keeps a gap between two round ends, in widths of the line. */
const ROUND_ROOM = 2;

export function ownDash(dash: readonly number[], width: number): OwnDash {
  // An odd list is repeated, so each of its numbers is a line in one turn and a gap in the next one.
  const gaps = isOdd(dash) ? dash : dash.filter((_, i) => i % 2 === 1);
  return { array: dash.join(' '), cap: Math.min(...gaps) >= ROUND_ROOM * width ? 'round' : 'butt' };
}

/** What `oak-flow` moves in theme.css, and the most turns of a pattern that its frames can follow. */
const FLOW_PX = 24;
const FLOW_TURNS = 8;

/** Pixels the dashes move in one loop of the flow: whole turns of the pattern, so its last frame meets the first. */
export function flowShift(dash: readonly number[]): number {
  const turn = dash.reduce((sum, part) => sum + part, 0) * (isOdd(dash) ? 2 : 1);
  return turn * Math.min(FLOW_TURNS, Math.max(1, Math.round(FLOW_PX / turn)));
}
