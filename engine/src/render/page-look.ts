import { GRADIENT_ANGLE, PATTERN_SIZE } from '../model/limits.js';
import { backAttributes } from '../motion/back.js';
import { OVER_LIGHT } from '../scene/usual-look.js';
import { alphaOf, cssColor, isDark, opaqueHex } from '../specs/color.js';
import type { PageLook } from '../specs/dress.js';
import { grown, pageRect, reframe, roomFor, viewBoxOf, type Frame } from '../svg.js';
import { theme } from '../theme.js';
import type { RenderedDiagram } from '../types.js';
import { r } from './geometry.js';
import { gradientOf } from './gradient.js';
import { paintHex } from './paint.js';
import { FONT_STACK } from './text-style.js';

/* What `style page` draws behind everything, and the tones that it gives to what no style paints. */

/** The page is written in the root of the drawing: the theme of what holds it does not reach it. */
export const PAGE_CLASS = 'oak-page';
const PAGE_LIGHT = 'oak-page-light';
/** An angle of 0 goes to the right in the file and up in CSS. */
const CSS_ANGLE = 90;
/** How strong a light is when its colour does not say it. */
const AURA_OPACITY = 0.34;
/** How far a light goes, in shares of the drawing. */
const AURA_WAY = 0.3;

const mix = (color: string, share: number, other: string): string => `color-mix(in srgb, ${color} ${share}%, ${other})`;

/** A layer of the background with its name and, when it goes along, how far. */
function layerRect(frame: Frame, paint: string, name: 'base' | 'aura' | 'pattern', way?: readonly [across: number, down: number], style = ''): string {
  const goes = way ? `--back-x:${r(way[0])}px;--back-y:${r(way[1])}px;` : '';
  const said = goes + style;
  return pageRect(roomFor(frame, way), paint).replace('/>', ` data-layer="${name}"${said === '' ? '' : ` style="${said}"`}/>`);
}

/** The heads of the lines in the colours of the page: those of the theme are drawn once, in its own. */
const PAGE_HEADS = [
  { name: 'head', key: 'accent', like: 'arr' },
  { name: 'head-open', key: 'accent', like: 'arr-open' },
  { name: 'head-muted', key: 'subColor', like: 'arr-open-muted' },
] as const;

