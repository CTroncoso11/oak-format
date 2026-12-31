const NARROW = new Set([...'iljtfrI.,;:!|\'"()[]{} ']);
const WIDE = new Set([...'mwMW@%']);
const UPPER_WIDE = new Set([...'ABCDEFGHKNOQRSUVXYZ&']);

export interface TextStyle {
  size: number;
  weight?: number;
  mono?: boolean;
  letterSpacing?: number;
  upper?: boolean;
}

function charWidth(ch: string): number {
  if (ch === ' ') return 0.26;
  if (NARROW.has(ch)) return 0.3;
  if (WIDE.has(ch)) return 0.82;
  if (UPPER_WIDE.has(ch)) return 0.66;
  if (ch >= 'A' && ch <= 'Z') return 0.6;
  if (ch >= '0' && ch <= '9') return 0.56;
  if (/[←-⇿·•]/.test(ch)) return 0.6;
  return 0.51;
}

export function measure(text: string, style: TextStyle): number {
  const s = style.upper ? text.toUpperCase() : text;
  if (style.mono) return s.length * style.size * 0.6;
  const boldFactor = (style.weight ?? 400) >= 600 ? 1.06 : 1;
  let em = 0;
  for (const ch of s) em += charWidth(ch);
  return em * style.size * boldFactor + s.length * (style.letterSpacing ?? 0) * style.size;
}

export function wrap(text: string, maxWidth: number, style: TextStyle): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    const words = para.split(/\s+/).filter(Boolean);
    let line = '';
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (line && measure(next, style) > maxWidth) {
        out.push(line);
        line = w;
      } else {
        line = next;
      }
    }
    out.push(line);
  }
  return out;
}

export const snap = (v: number, grid = 10): number => Math.ceil(v / grid) * grid;

/** The text, cut with `…` when it is wider than `max`. */
export function ellipsize(value: string, max: number, style: TextStyle): string {
  if (measure(value, style) <= max) return value;
  return `${value.slice(0, longestThat(value.length, (n) => measure(`${value.slice(0, n)}…`, style) <= max)).trimEnd()}…`;
}

/**
 * The most letters, from 1 up to `most`, that pass `fits`, which has to refuse any cut longer than one it refuses. It doubles
 * before it halves, so a very long text costs what its short cut costs.
 */
export function longestThat(most: number, fits: (letters: number) => boolean): number {
  let low = 1;
  let high = 2;
  while (high <= most && fits(high)) {
    low = high;
    high *= 2;
  }
  high = Math.min(high, most + 1);
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (fits(middle)) low = middle;
    else high = middle;
  }
  return low;
}
