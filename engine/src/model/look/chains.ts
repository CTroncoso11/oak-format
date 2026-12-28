/* Styles based on others. Each style is looked at once, so a file made to be slow is not. */

export interface WrongChain<T> {
  kind: 'cycle' | 'deep';
  /** From the style that has the problem to its last base; a cycle ends where it starts. */
  items: T[];
}

/** A chain is not followed further: whoever goes this deep is already wrong. */
const LOOK_AHEAD = 60;

/** The chains that never end, each one once and from its first name, and those with more than `max` styles. */
export function wrongChains<T>(items: readonly T[], basesOf: (item: T) => readonly T[], nameOf: (item: T) => string, max: number): Map<T, WrongChain<T>> {
  const wrong = new Map<T, WrongChain<T>>();
  const longest = new Map<T, T[]>();
  const open: T[] = [];
  const addCycle = (cycle: readonly T[]): void => {
    const first = cycle.reduce((least, item) => (nameOf(item) < nameOf(least) ? item : least));
    const at = cycle.indexOf(first);
    wrong.set(first, { kind: 'cycle', items: [...cycle.slice(at), ...cycle.slice(0, at), first] });
  };
  const chainOf = (item: T): T[] => {
    const known = longest.get(item);
    if (known) return known;
    if (open.length >= LOOK_AHEAD) return [item];
    open.push(item);
    let under: T[] = [];
    for (const base of basesOf(item)) {
      const from = open.indexOf(base);
      const chain = from < 0 ? chainOf(base) : [];
      if (from >= 0) addCycle(open.slice(from));
      if (chain.length > under.length) under = chain;
    }
    open.pop();
    const chain = [item, ...under].slice(0, max + 1);
    longest.set(item, chain);
    return chain;
  };
  for (const item of items) {
    const chain = chainOf(item);
    if (chain.length > max && !wrong.has(item)) wrong.set(item, { kind: 'deep', items: chain });
  }
  return wrong;
}

function listIn<T>(lists: Map<T, T[]>, item: T): T[] {
  const list = lists.get(item) ?? [];
  lists.set(item, list);
  return list;
}

/** The ones of `items` without those that lead to nothing else of them. */
function withoutEnds<T>(items: ReadonlySet<T>, nextOf: (item: T) => Iterable<T>): Set<T> {
  const left = new Map<T, number>();
  const before = new Map<T, T[]>();
  for (const item of items) {
    const next = [...new Set(nextOf(item))].filter((one) => items.has(one));
    left.set(item, next.length);
    for (const one of next) listIn(before, one).push(item);
  }
  const ends = [...items].filter((item) => left.get(item) === 0);
  for (const end of ends) {
    for (const item of before.get(end) ?? []) {
      const count = (left.get(item) ?? 0) - 1;
      left.set(item, count);
      if (count === 0) ends.push(item);
    }
  }
  const gone = new Set(ends);
  return new Set([...items].filter((item) => !gone.has(item)));
}

/** The styles that stand on themselves through others, and those between two rings. */
export function ringsIn<T>(items: readonly T[], basesOf: (item: T) => readonly T[]): ReadonlySet<T> {
  const upwards = withoutEnds(new Set(items), basesOf);
  const users = new Map<T, T[]>();
  for (const item of upwards) for (const base of basesOf(item)) listIn(users, base).push(item);
  return withoutEnds(upwards, (item) => users.get(item) ?? []);
}
