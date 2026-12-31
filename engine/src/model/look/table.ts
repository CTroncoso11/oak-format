import { lookTexts } from '../../i18n/look.js';
import { dslTexts } from '../../i18n/dsl.js';
import { LOOK_NAME, isSeeThrough, isWrittenColor } from '../../specs/color.js';
import { FONT_SIZE_MAX, FONT_SIZE_MIN } from '../../specs/font-size.js';
import { suggest } from '../../suggest.js';
import { ARROW_MOTIONS, ARROW_SPEEDS, BACK_MOTIONS, EDGE_LINES, EDGE_MARKERS, EDGE_ROUTES, EDGE_WEIGHTS, FIGURES, FONTS, PATTERNS, SHADOWS, TEXT_ALIGNS, TEXT_VALIGNS, TITLE_CASES, TITLE_PLACES, TRAVELS, WEIGHT_MAX, WEIGHT_MIN, isArrowMotion } from '../kinds.js';
import {
  CARRY_EVERY_MAX_MS,
  CARRY_EVERY_MIN_MS,
  DASH_MAX,
  DASH_MIN,
  DASH_PARTS_MAX,
  DASH_PARTS_MIN,
  GRADIENT_ANGLE_MAX,
  HEAD_SIZE_MAX,
  HEAD_SIZE_MIN,
  CORNER_MAX,
  PAGE_PAD_MAX,
  PATTERN_SIZE_MAX,
  PATTERN_SIZE_MIN,
  PIECE_GLOW_MAX,
  PIECE_SCALE_MAX,
  PIECE_SCALE_MIN,
  PIECE_SHIFT_MAX,
  PIECE_TURN_MAX,
  RADIUS_MAX,
  SERIES_COLORS_MAX,
  SHADOW_BLUR_MAX,
  SHADOW_SHIFT_MAX,
} from '../limits.js';

/* Which property each kind of element takes from a style, and the values it accepts as the person writes them. */

/** `relation` is a connection of er and class, whose line and ends are part of the notation; `arrow` is a free arrow. */
export type LookRole = 'node' | 'edge' | 'relation' | 'shape' | 'arrow';

/**
 * Those that came with `format 5`: `piece` is a part of a type that is not a graph (a participant, a task, a bar), `link` one of its
 * connections, `zone` what goes around others (zones, lanes, namespaces, composites, sections, frames) and `page` the whole drawing.
 */
export type DressRole = LookRole | 'zone' | 'piece' | 'link' | 'page';

/** The colours that came with `format 5`. */
const NEW_PAINT_KEYS = ['glowColor', 'iconColor', 'iconFill', 'subColor', 'titleFill', 'labelFill', 'labelStroke', 'labelColor', 'patternColor', 'aura', 'auraTo', 'accent', 'surface'] as const;
/** The colours of a piece. */
export const PAINT_KEYS = ['fill', 'fillTo', 'stroke', 'color', 'textColor', 'shadowColor', ...NEW_PAINT_KEYS] as const;

const TEXT = ['textColor', 'font', 'fontSize', 'align', 'valign'] as const;
/** What needs a `shadow` under it: without one it starts from `soft`. */
export const SHADOW_DETAILS = ['shadowColor', 'shadowX', 'shadowY', 'shadowBlur', 'shadowOpacity'] as const;
const CAST = ['shadow', ...SHADOW_DETAILS] as const;
const STROKE = ['line', 'dash', 'weight', 'opacity'] as const;
const PATH = ['route', 'motion', 'speed', 'travel'] as const;
const CARGO = ['carry', 'every'] as const;
const ENDS = ['start', 'end'] as const;

