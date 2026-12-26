const OPEN = '({';
const CLOSE = ')}';

/** Where `wanted` is outside parentheses, blocks and quotes, from `start` on; -1 if it is not there. */
function find(text: string, wanted: string, start: number): number {
  let depth = 0;
  let quote = '';
  for (let i = start; i < text.length; i++) {
    const c = text.charAt(i);
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = '';
      continue;
    }
    if (CLOSE.includes(c)) depth--;
    if (c === wanted && depth === 0) return i;
    if (OPEN.includes(c)) depth++;
    if (c === '"' || c === "'") quote = c;
  }
  return -1;
}

function split(text: string, separator: ',' | '}'): string[] {
  const parts: string[] = [];
  let start = 0;
  for (let end = find(text, separator, 0); end !== -1; end = find(text, separator, start)) {
    parts.push(text.slice(start, separator === '}' ? end + 1 : end));
    start = end + 1;
  }
  return [...parts, text.slice(start)].map((part) => part.trim()).filter(Boolean);
}

/** What comes before the block of a rule, and the block with its braces. */
export function headAndBlock(rule: string): [head: string, block: string] {
  const open = find(rule, '{', 0);
  return [rule.slice(0, open), rule.slice(open)];
}

export const rulesOf = (css: string): string[] => split(css, '}');

export const selectorsOf = (head: string): string[] => split(head, ',');

/** Undoes for a drawing every text style that it would take from the page around it. */
export const TEXT_RESET =
  'direction:ltr;writing-mode:horizontal-tb;letter-spacing:normal;word-spacing:normal;text-transform:none;text-align:left;text-indent:0;text-shadow:none;white-space:normal;word-break:normal;overflow-wrap:normal;hyphens:manual;';
