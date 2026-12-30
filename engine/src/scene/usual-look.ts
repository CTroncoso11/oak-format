import type { EdgeLine, EdgeWeightName } from '../model/kinds.js';
import type { AnimatedRole } from '../model/look/animated.js';
import { GRADIENT_ID } from '../render/gradient.js';
import { BORDER_WIDTH, SHAPE_WIDTH, WEIGHT_WIDTH, weightPx } from '../render/paint.js';
import { INK_HEX } from '../render/text-style.js';
import type { EdgeWeight } from '../specs/style.js';
import type { ScenePiece, SceneValue } from './types.js';

/* What the theme gives to a body, a line or a text by its class, for what has no look of its own. It repeats `assets/theme.css` and `assets/types/*.css`: a test compares them, in light and in dark. */

export interface UsualLook {
  fill?: string;
  stroke?: string;
  weight?: number;
  /** A kind of line by its name, or the pattern that the class has for itself. */
  line?: string;
  /** Its dashes end flat, and not round as those of the other lines. */
  flat?: true;
}

/** What the CSS mixes with alpha has no variable. */
const faint = (color: string, percent: number): string => `color-mix(in srgb, ${color} ${percent}%, transparent)`;

const C4_BLUE: UsualLook = { fill: '#23A2D9', stroke: '#0E7DAD', weight: 1.5 };

/** In the order of the CSS: a later one wins. */
export const BODY_LOOKS: readonly (readonly [classes: readonly string[], look: UsualLook])[] = [
  [['n'], { fill: 'var(--surface)', stroke: 'var(--blue)', weight: 1.25 }],
  [['n-soft'], { fill: 'var(--soft)', stroke: 'var(--steel)', weight: 1 }],
  [['n-prop'], { fill: 'var(--prop-soft)', stroke: 'var(--prop)', weight: 1.25, line: '5 3' }],
  [['n-ext'], { fill: 'var(--surface)', stroke: 'var(--muted)', weight: 1.25, line: '2 2' }],
  [['n-risk'], { fill: 'var(--risk-soft)', stroke: 'var(--risk)', weight: 1.25 }],
  [['sq-actor'], { fill: 'var(--surface)', stroke: 'var(--navy)', weight: 1.6 }],
  [['sq-actor-prop'], { stroke: 'var(--prop)' }],
  [['sq-actor-risk'], { stroke: 'var(--risk)' }],
  [['act'], { fill: 'var(--surface)', stroke: 'var(--blue)', weight: 1.25 }],
  [['start'], { fill: 'var(--navy)' }],
  [['end-outer'], { fill: 'none', stroke: 'var(--navy)', weight: 1.5 }],
  [['bar'], { fill: 'var(--navy)' }],
  [['n-dark'], { fill: 'var(--blue)', stroke: 'var(--blue)', weight: 1.25 }],
  [['cls-frame'], { stroke: 'var(--blue)', weight: 1.25 }],
  [['cls-frame-prop'], { stroke: 'var(--prop)', line: '5 3' }],
  [['cls-frame-risk'], { stroke: 'var(--risk)' }],
  [['cls-head'], { fill: 'var(--blue)' }],
  [['cls-head-prop'], { fill: '#886B00' }],
  [['cls-head-risk'], { fill: '#B5123E' }],
  [['er-frame'], { stroke: 'var(--blue)', weight: 1.25 }],
  [['er-frame-prop'], { stroke: 'var(--prop)', line: '5 3' }],
  [['er-frame-risk'], { stroke: 'var(--risk)' }],
  [['er-head'], { fill: 'var(--blue)' }],
  [['er-head-prop'], { fill: '#886B00' }],
  [['er-head-risk'], { fill: '#B5123E' }],
  [['oak-solid'], { fill: 'var(--blue)' }],
  [['dec'], { fill: 'var(--surface)', stroke: 'var(--blue)', weight: 1.25 }],
  [['c4-person'], { fill: '#083F75', stroke: '#06315C', weight: 1.5 }],
  [['c4-ext-person'], { fill: '#6C6477', stroke: '#4D4D4D', weight: 1.5 }],
  [['c4-system'], { fill: '#1061B0', stroke: '#0D5091', weight: 1.5 }],
  [['c4-ext-system'], { fill: '#8C8496', stroke: '#736782', weight: 1.5 }],
  [['c4-container'], C4_BLUE],
  [['c4-queue'], C4_BLUE],
  [['c4-webapp'], C4_BLUE],
  [['c4-mobile'], C4_BLUE],
  [['c4-component'], { fill: '#63BEF2', stroke: '#2086C9', weight: 1.5 }],
  [['sm-state'], { fill: 'var(--surface)', stroke: 'var(--blue)', weight: 1.25 }],
  [['sm-hist'], { fill: 'var(--surface)', stroke: 'var(--navy)', weight: 1.5 }],
  [['sm-comp'], { fill: faint('var(--soft)', 70), stroke: 'var(--blue)', weight: 1.25 }],
  [['sm-comp', 'n-prop'], { fill: faint('var(--prop-soft)', 60), stroke: 'var(--prop)', line: '5 3' }],
  [['sm-comp', 'n-risk'], { fill: faint('var(--risk-soft)', 60), stroke: 'var(--risk)' }],
  [['sm-state', 'n-prop'], { fill: 'var(--prop-soft)', stroke: 'var(--prop)', line: '5 3' }],
  [['sm-state', 'n-risk'], { fill: 'var(--risk-soft)', stroke: 'var(--risk)' }],
  [['sm-hist', 'n-prop'], { fill: 'var(--prop-soft)', stroke: 'var(--prop)' }],
  [['sm-hist', 'n-risk'], { fill: 'var(--risk-soft)', stroke: 'var(--risk)' }],
];

