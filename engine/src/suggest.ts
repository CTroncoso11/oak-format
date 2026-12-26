import { dslTexts } from './i18n/dsl.js';

/** The farthest a name can be to suggest it is one less. */
const TOO_FAR = 3;

/** How many letters change from `a` to `b`, or `max` when they are that many or more: it only looks at the cells that can be under it. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) >= max) return max;
  const row = Array.from({ length: b.length + 1 }, (_, i) => Math.min(i, max));
  for (let i = 1; i <= a.length; i++) {
    const from = Math.max(1, i - max + 1);
    let prev = row[from - 1] ?? max;
    let least = from === 1 ? Math.min(i, max) : max;
    row[from - 1] = least;
    for (let j = from; j <= Math.min(b.length, i + max - 1); j++) {
      const cur = row[j] ?? max;
      const next = Math.min(cur + 1, (row[j - 1] ?? max) + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      row[j] = next;
      least = Math.min(least, next);
      prev = cur;
    }
    if (least >= max) return max;
  }
  return Math.min(row[b.length] ?? max, max);
}

export function suggest(word: string, options: Iterable<string>): string {
  const typed = word.toLowerCase();
  let best: string | undefined;
  let bestD = TOO_FAR;
  for (const o of options) {
    const d = distance(typed, o.toLowerCase(), bestD);
    if (d < bestD) {
      best = o;
      bestD = d;
    }
  }
  return best ? dslTexts().didYouMean(best) : '';
}
