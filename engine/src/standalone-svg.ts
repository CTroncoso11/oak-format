import { lookClasses, theme, withoutIdleRules, type Look } from './theme.js';

function withClasses(attrs: string, classes: readonly string[]): string {
  if (classes.length === 0) return attrs;
  const own = /\sclass="([^"]*)"/.exec(attrs);
  return own ? attrs.replace(own[0], ` class="${[own[1], ...classes].filter(Boolean).join(' ')}"`) : `${attrs} class="${classes.join(' ')}"`;
}

function backdrop(attrs: string): string {
  const box = /\sviewBox="([^"]+)"/.exec(attrs)?.[1]?.trim().split(/[\s,]+/).map(Number);
  if (box?.length !== 4 || box.some((n) => !Number.isFinite(n))) return '<rect class="oak-bg" width="100%" height="100%"/>';
  const [x, y, w, h] = box;
  return `<rect class="oak-bg" x="${x}" y="${y}" width="${w}" height="${h}"/>`;
}

/** A mark without a value (`data-body`), which HTML takes and the XML of an SVG file does not. */
const BARE_MARK = /(<[a-z][\w:-]*(?:\s+[\w:-]+="[^"]*")*\s+data-body)(?=[\s/>])/g;

/** The SVG with the theme inlined, so it renders alone; the look's classes go on the root. */
export function standaloneSvg(svg: string, look: Look): string {
  const t = theme();
  const css = t.css.replace(/@page[^}]*}/g, '');
  const defs = t.defs.replace(/<svg[^>]*>|<\/svg>/g, '');
  const solid = (look.background ?? (look.theme && look.theme !== 'light' ? 'solid' : 'transparent')) === 'solid';
  const file = svg.replace(BARE_MARK, '$1=""').replace(/^<svg([^>]*)>/, (_open, attrs: string) => `<svg${withClasses(attrs, lookClasses(look))}><style>${css}</style>${defs}${solid ? backdrop(attrs) : ''}`);
  return withoutIdleRules(file);
}