const GLOW = ['glow', 'glowColor'] as const;
const PLACE = ['rotate', 'scale', 'shiftX', 'shiftY'] as const;
const NEW_IN_BOX = ['figure', 'iconColor', 'iconFill', 'subColor', ...GLOW, ...PLACE] as const;
const NEW_IN_LINE = ['corner', 'labelFill', 'labelStroke', 'labelColor', 'labelFont', 'labelSize', ...GLOW] as const;
/** The title of what goes around others. */
export const TITLE_KEYS = ['titleFill', 'titleCase', 'titlePlace'] as const;
const BODY = ['fill', 'fillTo', 'fillAngle', 'stroke', 'radius'] as const;

const ROLE_KEYS: Record<DressRole, readonly string[]> = {
  node: [...BODY, ...TEXT, ...CAST, ...STROKE, 'motion', ...NEW_IN_BOX],
  edge: ['color', ...STROKE, ...ENDS, 'headSize', ...PATH, ...CARGO, ...NEW_IN_LINE],
  relation: ['color', 'weight', 'opacity', 'headSize', ...PATH, ...CARGO, ...NEW_IN_LINE],
  shape: ['fill', 'color', 'radius', ...TEXT, ...CAST, ...STROKE, 'motion', ...GLOW],
  arrow: ['color', ...TEXT, ...STROKE, ...ENDS, 'headSize', ...PATH, ...GLOW],
  zone: [...BODY, 'textColor', 'font', 'fontSize', ...CAST, ...STROKE, 'motion', ...TITLE_KEYS, 'subColor', 'figure', ...GLOW],
  piece: [...BODY, ...TEXT, ...CAST, ...STROKE, 'motion', ...NEW_IN_BOX],
  link: ['color', ...STROKE, ...NEW_IN_LINE],
  page: ['fill', 'fillTo', 'fillAngle', 'pattern', 'patternColor', 'patternSize', 'patternMotion', 'aura', 'auraTo', 'auraMotion', 'speed', 'pad', 'textColor', 'subColor', 'font', 'accent', 'surface', 'stroke', 'series'],
};
/** What only `format 5` understands, in any style. */
const NEW_KEYS: ReadonlySet<string> = new Set([...NEW_IN_BOX, ...NEW_IN_LINE, ...TITLE_KEYS, 'pattern', 'patternColor', 'patternSize', 'patternMotion', 'aura', 'auraTo', 'auraMotion', 'pad', 'accent', 'surface', 'series']);
export const isNewLookKey = (key: string): boolean => NEW_KEYS.has(key);

const isOneOf = (values: readonly string[], v: unknown): boolean => values.some((known) => known === v);
export const isBetween = (min: number, max: number, v: unknown): boolean => typeof v === 'number' && v >= min && v <= max;

type Check = (value: unknown) => string | undefined;

export const words = (key: string, values: readonly string[]): Check => (v) => (isOneOf(values, v) ? undefined : lookTexts().oneOf(key, values.join(', ')));
export const between = (key: string, min: number, max: number): Check => (v) => (isBetween(min, max, v) ? undefined : lookTexts().between(key, min, max));

/** A name of the file, or one of a package: `brand.critical`. */
const NAME_REF = /^[a-z][a-z0-9-]{0,39}(?:\.[a-z][a-z0-9-]{0,39})?$/;
export const isNameRef = (v: unknown): v is string => typeof v === 'string' && NAME_REF.test(v);
export const isPackageRef = (v: unknown): v is string => isNameRef(v) && v.includes('.');

export const paint: Check = (v) => (isWrittenColor(v) || isPackageRef(v) ? undefined : lookTexts().paint);
export const solidPaint: Check = (v) => (isSeeThrough(v) ? lookTexts().solidPaint : paint(v));
const SEE_THROUGH: ReadonlySet<string> = new Set(['fill', 'fillTo', 'stroke', 'iconFill', 'titleFill', 'labelFill', 'labelStroke', 'patternColor', 'aura', 'auraTo', 'surface']);
/** Whether the colour of a property can have transparency: a background or a border, and not a text, a line or a shadow. */
export const takesAlpha = (key: string): boolean => SEE_THROUGH.has(key);

