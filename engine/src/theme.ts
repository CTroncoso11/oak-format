import { platform } from './platform/index.js';

export const FONT_LINKS =
  '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>' +
  '<link href="https://fonts.googleapis.com/css2?family=Lato:wght@400;700;900&display=swap" rel="stylesheet">';

export const EXPORT_THEMES = ['light', 'dark', 'print'] as const;
export type ExportTheme = (typeof EXPORT_THEMES)[number];
export const EXPORT_BACKGROUNDS = ['solid', 'transparent'] as const;
export type ExportBackground = (typeof EXPORT_BACKGROUNDS)[number];

/** How an export looks: theme.css applies each choice through a class on the root (html, or svg when standalone). */
export interface Look {
  theme?: ExportTheme;
  background?: ExportBackground;
  /** Edges get the dash-flow animation (still under prefers-reduced-motion). */
  animated?: boolean;
}

export function lookClasses(look: Look): string[] {
  const out: string[] = [];
  if (look.theme && look.theme !== 'light') out.push(`oak-theme-${look.theme}`);
  if (look.background === 'transparent') out.push('oak-bg-transparent');
  if (look.animated) out.push('oak-animated');
  return out;
}

const HTML_OPEN = '<html lang="es">';

/** Applies a look to a page built by htmlDoc. */
export function lookHtml(html: string, look: Look): string {
  const classes = lookClasses(look);
  return classes.length === 0 ? html : html.replace(HTML_OPEN, `<html lang="es" class="${classes.join(' ')}">`);
}

/** The CSS and symbol defs of the default look. */
export function theme(): { css: string; defs: string } {
  return platform.theme();
}

/** What a drawing has when it uses the rules of theme.css between `<block>:start` and `<block>:end`. */
const IDLE_BLOCKS: Record<string, RegExp> = {
  look: /\sclass="(?:[^"]*\s)?(?:oak-bw|oak-bd|oak-wide|ew-wide|sh-w-n|sh-wide)[\s"]|\sdata-format="\d/,
  own: /url\(#oak-(?:g|sh)-|var\(--cast|;--nc:|\sclass="(?:[^"]*\s)?(?:sh-dash|el-own)[\s"]/,
  ink: /\sdata-ink="light"/,
  glass: /--nf:rgba\(\d/,
  palette: /var\(--oak-dark/,
  screen: /\sclass="(?:[^"]*\s)?oak-screen-own[\s"]/,
  page: /\sclass="(?:[^"]*\s)?oak-page[\s"]/,
  chart: /\sclass="(?:[^"]*\s)?ch-(?:mark|radar|web|funnel|heat|heat-none|total-line)[\s"]/,
};

/** A file (SVG or HTML) without the rules that only a style, a `format` or an own value needs, when its drawing has none. */
export function withoutIdleRules(file: string): string {
  return Object.entries(IDLE_BLOCKS).reduce((out, [block, mark]) => (mark.test(file) ? out : out.replace(new RegExp(`\\n/\\* ${block}:start[\\s\\S]*?/\\* ${block}:end \\*/`, 'g'), '')), file);
}

export function htmlDoc(opts: { title: string; body: string; bodyClass?: string; extraCss?: string; script?: string }): string {
  const { css, defs } = theme();
  return `<!doctype html>
${HTML_OPEN}<head><meta charset="utf-8"><title>${opts.title}</title>
${FONT_LINKS}
<style>${css}${opts.extraCss ?? ''}</style></head><body class="${opts.bodyClass ?? ''}">${defs}${opts.body}${opts.script ? `<script>${opts.script}</script>` : ''}</body></html>`;
}
