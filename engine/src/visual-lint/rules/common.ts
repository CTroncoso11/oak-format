/* What the rules share: from where a person sees a thing, and how the odd one of a group is found. */

/** Under this opacity a thing is a ghost that nobody is asked to read. */
export const GHOST = 0.3;
/** The least area and the least length that a person sees, in pixels. */
export const SEEN = 0.5;
/** Three standard deviations, from the median of the distances to the median: farther than this a value is the odd one. */
export const ODD = 3 * 1.4826;

export const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const at = sorted.length >> 1;
  return sorted.length % 2 === 1 ? (sorted[at] ?? 0) : ((sorted[at - 1] ?? 0) + (sorted[at] ?? 0)) / 2;
};

/** The items of each key, in the order of the keys. */
export function grouped<T>(items: readonly T[], keyOf: (item: T) => string): [string, T[]][] {
  const out = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const list = out.get(key);
    if (list) list.push(item);
    else out.set(key, [item]);
  }
  return [...out].sort(([a], [b]) => (a < b ? -1 : 1));
}
