import { GRADIENT_ANGLE } from '../model/limits.js';
import { DARK_PAPER, HEX_COLOR, PAPER, SOLID_HEX, average, cssColor, isDark, overPaper } from '../specs/color.js';
import { idColor, idNumber } from './ids.js';
import { esc } from './pen.js';

/** A gradient that a body uses as `fill="url(#id)"`; the same colours and angle give the same `id`. */
export interface Gradient {
  id: string;
  /** Its `<linearGradient>`, for the `<defs>` of the drawing. */
  def: string;
}

/** How the `id` of each gradient starts. It is also how assets/theme.css knows a box with one: a browser that writes the style again keeps it. */
export const GRADIENT_ID = 'oak-g-';

const thousandths = (n: number): number => Math.round(n * 1000) / 1000 || 0;

/** From corner to corner of the unit square that holds it, so both colours are seen whole at any angle. */
function ends(angle: number): string {
  const [dx, dy] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)];
  const half = (Math.abs(dx) + Math.abs(dy)) / 2;
  const at = (side: number, along: number): number => thousandths(0.5 + side * along * half);
  return `x1="${at(-1, dx)}" y1="${at(-1, dy)}" x2="${at(1, dx)}" y2="${at(1, dy)}"`;
}

const stop = (offset: 0 | 1, color: string): string => `<stop offset="${offset}" ${SOLID_HEX.test(color) ? `stop-color="${color}"` : `style="stop-color:${esc(cssColor(color))}"`}/>`;

/** The gradient of `fillTo`. `from` may be a `var(--…)` of the theme. */
export function gradientOf(from: string, to: string, angle: number = GRADIENT_ANGLE): Gradient {
  const id = `${GRADIENT_ID}${idColor(from)}-${idColor(to)}-${idNumber(angle)}`;
  return { id, def: `<linearGradient id="${id}" ${ends(angle)}>${stop(0, from)}${stop(1, to)}</linearGradient>` };
}

/** The colours of assets/theme.css that a body starts from, in the light theme and in the dark one. A test compares them. */
export const THEME_TONES: Readonly<Record<string, readonly [light: string, dark: string]>> = {
  'var(--paper)': [PAPER, DARK_PAPER],
  'var(--surface)': ['#ffffff', '#211c17'],
  'var(--soft)': ['#f7f2ec', '#2a231d'],
  'var(--prop-soft)': ['#fbf5dc', '#2e2810'],
  'var(--risk-soft)': ['#fcebf0', '#3a1823'],
  'var(--navy)': ['#1e1a16', '#b85a30'],
  'var(--blue)': ['#7a3b1c', '#b85a30'],
};

/** The ones that a box with dark text has in the dark theme too (`[data-ink="dark"]`): the others go with the page. */
const OF_LIGHT_BOX: readonly string[] = ['var(--soft)', 'var(--prop-soft)', 'var(--risk-soft)', 'var(--navy)', 'var(--blue)'];

/** Where the gradient of a box starts, as a colour that every box can share: over a light one, a variable is the one of the light theme. */
export const startOver = (from: string, ink: Ink | undefined): string => (ink === 'dark' && OF_LIGHT_BOX.includes(from) ? (THEME_TONES[from]?.[0] ?? from) : from);

export type Ink = 'light' | 'dark';

export const inkOn = (hex: string): Ink => (isDark(hex) ? 'light' : 'dark');

/** The tone that reads over the paper of both themes; undefined when each one needs its own, which is the one of the page. */
const inBoth = (onLight: string, onDark: string): Ink | undefined => {
  const ink = inkOn(onLight);
  return ink === inkOn(onDark) ? ink : undefined;
};

/** The text that reads on a colour; undefined where the text of each theme already does, as over a colour that lets the paper through. */
export const fillInk = (hex: string): Ink | undefined => inBoth(overPaper(hex), overPaper(hex, DARK_PAPER));

/** The text that reads on a gradient, by the average of its colours; undefined where the text of each theme already does. */
export function gradientInk(from: string, to: string): Ink | undefined {
  const [light, dark] = HEX_COLOR.test(from) ? [from, from] : (THEME_TONES[from] ?? []);
  if (light === undefined || dark === undefined) return undefined;
  return inBoth(average(light, to), average(dark, to, DARK_PAPER));
}
