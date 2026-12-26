/** The last one that meets it. */
export function lastWhere<T>(list: readonly T[], meets: (item: T) => boolean): T | undefined {
  for (let i = list.length - 1; i >= 0; i--) {
    const item = list[i];
    if (item !== undefined && meets(item)) return item;
  }
  return undefined;
}
