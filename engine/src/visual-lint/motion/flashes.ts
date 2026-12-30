import { luminance, toLinear, type Rgba } from '../color.js';

/*
 * A first look for flashes, with the numbers of WCAG 2.3.1 and without its area: what passes here is not certified, and what does not
 * needs a measure of how much of the view flashes.
 */

export interface Sample {
  t: number;
  color: Rgba;
}

/** A change from one extreme to the next one: when it starts and when it is done. */
export interface Swing {
  from: number;
  to: number;
}

export const FLASHES_MAX = 3;
const SECOND = 1000;
const SWING = 0.1;
/** Between two very light colours a change is not a flash. */
const LIGHT = 0.8;

/** The changes of light between extremes, without the small steps on the way. */
export function lightSwings(series: readonly { t: number; light: number }[]): Swing[] {
  const [first] = series;
  if (!first) return [];
  const swings: Swing[] = [];
  let start = first;
  let peak = first;
  let way = 0;
  const close = (): void => {
    if (way !== 0 && Math.min(start.light, peak.light) < LIGHT) swings.push({ from: start.t, to: peak.t });
  };
  for (const point of series.slice(1)) {
    const step = point.light - peak.light;
    if (way === 0) {
      if (Math.abs(point.light - start.light) >= SWING - 1e-9) {
        way = Math.sign(point.light - start.light);
        peak = point;
      } else start = point;
    } else if (step * way > 0) peak = point;
    else if (Math.abs(step) >= SWING - 1e-9) {
      close();
      // It stays in the extreme until just before it comes back.
      start = lastAt(series, peak.light, point.t) ?? peak;
      peak = point;
      way = -way;
    }
  }
  close();
  return swings;
}

function lastAt(series: readonly { t: number; light: number }[], light: number, before: number): { t: number; light: number } | undefined {
  let found: { t: number; light: number } | undefined;
  for (const point of series) {
    if (point.t > before) break;
    if (Math.abs(point.light - light) < 1e-9 && point.t < before) found = point;
  }
  return found;
}

const linear = ({ r, g, b }: Rgba): [number, number, number] => [toLinear(r), toLinear(g), toLinear(b)];
function isRed(color: Rgba): boolean {
  const [r, g, b] = linear(color);
  return r + g + b > 0 && r / (r + g + b) >= 0.8;
}
/** The place in the diagram of colours of CIE 1976; black has none. */
function hueOf(color: Rgba): [number, number] | undefined {
  const [r, g, b] = linear(color);
  const [x, y, z] = [0.4124 * r + 0.3576 * g + 0.1805 * b, 0.2126 * r + 0.7152 * g + 0.0722 * b, 0.0193 * r + 0.1192 * g + 0.9505 * b];
  const sum = x + 15 * y + 3 * z;
  return sum <= 0 ? undefined : [(4 * x) / sum, (9 * y) / sum];
}

/** The changes to or from a strong red. */
export function redSwings(series: readonly Sample[]): Swing[] {
  const swings: Swing[] = [];
  for (let i = 1; i < series.length; i++) {
    const [a, b] = [series[i - 1], series[i]];
    if (!a || !b || isRed(a.color) === isRed(b.color)) continue;
    const [p, q] = [hueOf(a.color), hueOf(b.color)];
    if (p && q && Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.2) swings.push({ from: a.t, to: b.t });
  }
  return swings;
}

export interface Burst {
  flashes: number;
  from: number;
  to: number;
}

/** The second with the most flashes: a flash is a change and the one that undoes it, and each change is in one flash alone. */
export function worstSecond(swings: readonly Swing[]): Burst {
  let best: Burst = { flashes: 0, from: 0, to: 0 };
  let last = 0;
  swings.forEach((first, i) => {
    while (last < swings.length && (swings[last]?.to ?? 0) - first.from <= SECOND + 1e-6) last++;
    const flashes = Math.floor((last - i) / 2);
    if (flashes > best.flashes) best = { flashes, from: first.from, to: swings[i + 2 * flashes - 1]?.to ?? first.to };
  });
  return best;
}

export function flashesOf(series: readonly Sample[]): Burst & { isRed: boolean } {
  const light = worstSecond(lightSwings(series.map(({ t, color }) => ({ t, light: luminance(color) }))));
  const red = worstSecond(redSwings(series));
  return red.flashes > light.flashes ? { ...red, isRed: true } : { ...light, isRed: false };
}
