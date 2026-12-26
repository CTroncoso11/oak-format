import { cssHex } from '../css-colors.js';

/*
 * The closed lists of an own icon: its elements, their attributes and what each attribute can say. Each value is written
 * again from what was understood of it, so nothing goes out only because nobody refused it.
 */

/** Gives the value to write, or undefined to leave the attribute out. */
export type Clean = (value: string, gradients: ReadonlyMap<string, string>) => string | undefined;

/** The biggest number of an icon, on both sides of zero. */
export const NUMBER_MAX = 1e6;

const NUMBER = String.raw`[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?`;
const NUMBERS = new RegExp(NUMBER, 'g');
const LENGTH = new RegExp(`^(${NUMBER})(px|%)?$`);
const SEPARATORS = /^[\s,]*$/;

const inRange = (n: number): boolean => Math.abs(n) <= NUMBER_MAX;

/** The numbers of a list, or undefined when it has something else or a number out of range. */
export function numbersOf(value: string): number[] | undefined {
  const numbers = (value.match(NUMBERS) ?? []).map(Number);
  return SEPARATORS.test(value.replace(NUMBERS, '')) && numbers.every(inRange) ? numbers : undefined;
}

const SIZES = new RegExp(`(${NUMBER})(%?)`, 'g');

/** The numbers of a value that is already written; a percentage is a part of `side`. */
export const sizesIn = (value: string, side: number): number[] => [...value.matchAll(SIZES)].map(([, n, percent]) => (percent ? (Number(n) / 100) * side : Number(n)));

const oneOf =
  (...words: readonly string[]): Clean =>
  (value) =>
    words.find((word) => word === value.trim());

const length =
  (min = -NUMBER_MAX): Clean =>
  (value) => {
    const [, written, unit] = LENGTH.exec(value.trim()) ?? [];
    const n = Number(written ?? NaN);
    return inRange(n) && n >= min ? `${n}${unit === '%' ? '%' : ''}` : undefined;
  };

/** A part of one, as a number or as a percentage. */
const share: Clean = (value) => {
  const [, written, unit] = LENGTH.exec(value.trim()) ?? [];
  const n = Number(written ?? NaN) / (unit === '%' ? 100 : 1);
  return unit === 'px' || !Number.isFinite(n) ? undefined : String(Math.min(1, Math.max(0, n)));
};

const WAY = /^[Mm][MmZzLlHhVvCcSsQqTtAaeE\d\s,.+-]*$/;
const way: Clean = (value) => {
  const text = value.trim();
  return WAY.test(text) && (text.match(NUMBERS) ?? []).every((n) => inRange(Number(n))) ? text.replace(/\s+/g, ' ') : undefined;
};

const points: Clean = (value) => {
  const numbers = numbersOf(value);
  return numbers && numbers.length >= 4 ? numbers.join(' ') : undefined;
};

const dashes: Clean = (value) => {
  if (value.trim() === 'none') return 'none';
  const numbers = numbersOf(value);
  if (!numbers || numbers.length === 0 || numbers.some((n) => n < 0)) return undefined;
  return numbers.some((n) => n > 0) ? numbers.join(' ') : 'none';
};

/** How many numbers each function takes. */
const FUNCTIONS: Readonly<Record<string, readonly number[]>> = { matrix: [6], translate: [1, 2], scale: [1, 2], rotate: [1, 3], skewX: [1], skewY: [1] };
const FUNCTION = /([a-zA-Z]+)\s*\(([^()]*)\)[\s,]*/y;

const transform: Clean = (value) => {
  const text = value.trim();
  const out: string[] = [];
  FUNCTION.lastIndex = 0;
  for (let at = 0; at < text.length; at = FUNCTION.lastIndex) {
    const [, name = '', inside = ''] = FUNCTION.exec(text) ?? [];
    const numbers = numbersOf(inside);
    if (!numbers || !Object.hasOwn(FUNCTIONS, name) || !FUNCTIONS[name]?.includes(numbers.length)) return undefined;
    out.push(`${name}(${numbers.join(' ')})`);
  }
  return out.length > 0 ? out.join(' ') : undefined;
};

const SEE_THROUGH_HEX = /^#(?:[0-9a-f]{4}|[0-9a-f]{8})$/;