export const isDash = (v: unknown): v is number[] => Array.isArray(v) && v.length >= DASH_PARTS_MIN && v.length <= DASH_PARTS_MAX && v.every((part) => isBetween(DASH_MIN, DASH_MAX, part));
export const dashProblem: Check = (v) => (isDash(v) ? undefined : lookTexts().dash(`${DASH_PARTS_MIN}-${DASH_PARTS_MAX}`, DASH_MIN, DASH_MAX));

export const isEvery = (v: unknown): v is number => Number.isInteger(v) && isBetween(CARRY_EVERY_MIN_MS, CARRY_EVERY_MAX_MS, v);
export const everyProblem: Check = (v) => (isEvery(v) ? undefined : lookTexts().every(CARRY_EVERY_MIN_MS, CARRY_EVERY_MAX_MS));

const isName = (v: unknown): v is string => typeof v === 'string' && LOOK_NAME.test(v);
/** An animation of the file, by its name. */
export const isOwnMotion = (v: unknown): v is string => isName(v) && !isArrowMotion(v);
/** What moves along a line means nothing in a box. */
export const isBoxMotion = (v: unknown): v is string => v === 'none' || isOwnMotion(v);
export const carryProblem: Check = (v) => (isName(v) ? undefined : lookTexts().carry);
export const motionProblem: Check = (v) => (isName(v) ? undefined : lookTexts().motion(ARROW_MOTIONS.join(', ')));
export const boxMotionProblem: Check = (v) => (isBoxMotion(v) ? undefined : lookTexts().boxMotion);

const classValue: Check = (v) => (isNameRef(v) || (Array.isArray(v) && v.length > 0 && v.every(isNameRef)) ? undefined : lookTexts().classValue);
const orOfPackage =
  (check: Check): Check =>
  (v) =>
    isPackageRef(v) ? undefined : check(v);

/** What is wrong with a value of each property. */
const VALUES: Record<string, Check> = {
  class: classValue,
  fill: (v) => (typeof v === 'boolean' ? undefined : paint(v)),
  fillTo: paint,
  fillAngle: between('fillAngle', 0, GRADIENT_ANGLE_MAX),
  stroke: paint,
  radius: between('radius', 0, RADIUS_MAX),
  color: solidPaint,
  textColor: solidPaint,
  font: words('font', FONTS),
  fontSize: (v) => (isBetween(FONT_SIZE_MIN, FONT_SIZE_MAX, v) ? undefined : dslTexts().spec.fontSizeRange(FONT_SIZE_MIN, FONT_SIZE_MAX)),
  align: words('align', TEXT_ALIGNS),
  valign: words('valign', TEXT_VALIGNS),
  shadow: words('shadow', SHADOWS),
  shadowColor: solidPaint,
  shadowX: between('shadowX', -SHADOW_SHIFT_MAX, SHADOW_SHIFT_MAX),
  shadowY: between('shadowY', -SHADOW_SHIFT_MAX, SHADOW_SHIFT_MAX),
  shadowBlur: between('shadowBlur', 0, SHADOW_BLUR_MAX),
  shadowOpacity: between('shadowOpacity', 0, 1),
  line: words('line', EDGE_LINES),
  dash: dashProblem,
  weight: (v) => (isOneOf(EDGE_WEIGHTS, v) || isBetween(WEIGHT_MIN, WEIGHT_MAX, v) ? undefined : lookTexts().weight(WEIGHT_MIN, WEIGHT_MAX)),
  opacity: (v) => (isBetween(0, 1, v) ? undefined : lookTexts().opacity),
  route: words('route', EDGE_ROUTES),
  start: words('start', EDGE_MARKERS),
  end: words('end', EDGE_MARKERS),
  headSize: between('headSize', HEAD_SIZE_MIN, HEAD_SIZE_MAX),
  motion: orOfPackage(motionProblem),
  speed: words('speed', ARROW_SPEEDS),
  travel: words('travel', TRAVELS),
  carry: orOfPackage(carryProblem),
  every: everyProblem,
  glow: between('glow', 0, PIECE_GLOW_MAX),
  glowColor: solidPaint,
  figure: words('figure', FIGURES),
  iconColor: solidPaint,
  iconFill: paint,
  subColor: solidPaint,
  rotate: between('rotate', -PIECE_TURN_MAX, PIECE_TURN_MAX),
  scale: between('scale', PIECE_SCALE_MIN, PIECE_SCALE_MAX),
  shiftX: between('shiftX', -PIECE_SHIFT_MAX, PIECE_SHIFT_MAX),
  shiftY: between('shiftY', -PIECE_SHIFT_MAX, PIECE_SHIFT_MAX),
  titleFill: paint,
  titleCase: words('titleCase', TITLE_CASES),
  titlePlace: words('titlePlace', TITLE_PLACES),
  corner: between('corner', 0, CORNER_MAX),
  labelFill: paint,
  labelStroke: paint,
  labelColor: solidPaint,
  labelFont: words('labelFont', FONTS),
  labelSize: between('labelSize', FONT_SIZE_MIN, FONT_SIZE_MAX),
  pattern: words('pattern', PATTERNS),
  patternColor: paint,
  patternSize: between('patternSize', PATTERN_SIZE_MIN, PATTERN_SIZE_MAX),
  patternMotion: words('patternMotion', BACK_MOTIONS),
  aura: paint,
  auraTo: paint,
  auraMotion: words('auraMotion', BACK_MOTIONS),
  pad: between('pad', 0, PAGE_PAD_MAX),
  accent: solidPaint,
  surface: paint,
  series: (v) => (Array.isArray(v) && v.length > 0 && v.length <= SERIES_COLORS_MAX && v.every((color) => solidPaint(color) === undefined) ? undefined : lookTexts().series(SERIES_COLORS_MAX)),
};
const ALL_KEYS: readonly string[] = Object.keys(VALUES);
const SHAPE_KEYS: readonly string[] = [...new Set([...ROLE_KEYS.shape, ...ROLE_KEYS.arrow])];

