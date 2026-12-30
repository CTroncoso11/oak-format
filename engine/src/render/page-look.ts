import { PATTERN_SIZE } from '../model/limits.js';
import { alphaOf, cssColor, isDark, opaqueHex } from '../specs/color.js';
import type { PageLook } from '../specs/dress.js';
import { pageRect, reframe, viewBoxOf, type Frame } from '../svg.js';
import type { RenderedDiagram } from '../types.js';
import { r } from './geometry.js';
import { gradientOf } from './gradient.js';
import { paintHex } from './paint.js';

/* What `style page` draws behind everything, and the tones that it gives to what no style paints. */

/** The page is written in the root of the drawing: the theme of what holds it does not reach it. */
export const PAGE_CLASS = 'oak-page';
const PAGE_LIGHT = 'oak-page-light';
/** How strong a light is when its colour does not say it. */
const AURA_OPACITY = 0.34;

const mix = (color: string, share: number, other: string): string => `color-mix(in srgb, ${color} ${share}%, ${other})`;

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

function patternLayer({ pattern, patternColor, patternSize = PATTERN_SIZE }: PageLook, frame: Frame): string {
  const drawing = patternDrawing(pattern, patternSize);
  if (drawing === '') return '';
  const color = paintHex(patternColor);
  const id = `oak-pattern-${pattern}-${String(patternSize).replace('.', '_')}`;
  const turn = pattern === 'diagonal' ? ' patternTransform="rotate(45)"' : '';
  const tone = color ? cssColor(color) : mix('var(--ink)', 9, 'transparent');
  return `<defs><pattern id="${id}" width="${patternSize}" height="${patternSize}" patternUnits="userSpaceOnUse"${turn}>${drawing}</pattern></defs><g style="color:${tone}">${pageRect(frame, `url(#${id})`).replace('/>', ` style="color:${tone}"/>`)}</g>`.replace('<pattern ', `<pattern style="color:${tone}" `);
}

/** Two lights that fade: one over the start of the drawing and the other over its end. */
function auraLayer({ aura, auraTo }: PageLook, frame: Frame): string {
  const lights = [
    { color: paintHex(aura), x: 0.16, y: 0.08 },
    { color: paintHex(auraTo), x: 0.86, y: 0.92 },
  ];
  return lights
    .flatMap(({ color, x, y }) => {
      if (color === undefined) return [];
      const solid = opaqueHex(color);
      const opacity = color.length > 7 ? alphaOf(color) : AURA_OPACITY;
      const id = `oak-aura-${solid.slice(1)}-${Math.round(x * 100)}`;
      const reach = Math.max(frame.width, frame.height) * 0.62;
      return [
        `<defs><radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${r(frame.x + frame.width * x)}" cy="${r(frame.y + frame.height * y)}" r="${r(reach)}"><stop offset="0" stop-color="${solid}" stop-opacity="${r(opacity * 100) / 100}"/><stop offset="1" stop-color="${solid}" stop-opacity="0"/></radialGradient></defs>${pageRect(frame, `url(#${id})`)}`,
      ];
    })
    .join('');
}

function backdrop(page: PageLook, frame: Frame): string {
  const [from, to] = [paintHex(page.fill), paintHex(page.fillTo)];
  const gradient = to && gradientOf(from ?? 'var(--paper)', to, page.fillAngle);
  const base = gradient ? `<defs>${gradient.def}</defs>${pageRect(frame, `url(#${gradient.id})`)}` : from ? pageRect(frame, cssColor(from)) : '';
  const layers = base + auraLayer(page, frame) + patternLayer(page, frame);
  return layers === '' ? '' : `<g class="oak-page-back" aria-hidden="true">${layers}</g>`;
}

/** The classes of the root: a page with its own background has the inks that read on it, in every theme. */
function pageClasses({ fill, fillTo }: PageLook): string {
  const base = paintHex(fill) ?? paintHex(fillTo);
  // A background that lets the paper through reads as the page of whoever holds the drawing.
  if (base === undefined || base.length > 7) return PAGE_CLASS;
  return `${PAGE_CLASS} ${isDark(base) ? 'oak-theme-dark' : PAGE_LIGHT}`;
}

const grown = ({ x, y, width, height }: Frame, pad: number): Frame => ({ x: x - pad, y: y - pad, width: width + pad * 2, height: height + pad * 2 });

/** The drawing over its page; the same one when the file has no `style page`. */
export function withPage(drawn: RenderedDiagram, page?: PageLook): RenderedDiagram {
  const known = viewBoxOf(drawn.svg);
  if (!page || !known) return drawn;
  const frame = grown(known, page.pad ?? 0);
  const vars = pageVars(page, /^<svg\b[^>]*\sdata-oak="([^"]*)"/.exec(drawn.svg)?.[1]).join(';');
  const back = backdrop(page, frame);
  const framed = reframe(drawn.svg, frame).replace(/^<svg\b([^>]*)>/, (_open, attrs: string) => {
    const own = /\sstyle="([^"]*)"/.exec(attrs)?.[1];
    const style = [own, vars].filter(Boolean).join(';');
    return `<svg class="${pageClasses(page)}"${attrs.replace(/\sstyle="[^"]*"/, '')}${style === '' ? '' : ` style="${style}"`}>${back}`;
  });
  return { ...drawn, svg: framed, width: frame.width, height: frame.height };
}
