/* Two drawings in one page would share the rules and the names of each other: what a page of several plays has the mark of its page. */

/** The end of the string that starts at `from`, in CSS. */
function closing(css: string, from: number): number {
  const quote = css[from];
  let i = from + 1;
  while (i < css.length && css[i] !== quote) i += css[i] === '\\' ? 2 : 1;
  return i;
}

/** Where the next `stops` character outside of strings and parentheses is, or the end. */
function next(css: string, from: number, stops: string): number {
  let depth = 0;
  for (let i = from; i < css.length; i++) {
    const c = css[i] ?? '';
    if (c === '\\') i++;
    else if (c === '"' || c === "'") i = closing(css, i);
    else if (depth === 0 && stops.includes(c)) return i;
    else if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
  }
  return css.length;
}

/** The end of the block that opens at `from`. */
function blockEnd(css: string, from: number): number {
  let depth = 0;
  for (let i = from; i < css.length; i++) {
    i = next(css, i, '{}');
    if (css[i] === '{') depth++;
    else if (--depth === 0) return i;
  }
  return css.length;
}

function splitSelectors(list: string): string[] {
  const out: string[] = [];
  for (let at = 0; at < list.length; ) {
    const end = next(list, at, ',');
    out.push(list.slice(at, end));
    at = end + 1;
  }
  return out;
}

/** A class that the root of the drawing has goes on that same element. */
const ON_ROOT = /^\.oak-pulse\b/;
/** What the page as a whole says stays as it is. */
const OF_PAGE = /^(?::root|\.oak-animated\b)/;

const under = (selector: string, scope: string): string => (OF_PAGE.test(selector) ? selector : ON_ROOT.test(selector) ? `.${scope}${selector}` : `.${scope} ${selector}`);

const prefixed = (css: string, scope: string): string => {
  let out = '';
  for (let at = 0; at < css.length; ) {
    const open = next(css, at, '{');
    if (open >= css.length) return out + css.slice(at);
    const end = blockEnd(css, open);
    const head = css.slice(at, open);
    const body = css.slice(open + 1, end);
    if (head.startsWith('@media')) out += `${head}{${prefixed(body, scope)}}`;
    else if (head.startsWith('@')) out += css.slice(at, end + 1);
    else out += `${splitSelectors(head).map((selector) => under(selector.trim(), scope)).join(',')}{${body}}`;
    at = end + 1;
  }
  return out;
};

/** The names of the `@keyframes` of the presets start like this. */
const PRESET_NAME = /\boakm-/g;
export const scopedNames = (css: string, scope: string): string => css.replace(PRESET_NAME, `oakm-${scope}-`);

/** Rules that only reach the drawing whose root has the class `scope`. */
export const scopedCss = (css: string, scope: string): string => prefixed(scopedNames(css, scope), scope);