/** The lines and the solids inside a figure, where they are not as the border of their box. */
export const INNER_LOOKS: readonly (readonly [classes: readonly string[], look: UsualLook])[] = [
  [['oak-detail'], { weight: 1 }],
  [['oak-solid'], { stroke: 'none', weight: 1 }],
  [['oak-glyph'], { stroke: 'none', weight: 1 }],
  [['c4-detail'], { weight: 1.5 }],
  [['c4-light'], { weight: 1 }],
];

/** The connections; those of er and class take the colour of their tone. */
export const LINE_LOOKS: readonly (readonly [classes: readonly string[], look: UsualLook])[] = [
  [['e-sync'], { stroke: 'var(--accent)', weight: 1.4 }],
  [['e-async'], { stroke: 'var(--accent)', weight: 1.4 }],
  [['e-ret'], { stroke: 'var(--muted)', weight: 1.2, line: '5 3' }],
  [['e-prop'], { stroke: 'var(--prop)', weight: 1.4, line: '5 3' }],
  [['e-risk'], { stroke: 'var(--risk)', weight: 1.4 }],
  [['e-plain'], { stroke: 'var(--steel)', weight: 1.2 }],
  [['e-both'], { stroke: 'var(--accent)', weight: 1.4 }],
  [['e-flow'], { stroke: 'var(--accent)', weight: 1.4 }],
  [['cls-tone'], { stroke: 'var(--navy)' }],
  [['cls-line'], { weight: 1.3 }],
  [['cls-dash'], { line: '5 3.5', flat: true }],
  [['er-tone-base'], { stroke: 'var(--blue)' }],
  [['er-tone-prop'], { stroke: 'var(--prop)' }],
  [['er-tone-risk'], { stroke: 'var(--risk)' }],
  [['er-line'], { weight: 1.3 }],
  [['er-nonid'], { line: '5 3.5', flat: true }],
  [['e-message'], { stroke: 'var(--accent)', weight: 1.4 }],
  [['e-association'], { stroke: 'var(--muted)', weight: 1.2 }],
  [['el-solid'], { line: 'solid' }],
  [['el-dashed'], { line: 'dashed' }],
  [['el-dotted'], { line: 'dotted' }],
];

