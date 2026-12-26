/** A graph so deep that the stack of ELK in Rust ends. It is JSON text because the stack of JavaScript would end first, when it writes one. */
export function deepGraphText(levels = 2000): string {
  const open = Array.from({ length: levels }, (_, level) => `{"id":"g${level}","children":[`).join('');
  return `{"id":"root","layoutOptions":{"elk.hierarchyHandling":"INCLUDE_CHILDREN"},"children":[${open}{"id":"leaf","width":10,"height":10}${']}'.repeat(levels)}]}`;
}
