import type { visualLintLayoutEs } from '../es/visual-lint-layout.js';

/** A short number, as a person reads it. */
const n = (v: number): string => String(Math.round(v * 100) / 100);
const percent = (v: number): string => `${Math.round(v * 1000) / 10} %`;
const list = (names: readonly string[]): string => names.map((name) => `“${name}”`).join(', ');

export const visualLintLayoutEn: typeof visualLintLayoutEs = {
  misaligned: (name, way, off, others) => `“${name}” is ${n(off)} out of line with the other ${others === 1 ? 'box' : `${others} boxes`} of its ${way}.`,
  unevenGap: (a, b, gap, usual) => `There are ${n(gap)} between “${a}” and “${b}”, and ${n(usual)} between the other boxes of their group.`,
  dense: (share, things, most) => `${things} elements are very close together: they take ${percent(share)} of that area, and the advice is up to ${percent(most)}.`,
  tooMuchAir: (spare, side, gap) => `${percent(spare)} of the canvas is not needed: there are ${n(gap)} px empty ${side}.`,
  hole: (share, route) => `There is an empty area that takes ${percent(share)} of the drawing and separates the ends of the arrow “${route}”.`,
  tilted: (off, heaviest) => `The weight of the drawing goes to one side: ${percent(off)} of the way to a corner. The heaviest: ${list(heaviest)}.`,
};
