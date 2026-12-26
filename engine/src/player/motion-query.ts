/** The question to the system that a drawing puts around what moves in it. */
export const NO_PREFERENCE = /\(\s*prefers-reduced-motion:\s*no-preference\s*\)/g;
const REDUCE = /\(\s*prefers-reduced-motion:\s*reduce\s*\)/g;

/** The drawing with its answer already given: it moves, or it stays still. */
export const answeredMotion = (svg: string, moves: boolean): string => svg.replace(NO_PREFERENCE, moves ? 'all' : 'not all').replace(REDUCE, moves ? 'not all' : 'all');