function headsOf(page: PageLook): { vars: string[]; defs: string } {
  const heads = PAGE_HEADS.flatMap(({ name, key, like }) => {
    const color = paintHex(page[key]);
    const drawn = color && new RegExp(`<marker id="${like}"[^]*?</marker>`).exec(theme().defs)?.[0];
    if (!color || !drawn) return [];
    const id = `oak-${name}-${color.slice(1)}`;
    return [{ rule: `--${name}:url(#${id})`, def: drawn.replace(`id="${like}"`, `id="${id}"`).replace(/#[\dA-F]{6}\b/gi, color) }];
  });
  return { vars: heads.map(({ rule }) => rule), defs: heads.length === 0 ? '' : `<defs>${heads.map(({ def }) => def).join('')}</defs>` };
}

/** The variables of the theme that the page changes. */
export function pageVars({ fill, textColor, subColor, stroke, accent, surface, series }: PageLook, type = ''): string[] {
  const [paper, ink, muted, line, main, card] = [fill, textColor, subColor, stroke, accent, surface].map((color) => {
    const hex = paintHex(color);
    return hex && cssColor(hex);
  });
  const isScreens = type === 'wireframe';
  return [
    // The lines and the labels that nobody painted go with the main colour.
    ...(main && !isScreens ? [`--blue:${mix(main, 72, 'var(--ink)')}`, `--blue-text:${mix(main, 72, 'var(--ink)')}`] : []),
    ...(ink ? [`--page-ink:${ink}`] : []),
    ...(muted ? [`--page-muted:${muted}`] : []),
    ...(main ? [`--page-head:${mix(main, 45, '#0B0B0D')}`] : []),
    ...(paper ? [`--paper:${paper}`] : []),
    ...(ink && !isScreens ? [`--ink:${ink}`, `--navy:${ink}`] : []),
    ...(muted && !isScreens ? [`--muted:${muted}`, `--blue:${muted}`, `--blue-text:${muted}`] : []),
    ...(line && !isScreens ? [`--line:${line}`, `--steel:${line}`] : []),
    ...(main ? [`--accent:${main}`, `--brand:${main}`, `--tile:${mix(main, 16, 'transparent')}`] : []),
    ...(main ? ['gcp', 'country', 'store'].flatMap((zone) => [`--zone-${zone}:${mix(main, 6, 'transparent')}`, `--zone-${zone}-line:${mix(main, 45, 'transparent')}`]) : []),
    ...(card && !isScreens ? [`--surface:${card}`, `--white:${card}`, `--soft:${mix(card, 94, 'var(--ink)')}`] : []),
    ...(series ?? []).flatMap((color, i) => {
      const hex = paintHex(color);
      return hex ? [`--s${i}:${hex}`] : [];
    }),
  ];
}

function patternDrawing(pattern: PageLook['pattern'], size: number): string {
  const middle = r(size / 2);
  const arm = r(Math.min(5, size / 5));
  switch (pattern) {
    case 'grid':
      return `<path d="M${size} 0H0V${size}" fill="none" stroke="currentColor"/>`;
    case 'dots':
      return `<circle cx="${middle}" cy="${middle}" r="${r(Math.max(0.8, size / 26))}" fill="currentColor"/>`;
    case 'lines':
      return `<path d="M0 .5H${size}" fill="none" stroke="currentColor"/>`;
    case 'cross':
      return `<path d="M${r(size / 2 - arm)} ${middle}h${arm * 2}M${middle} ${r(size / 2 - arm)}v${arm * 2}" fill="none" stroke="currentColor"/>`;
    case 'diagonal':
      return `<path d="M0 .5H${size}" fill="none" stroke="currentColor"/>`;
    default:
      return '';
  }
}

function patternLayer({ pattern, patternColor, patternSize = PATTERN_SIZE, patternMotion }: PageLook, frame: Frame): string {
  const drawing = patternDrawing(pattern, patternSize);
  if (drawing === '') return '';
  const color = paintHex(patternColor);
  const id = `oak-pattern-${pattern}-${String(patternSize).replace('.', '_')}`;
  const turn = pattern === 'diagonal' ? ' patternTransform="rotate(45)"' : '';
  const tone = color ? cssColor(color) : mix('var(--ink)', 9, 'transparent');
  // One whole turn of the drawing, across its lines when they lean: it ends as it started.
  const way = patternMotion === 'drift' ? ([pattern === 'diagonal' ? patternSize * Math.SQRT2 : patternSize, pattern === 'diagonal' ? 0 : patternSize] as const) : undefined;
  return `<defs><pattern id="${id}" width="${patternSize}" height="${patternSize}" patternUnits="userSpaceOnUse"${turn}>${drawing}</pattern></defs><g style="color:${tone}">${layerRect(frame, `url(#${id})`, 'pattern', way, `color:${tone}`)}</g>`.replace('<pattern ', `<pattern style="color:${tone}" `);
}

/** Two lights that fade: one over the start of the drawing and the other over its end. */
function auraLayer({ aura, auraTo, auraMotion }: PageLook, frame: Frame): string {
  const lights = [
    { color: paintHex(aura), x: 0.16, y: 0.08, way: 1 },
    { color: paintHex(auraTo), x: 0.86, y: 0.92, way: -1 },
  ];
  return lights
    .flatMap(({ color, x, y, way }) => {
      if (color === undefined) return [];
      const solid = opaqueHex(color);
      const opacity = color.length > 7 ? alphaOf(color) : AURA_OPACITY;
      const id = `oak-aura-${solid.slice(1)}-${Math.round(x * 100)}`;
      const reach = Math.max(frame.width, frame.height) * 0.62;
      return [
        `<defs><radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${r(frame.x + frame.width * x)}" cy="${r(frame.y + frame.height * y)}" r="${r(reach)}"><stop offset="0" stop-color="${solid}" stop-opacity="${r(opacity * 100) / 100}"/><stop offset="1" stop-color="${solid}" stop-opacity="0"/></radialGradient></defs>${layerRect(frame, `url(#${id})`, 'aura', auraMotion === 'drift' ? [way * frame.width * AURA_WAY, way * frame.height * AURA_WAY] : undefined)}`,
      ];
    })
    .join('');
}

function backdrop(page: PageLook, frame: Frame): string {
  const [from, to] = [paintHex(page.fill), paintHex(page.fillTo)];
  const gradient = to && gradientOf(from ?? 'var(--paper)', to, page.fillAngle);
  const base = gradient ? `<defs>${gradient.def}</defs>${layerRect(frame, `url(#${gradient.id})`, 'base')}` : from ? layerRect(frame, cssColor(from), 'base') : '';
  const layers = base + auraLayer(page, frame) + patternLayer(page, frame);
  if (layers === '') return '';
  const moves = backAttributes(page);
  if (moves === '') return `<g class="oak-page-back" aria-hidden="true">${layers}</g>`;
  const id = `oak-back-${[frame.x, frame.y, frame.width, frame.height].map((n) => r(n)).join('_').replaceAll('.', '-')}`;
  return `<g class="oak-page-back" aria-hidden="true"${moves} clip-path="url(#${id})"><defs><clipPath id="${id}">${pageRect(frame, '#000')}</clipPath></defs>${layers}</g>`;
}

/** The classes of the root: a page with its own background has the inks that read on it, in every theme. */
function pageClasses(page: PageLook): string {
  const ground = groundOf(page);
  return ground === undefined ? PAGE_CLASS : `${PAGE_CLASS} ${ground === 'dark' ? 'oak-theme-dark' : PAGE_LIGHT}`;
}

/** Whether the texts go over a dark background; a background that lets the paper through reads as the page of whoever holds the drawing. */
function groundOf({ fill, fillTo }: PageLook): 'dark' | 'light' | undefined {
  const base = paintHex(fill) ?? paintHex(fillTo);
  return base === undefined || base.length > 7 ? undefined : isDark(base) ? 'dark' : 'light';
}

/** The sheet around a drawing with a page of its own: what its background, its heading and its legend say in their style. */
export function sheetLook(page: PageLook): { back: string; texts: string } {
  const [from, to] = [paintHex(page.fill), paintHex(page.fillTo)];
  const ground = groundOf(page);
  const paper = to ? `linear-gradient(${(page.fillAngle ?? GRADIENT_ANGLE) + CSS_ANGLE}deg,${cssColor(from ?? 'var(--paper)')},${cssColor(to)})` : from && cssColor(from);
  const usual = ground === undefined ? [] : Object.entries(OVER_LIGHT).map(([name, [light, dark]]) => `${name}:${ground === 'light' ? light : name === '--navy' ? OVER_LIGHT['--ink']?.[1] ?? dark : dark}`);
  // The name of a font has the quotes of the attribute that it goes in.
  const font = page.font ? [`font-family:${FONT_STACK[page.font].replaceAll('"', "'")}`] : [];
  return { back: paper ? `background:${paper}` : '', texts: [...usual, ...pageVars(page), ...headsOf(page).vars, ...font].join(';') };
}

/** The drawing over its page; the same one when the file has no `style page`. */
export function withPage(drawn: RenderedDiagram, page?: PageLook): RenderedDiagram {
  const known = viewBoxOf(drawn.svg);
  if (!page || !known) return drawn;
  const frame = grown(known, page.pad ?? 0);
  const heads = headsOf(page);
  const vars = [...pageVars(page, /^<svg\b[^>]*\sdata-oak="([^"]*)"/.exec(drawn.svg)?.[1]), ...heads.vars].join(';');
  const back = backdrop(page, frame);
  const framed = reframe(drawn.svg, frame).replace(/^<svg\b([^>]*)>/, (_open, attrs: string) => {
    const own = /\sstyle="([^"]*)"/.exec(attrs)?.[1];
    const style = [own, vars].filter(Boolean).join(';');
    return `<svg class="${pageClasses(page)}"${attrs.replace(/\sstyle="[^"]*"/, '')}${style === '' ? '' : ` style="${style}"`}>${back}${heads.defs}`;
  });
  return { ...drawn, svg: framed, width: frame.width, height: frame.height };
}