const color: Clean = (value) => {
  const text = value.trim().toLowerCase();
  if (text === 'currentcolor') return 'currentColor';
  return SEE_THROUGH_HEX.test(text) ? text : cssHex(text);
};

const GRADIENT_REF = /^url\(\s*(["']?)#([^\s"'()]+)\1\s*\)$/;

/** A gradient that the icon does not have is seen as no paint, as in a browser. */
const paint: Clean = (value, gradients) => {
  const text = value.trim();
  if (text === 'none' || text === 'transparent') return 'none';
  const ref = GRADIENT_REF.exec(text)?.[2];
  if (ref === undefined) return color(text, gradients);
  const id = gradients.get(ref);
  return id === undefined ? 'none' : `url(#${id})`;
};

type Attributes = Readonly<Record<string, Clean>>;

/** What a figure, a group and the root say of how they are painted. A `style` can say it too. */
export const PAINT: Attributes = {
  fill: paint,
  stroke: paint,
  opacity: share,
  'fill-opacity': share,
  'stroke-opacity': share,
  'stroke-width': length(0),
  'stroke-linecap': oneOf('butt', 'round', 'square'),
  'stroke-linejoin': oneOf('miter', 'round', 'bevel'),
  'stroke-miterlimit': length(0),
  'stroke-dasharray': dashes,
  'fill-rule': oneOf('nonzero', 'evenodd'),
};
/** Whether an attribute says how a figure is painted or turned, and not where its line goes. */
export const isPaint = (name: string): boolean => name === 'transform' || Object.hasOwn(PAINT, name);

const STOP_PAINT: Attributes = { 'stop-color': color, 'stop-opacity': share };
const GRADIENT: Attributes = {
  gradientTransform: transform,
  gradientUnits: oneOf('userSpaceOnUse', 'objectBoundingBox'),
  spreadMethod: oneOf('pad', 'reflect', 'repeat'),
};

const place = length();
const size = length(0);

export interface Kind {
  attrs: Attributes;
  /** Those that a `style` can say too. */
  styled: Attributes;
  children: readonly string[];
  /** Without one of them there is nothing to draw. */
  needs?: readonly string[];
}

const figure = (attrs: Attributes, needs: readonly string[] = []): Kind => ({ attrs: { ...attrs, transform, ...PAINT }, styled: PAINT, children: [], needs });

const FIGURES = {
  path: figure({ d: way }, ['d']),
  rect: figure({ x: place, y: place, width: size, height: size, rx: size, ry: size }, ['width', 'height']),
  circle: figure({ cx: place, cy: place, r: size }, ['r']),
  ellipse: figure({ cx: place, cy: place, rx: size, ry: size }, ['rx', 'ry']),
  line: figure({ x1: place, y1: place, x2: place, y2: place }),
  polyline: figure({ points }, ['points']),
  polygon: figure({ points }, ['points']),
};
export const isFigure = (name: string): boolean => Object.hasOwn(FIGURES, name);

const GRADIENTS = ['linearGradient', 'radialGradient'];
const INSIDE = ['g', 'defs', ...GRADIENTS, ...Object.keys(FIGURES)];

const KINDS: Readonly<Record<string, Kind>> = {
  ...FIGURES,
  g: { attrs: { transform, ...PAINT }, styled: PAINT, children: INSIDE },
  defs: { attrs: {}, styled: {}, children: GRADIENTS },
  linearGradient: { attrs: { ...GRADIENT, x1: place, y1: place, x2: place, y2: place }, styled: {}, children: ['stop'] },
  radialGradient: { attrs: { ...GRADIENT, cx: place, cy: place, r: size, fx: place, fy: place }, styled: {}, children: ['stop'] },
  stop: { attrs: { offset: share, ...STOP_PAINT }, styled: STOP_PAINT, children: [] },
};

/** The root: only its paint goes to the icon, and its size apart. */
export const ROOT: Kind = { attrs: PAINT, styled: PAINT, children: INSIDE };

export const isGradient = (name: string): boolean => GRADIENTS.includes(name);
export const kindOf = (name: string): Kind | undefined => (Object.hasOwn(KINDS, name) ? KINDS[name] : undefined);
