/** Straight alpha, every channel from 0 to 1, in sRGB as it is written. */
export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

export const CLEAR: Rgba = { r: 0, g: 0, b: 0, a: 0 };
export const WHITE: Rgba = { r: 1, g: 1, b: 1, a: 1 };
export const BLACK: Rgba = { r: 0, g: 0, b: 0, a: 1 };

const NAMED: Record<string, string> = { white: '#ffffff', black: '#000000', red: '#ff0000', green: '#008000', blue: '#0000ff', gray: '#808080', grey: '#808080', silver: '#c0c0c0', orange: '#ffa500', yellow: '#ffff00' };

const clamp = (v: number): number => Math.min(1, Math.max(0, v));

function fromHex(hex: string): Rgba | undefined {
  const full = hex.length <= 5 ? [...hex.slice(1)].map((c) => c + c).join('') : hex.slice(1);
  if (!/^(?:[\da-f]{6}|[\da-f]{8})$/i.test(full)) return undefined;
  const at = (i: number): number => parseInt(full.slice(i, i + 2), 16) / 255;
  return { r: at(0), g: at(2), b: at(4), a: full.length === 8 ? at(6) : 1 };
}

const share = (text: string): number => (text.endsWith('%') ? parseFloat(text) / 100 : parseFloat(text));

function fromHsl(h: number, s: number, l: number, a: number): Rgba {
  const f = (n: number): number => {
    const k = (n + h / 30) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return { r: f(0), g: f(8), b: f(4), a };
}

/** Splits at the commas that are not inside brackets. */
export function argumentsOf(text: string): string[] {
  const out: string[] = [];
  let [depth, from] = [0, 0];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')') depth--;
    else if (text[i] === ',' && depth === 0) {
      out.push(text.slice(from, i).trim());
      from = i + 1;
    }
  }
  out.push(text.slice(from).trim());
  return out;
}

/** A colour of CSS; `undefined` for one that this does not know, which is not the same as no colour. */
export function readColor(text: string): Rgba | undefined {
  const written = text.trim().toLowerCase();
  if (written === 'none' || written === 'transparent') return CLEAR;
  if (written.startsWith('#')) return fromHex(written);
  if (NAMED[written]) return fromHex(NAMED[written]);
  const [, name = '', inside = ''] = /^([\w-]+)\((.*)\)$/s.exec(written) ?? [];
  if (name === 'color-mix') {
    const [space = '', one = '', two = ''] = argumentsOf(inside);
    if (!/^in srgb$/.test(space)) return undefined;
    const part = (side: string): { color: Rgba | undefined; amount: number | undefined } => {
      const amount = /\s([\d.]+)%$/.exec(side)?.[1];
      return { color: readColor(side.replace(/\s[\d.]+%$/, '')), amount: amount === undefined ? undefined : Number(amount) / 100 };
    };
    const [a, b] = [part(one), part(two)];
    if (!a.color || !b.color) return undefined;
    const first = a.amount ?? (b.amount === undefined ? 0.5 : 1 - b.amount);
    const second = b.amount ?? 1 - first;
    const total = first + second;
    if (total === 0) return undefined;
    const [p, q] = [first / total, second / total];
    const alpha = a.color.a * p + b.color.a * q;
    const [x, y] = [a.color, b.color];
    const channel = (k: 'r' | 'g' | 'b'): number => (alpha === 0 ? 0 : (x[k] * x.a * p + y[k] * y.a * q) / alpha);
    return { r: channel('r'), g: channel('g'), b: channel('b'), a: alpha * Math.min(1, total) };
  }
  // A browser gives the result of a `color-mix` like this.
  if (name === 'color' && inside.startsWith('srgb ')) {
    const [r = 0, g = 0, b = 0, a = 1] = inside.slice(5).split(/[\s/]+/).filter(Boolean).map((v) => (v === 'none' ? 0 : share(v)));
    return { r: clamp(r), g: clamp(g), b: clamp(b), a: clamp(a) };
  }
  const parts = inside.split(/[\s,/]+/).filter(Boolean);
  if (parts.length < 3) return undefined;
  const alpha = parts[3] === undefined ? 1 : clamp(share(parts[3]));
  if (name === 'rgb' || name === 'rgba') {
    const [r = 0, g = 0, b = 0] = parts.map((v) => (v.endsWith('%') ? share(v) : parseFloat(v) / 255));
    return { r: clamp(r), g: clamp(g), b: clamp(b), a: alpha };
  }
  if (name === 'hsl' || name === 'hsla') return fromHsl(parseFloat(parts[0] ?? '0'), share(parts[1] ?? '0'), share(parts[2] ?? '0'), alpha);
  return undefined;
}

export const faded = (c: Rgba, by: number): Rgba => ({ ...c, a: c.a * by });

/** One colour over another one. */
export function over(top: Rgba, under: Rgba): Rgba {
  const a = top.a + under.a * (1 - top.a);
  if (a === 0) return CLEAR;
  const channel = (k: 'r' | 'g' | 'b'): number => (top[k] * top.a + under[k] * under.a * (1 - top.a)) / a;
  return { r: channel('r'), g: channel('g'), b: channel('b'), a };
}

export const toLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const luminance = ({ r, g, b }: Rgba): number => 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);

/** The contrast of WCAG between two opaque colours. */
export function contrast(a: Rgba, b: Rgba): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

export interface Oklab {
  L: number;
  a: number;
  b: number;
}

export function oklab(c: Rgba): Oklab {
  const [r, g, b] = [toLinear(c.r), toLinear(c.g), toLinear(c.b)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return { L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s };
}

export const colorGap = (x: Rgba, y: Rgba): number => {
  const [p, q] = [oklab(x), oklab(y)];
  return Math.hypot(p.L - q.L, p.a - q.a, p.b - q.b);
};

const byte = (v: number): number => Math.round(clamp(v) * 255);
export const hexOf = ({ r, g, b }: Rgba): string => `#${[r, g, b].map((v) => byte(v).toString(16).padStart(2, '0')).join('')}`;
/** As a screen of 8 bits shows it. */
export const quantized = ({ r, g, b, a }: Rgba): Rgba => ({ r: byte(r) / 255, g: byte(g) / 255, b: byte(b) / 255, a });

/** The nearest colour to this one, by its lightness, that has this contrast on all the grounds; missing when there is none. */
export function readableOn(color: Rgba, grounds: readonly Rgba[], least: number): Rgba | undefined {
  const passes = (c: Rgba): boolean => grounds.every((ground) => contrast(quantized(c), ground) >= least);
  if (passes(color)) return quantized({ ...color, a: 1 });
  const found = [BLACK, WHITE].flatMap((end) => {
    const at = (t: number): Rgba => ({ r: color.r + (end.r - color.r) * t, g: color.g + (end.g - color.g) * t, b: color.b + (end.b - color.b) * t, a: 1 });
    if (!passes(end)) return [];
    let [lo, hi] = [0, 1];
    for (let i = 0; i < 24; i++) {
      const t = (lo + hi) / 2;
      if (passes(at(t))) hi = t;
      else lo = t;
    }
    return [quantized(at(hi))];
  });
  return found.sort((a, b) => colorGap(a, color) - colorGap(b, color))[0];
}