export const lookKeys = (role: DressRole): readonly string[] => ROLE_KEYS[role];

/** The role of the connections of a diagram type. */
export const edgeRole = (kind: string): LookRole => (kind === 'er' || kind === 'class' ? 'relation' : 'edge');

export function selectorKeys(selector: string, kind: string): readonly string[] {
  if (selector.startsWith('.')) return ALL_KEYS;
  if (selector === 'node' || selector === 'zone' || selector === 'page') return ROLE_KEYS[selector];
  if (selector === 'edge') return ROLE_KEYS[edgeRole(kind)];
  return selector === 'shape' ? SHAPE_KEYS : [];
}

export const isLookKey = (key: string): boolean => Object.hasOwn(VALUES, key);

export const unknownProperty = (key: string): string => lookTexts().unknownProperty(key, suggest(key, ALL_KEYS));

/** What is wrong with a property of a style and its value, or undefined. */
export const valueProblem = (key: string, value: unknown): string | undefined => (isLookKey(key) ? VALUES[key]?.(value) : unknownProperty(key));

/** The same as a yes or no: the message for a name that is not a property looks for the most similar one, which is slow. */
export const isLookValue = (key: string, value: unknown): boolean => isLookKey(key) && valueProblem(key, value) === undefined;

/** The roles that an animation moves as a box, and not along a line. */
const BOXES: ReadonlySet<DressRole> = new Set(['node', 'shape', 'piece', 'zone']);

/** Whether an element takes this value: `fill` is a colour in a box, and whether it is filled in a free shape; the movements of a line are not for them. */
export function takesLook(role: DressRole, key: string, value: unknown): boolean {
  if (!ROLE_KEYS[role].includes(key)) return false;
  if (key === 'fill') return (typeof value === 'boolean') === (role === 'shape');
  return key !== 'motion' || !BOXES.has(role) || isBoxMotion(value);
}