/** The colour of a text of a box in the theme. `quiet`: it is smaller than the title and next to it. */
export interface UsualText {
  usual: string;
  quiet?: true;
}

const WHITE: UsualText = { usual: '#FFFFFF' };
const PLAIN: UsualText = { usual: 'var(--ink)' };
const MUTED: UsualText = { usual: 'var(--muted)', quiet: true };
const ON_BAND: UsualText = { usual: 'var(--on-head)', quiet: true };

/** The texts that are not in `--ink`, in the order of the CSS: a later one wins. A title in `--navy` is not here: that is the same colour in the light theme, and the dark one uses `--ink` for it. */
export const TEXT_LOOKS: readonly (readonly [className: string, look: UsualText])[] = [
  ['t-sm', MUTED],
  ['t-mono', { usual: 'var(--blue-text)', quiet: true }],
  ['t-white', WHITE],
  ['cls-name', WHITE],
  ['cls-stereo', ON_BAND],
  ['cls-stereo-prop', { ...WHITE, quiet: true }],
  ['cls-stereo-risk', { ...WHITE, quiet: true }],
  ['er-title', WHITE],
  ['er-phys', ON_BAND],
  ['er-phys-prop', { ...WHITE, quiet: true }],
  ['er-phys-risk', { ...WHITE, quiet: true }],
  ['oak-shape-stereo', MUTED],
  ['oak-stereo', MUTED],
  ['c4-title', WHITE],
  ['c4-stereo', { ...WHITE, quiet: true }],
  ['c4-desc', { ...WHITE, quiet: true }],
  ['sm-act', { ...PLAIN, quiet: true }],
  ['sm-comp-t', { usual: 'var(--blue-text)' }],
];

export const usualText = (classes: readonly string[]): UsualText => TEXT_LOOKS.filter(([name]) => classes.includes(name)).at(-1)?.[1] ?? PLAIN;

/** They do not take the `textColor` of their box. */
export const FIXED_TEXTS: readonly string[] = ['sm-hist-t', 'oak-glyph'];

/** What has another colour over a dark box (`data-ink="light"`) and is not a whole text: its property, and its value there and in the others. */
export const OVER_DARK: Readonly<Record<string, readonly [property: 'color' | 'fill', overDark: string, usual: string]>> = {
  ic: ['color', INK_HEX.light, 'var(--blue)'],
  'ic-muted': ['color', INK_HEX.light, 'var(--muted)'],
  'ic-tile': ['fill', 'rgba(255, 255, 255, .14)', 'var(--tile)'],
  'ic-tile-ext': ['fill', 'rgba(255, 255, 255, .14)', 'var(--soft)'],
  'sm-kw': ['fill', INK_HEX.light, 'var(--accent)'],
};

/** The variables that a box of a light colour (`data-ink="dark"`) has in the dark theme, which are those of the light one, and their values in the other boxes of that theme. */
export const OVER_LIGHT: Readonly<Record<string, readonly [overLight: string, usual: string]>> = {
  '--ink': ['#1E1A16', '#F6F3EF'],
  '--navy': ['#1E1A16', '#B85A30'],
  '--blue': ['#7A3B1C', '#B85A30'],
  '--blue-text': ['#7A3B1C', '#D6754B'],
  '--accent': ['#C33C00', '#FF7A45'],
  '--steel': ['#968A7D', '#8A7C6E'],
  '--muted': ['#655F59', '#B9B1A8'],
  '--soft': ['#F7F2EC', '#2A231D'],
  '--line': ['#E3DFDA', '#3A342E'],
  '--prop': ['#886B00', '#E3C341'],
  '--prop-soft': ['#FBF5DC', '#2E2810'],
  '--risk': ['#B5123E', '#F0708E'],
  '--risk-soft': ['#FCEBF0', '#3A1823'],
  '--ok': ['#327E1F', '#6CC04F'],
  '--ok-soft': ['#EFF7EA', '#1C3320'],
  '--tile': ['#FBEADC', '#3A2A1E'],
};

