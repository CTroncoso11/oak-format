/** Puts `value` at the end of the list of `key`, which it starts when there is none. */
export function addTo<K>(lists: Map<K, number[]>, key: K, value: number): void {
  const list = lists.get(key);
  if (list) list.push(value);
  else lists.set(key, [value]);
}
