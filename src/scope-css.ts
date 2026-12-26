import { TEXT_RESET, headAndBlock, rulesOf, selectorsOf } from './css-text.ts';

/** Any drawing of Oak, with no more weight than `svg`. */
export const ANY_DRAWING = 'svg:where([data-oak])';

/** Parts of the engine's stylesheet that dress its HTML pages: an SVG has no use for them. */
const PAGE_ONLY = /^(?:\*|(?!svg\b)[a-z]|\.(?:page-header|kicker|lead|legend|note|diagram|mono)\b)/;

export const LESS_MOTION = '(prefers-reduced-motion: reduce)';

/** A drawing that shows its steps one by one, without movement: its animations are held, each one at its place. */
export const HELD = 'data-oak-held';
const NOT_HELD = `svg[data-oak]:not([${HELD}])`;

/** Stronger than the rules that move something: some of the engine's do not stop for people who ask for less motion. */
const STILL = `@media ${LESS_MOTION}{${NOT_HELD},${NOT_HELD} *{animation:none!important}}`;

function scoped(selector: string): string {
  if (selector === ':root') return ANY_DRAWING;
  return selector.replace(/^svg(?![\w-])/, ANY_DRAWING);
}

/** The marks that the engine looks for to leave out the rules that a drawing does not use. */
const MARKS = /^(?:\/\*[^*]*\*\/\s*)+/;

function scopedRule(rule: string): string {
  if (rule.startsWith('@')) return rule.startsWith('@page') ? '' : rule;
  const [head, block] = headAndBlock(rule);
  const selectors = selectorsOf(head).filter((selector) => !PAGE_ONLY.test(selector));
  return selectors.length === 0 ? '' : `${selectors.map(scoped).join(',')}${block}`;
}

/** The engine's stylesheet for an SVG that may live inside a page: it only reaches Oak drawings and never the page around them. */
export function scopedCss(css: string): string {
  const rules = rulesOf(css).flatMap((rule) => {
    const [marks = ''] = MARKS.exec(rule) ?? [];
    return [marks.trim(), scopedRule(rule.slice(marks.length))].filter(Boolean);
  });
  return [`${ANY_DRAWING}{${TEXT_RESET}font:medium "Lato","Segoe UI",Arial,sans-serif}`, ...rules, STILL].join('\n');
}

/** Styles for a shadow root, where `:root` matches nothing. */
export const rootToHost = (css: string): string => css.replace(/:root((?:\.[\w-]+|:not\([^()]*\))*)/g, (_whole, only: string) => (only ? `:host(${only})` : ':host'));

/** The same stylesheet for the shadow root of a viewer. */
export const hostCss = (css: string): string => `${rootToHost(css)}\n${STILL}`;