/** Over a gradient that is not dark these would be lost, so the theme writes them in `--ink`. */
export const LOST_ON_GRADIENT: readonly string[] = ['t-sm', 'oak-stereo', 'oak-shape-stereo', 't-white'];
/** How the style of a box starts its background when that lets the paper through. */
export const GLASS_FILL = '--nf:rgba(';

/** What the group of a box says of its texts. Those of a state with others inside are on a band of the theme: they do not follow its colour. */
export interface TextGround {
  classes: readonly string[];
  /** `data-ink` */
  ink: string | undefined;
  style: string | undefined;
}

/** The colour that the drawing gives to a text without one of its own. */
export function drawnText(classes: readonly string[], { classes: group, ink, style }: TextGround): string {
  const { usual } = usualText(classes);
  if (!group.includes('oak-node')) return usual;
  if (ink === 'light') return INK_HEX.light;
  // The letter of a history is a solid part of its figure.
  if (classes.includes('oak-bf')) return 'var(--nf)';
  if (style?.includes(`#${GRADIENT_ID}`) && LOST_ON_GRADIENT.some((name) => classes.includes(name))) return 'var(--ink)';
  if (!classes.includes('t-white')) return usual;
  return ink === 'dark' ? 'var(--navy)' : style?.includes(GLASS_FILL) ? 'var(--ink)' : usual;
}

/** What the classes of an element add up to, or undefined when none of them says anything. */
export function usualLook(table: typeof BODY_LOOKS, classes: readonly string[]): UsualLook | undefined {
  const found = table.filter(([wanted]) => wanted.every((name) => classes.includes(name)));
  return found.length === 0 ? undefined : Object.assign({}, ...found.map(([, look]) => look));
}

const WIDTHS: Record<AnimatedRole, Record<EdgeWeightName, number>> = { node: BORDER_WIDTH, edge: WEIGHT_WIDTH, relation: WEIGHT_WIDTH, shape: SHAPE_WIDTH, arrow: SHAPE_WIDTH, zone: WEIGHT_WIDTH };

/** Pixels of a width in this kind of piece. */
export const widthOf = (role: AnimatedRole, weight: EdgeWeight): number => weightPx(weight, WIDTHS[role]);

/** Whether a width in pixels is one of those by name, which keep the heads and the dashes of a line of the usual width. */
export const isNamedWidth = ({ role, rest, look }: Pick<ScenePiece, 'role' | 'rest' | 'look'>, weight: number): boolean =>
  weight === rest.weight ? typeof look.weight !== 'number' : Object.values(WIDTHS[role]).includes(weight);

/** The bodies that are thinner in the print theme, as every connection is; a width of their own wins, in a connection only by number. */
export const THIN_IN_PRINT: readonly string[] = ['n', 'n-soft', 'n-prop', 'n-ext', 'n-risk', 'n-dark', 'act', 'dec', 'sm-state', 'sm-comp', 'cls-frame', 'er-frame'];
/** What a scene takes from the print theme: its width, and the colours of a band that the dark theme leaves as in the light one. */
export const PRINT_RULE = '.oak-theme-print{--oak-w:.75;--oak-prop:var(--prop);--oak-risk:var(--risk)}';
export const thinInPrint = (width: SceneValue | undefined): string => `var(--oak-w,${String(width)})`;
const BANDS_IN_PRINT: Readonly<Record<string, string>> = { '#886B00': 'var(--oak-prop,#886B00)', '#B5123E': 'var(--oak-risk,#B5123E)' };
export const bandInPrint = (fill: string): string => BANDS_IN_PRINT[fill] ?? fill;

/** The dashes of a connection that is thick by its name. */
export const THICK_DASH: Record<Exclude<EdgeLine, 'solid'>, string> = { dashed: '9 5', dotted: '0.1 5.4' };

/** The body of any box is this wide without a `weight` (`[data-body]`), and so is the line of a free shape. */
export const BODY_WIDTH = 1.5;
/** The line of a free arrow. */
export const ARROW_WIDTH = 1.6;
