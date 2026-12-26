import { headAndBlock, rulesOf, selectorsOf } from './css-text.ts';
import { ANY_DRAWING } from './scope-css.ts';

const STYLE = /<style>([\s\S]*?)<\/style>/g;
const STYLE_OR_TAG = new RegExp(`${STYLE.source}|<[a-z][^<>]*>`, 'gi');
const ID = /\sid="([^"]+)"/g;
const ID_OR_LINK = /(\sid="|url\(#|href="#)([^")]+)/g;

function hashOf(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return (hash >>> 0).toString(36);
}

const timesDrawn = new Map<string, number>();

/**
 * The same drawing gives the same mark, so that a server always writes the same. A page can show a drawing twice, and
 * then the second one needs its own: if both share their names and the first one is hidden, the other loses its arrow
 * heads and its shadows.
 */
function markOf(svg: string): string {
  const hash = hashOf(svg);
  if (typeof document === 'undefined') return hash;
  const times = (timesDrawn.get(hash) ?? 0) + 1;
  timesDrawn.set(hash, times);
  return times === 1 ? hash : `${hash}_${times}`;
}

/** The animations of the styles that move the drawing: a rule of one can play an animation of another. */
function namesIn(svg: string): Set<string> {
  const [, ...moving] = [...svg.matchAll(STYLE)].map(([, css = '']) => css);
  return new Set(moving.flatMap((css) => [...css.matchAll(/@keyframes ([\w-]+)/g)].map(([, name = '']) => name)));
}

/** Makes the rules that move the drawing reach only the SVG with this mark. */
function ownRules(css: string, names: ReadonlySet<string>, mark: string): string {
  const inside = `:where([data-oak-mark="${mark}"],[data-oak-mark="${mark}"] *)`;
  const renamed = (text: string): string => text.replace(/[\w-]+/g, (word) => (names.has(word) ? `${word}-${mark}` : word));
  const own = (text: string): string =>
    rulesOf(text)
      .map((rule) => {
        const [head, block] = headAndBlock(rule);
        if (head.startsWith('@keyframes')) return renamed(head) + block;
        if (head.startsWith('@')) return `${head}{${own(block.slice(1, -1))}}`;
        return selectorsOf(head).map((selector) => selector.replace(/(::[\w-]+)?$/, `${inside}$1`)).join(',') + renamed(block);
      })
      .join('');
  return own(css);
}

/**
 * An SVG that can share a page with others. The names and the styles inside an SVG count for the whole page, so each
 * drawing gets its own. The first style is the theme; those that follow it move the drawing.
 */
export function standalone(svg: string): string {
  const mark = markOf(svg);
  const names = namesIn(svg);
  const ids = new Set([...svg.matchAll(ID)].map(([, id]) => id));
  const own = (id: string): string => (ids.has(id) ? `${id}-${mark}` : id);
  let isTheme = true;
  return svg
    .replace(STYLE_OR_TAG, (whole, css: string | undefined) => {
      if (css === undefined) return whole.replace(ID_OR_LINK, (_link, lead: string, id: string) => lead + own(id));
      const rules = isTheme ? css.replaceAll(ANY_DRAWING, `svg:where([data-oak-mark="${mark}"])`) : ownRules(css, names, mark);
      isTheme = false;
      return `<style>${rules.replace(/#([\w-]+)/g, (_name, id: string) => `#${own(id)}`)}</style>`;
    })
    .replace('<svg', `<svg data-oak-mark="${mark}"`);
}
