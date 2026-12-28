import { z } from 'zod';
import { TextStyleShape, type Font, type Status, type TextAlign, type TextStyle, type TextVAlign } from '../specs/style.js';
import type { NodePaint } from '../specs/common.js';
import type { TextStyle as Measure } from '../text.js';
import type { Anchor } from '../svg.js';
import { fillInk, gradientInk, type Ink } from './gradient.js';
import { paintHex } from './paint.js';

/** Stacks that resolve without web fonts, so exported SVG/PNG keeps the look. */
export const FONT_STACK: Record<Font, string> = {
  sans: "'Lato','Segoe UI',Arial,sans-serif",
  serif: "Georgia,'Times New Roman',serif",
  mono: "'Cascadia Mono','JetBrains Mono',Consolas,monospace",
  hand: "'Comic Sans MS','Segoe Print',cursive",
};

/** Width of each family relative to the sans metrics `measure` is tuned for. */
const WIDTH: Record<Font, number> = { sans: 1, serif: 1.03, mono: 1, hand: 1.14 };

export interface TextLook {
  /** `#rrggbb` of `textColor`, when it is set. */
  color: string | undefined;
  /** Font stack of `font`, when it is set. */
  family: string | undefined;
  /** Size multiplier of every text of the element (`fontSize` over the size of its main label). */
  k: number;
  align: TextAlign | undefined;
  valign: TextVAlign | undefined;
  /** `measure`/`wrap` style of a base style, scaled and set in the chosen font. */
  measure: (base: Measure) => Measure;
  /** ` style="…"` for a `<text>` of base size `size` (colour, family, scaled size), or ''. */
  attr: (size: number) => string;
  /** Horizontal anchor and x of a line between `left` and `right`; `fallback` is the alignment when none is set. */
  at: (left: number, right: number, fallback: TextAlign) => { x: number; anchor: Anchor };
  /** Top of a text block of height `block` inside `top`…`bottom`; `fallback` is the alignment when none is set. */
  top: (top: number, bottom: number, block: number, fallback: TextVAlign) => number;
}

/** Where a free shape puts its text when the shape sets no alignment: text boxes read like notes, outlines centre it. */
export function shapeTextAlign(kind: string): { align: TextAlign; valign: TextVAlign } {
  return kind === 'text' ? { align: 'left', valign: 'top' } : { align: 'center', valign: 'middle' };
}

/** Line pitch over font size of the theme's wrapped labels. */
export const LINE_RATIO = 1.25;

export const SHAPE_TEXT = { size: 11.5, weight: 400 } as const;
export const lineHeight = (size: number): number => size * LINE_RATIO;
export const TEXT_PAD = { x: 10, y: 6 } as const;
export const WRAP_MAX = 240;
export const AUTO_W_MAX = 480;
export const MAX_LINES = 3;
export const CAPTION_MAX = 160;

const TextStyleSchema = z.object(TextStyleShape);

/** The text style fields of a spec object; none when any of them is invalid. */
export function textStyleOf(o: unknown): TextStyle {
  const parsed = TextStyleSchema.safeParse(o);
  return parsed.success ? parsed.data : {};
}

const ANCHOR: Record<TextAlign, Anchor> = { left: 'start', center: 'middle', right: 'end' };

/** `ink`: the colour of the text when the element has none of its own. */
export function textLook(s: TextStyle, primary: number, ink?: string): TextLook {
  const color = paintHex(s.textColor) ?? ink;
  const family = s.font ? FONT_STACK[s.font] : undefined;
  const k = s.fontSize === undefined ? 1 : s.fontSize / primary;
  const factor = s.font ? WIDTH[s.font] : 1;
  return {
    color,
    family,
    k,
    align: s.align,
    valign: s.valign,
    measure: (base) => ({ ...base, size: base.size * k * factor, ...(s.font === 'mono' ? { mono: true } : {}) }),
    attr: (size) => {
      const parts = [color && `fill:${color}`, family && `font-family:${family}`, s.fontSize !== undefined && `font-size:${Math.round(size * k * 10) / 10}px`].filter(Boolean);
      return parts.length > 0 ? ` style="${parts.join(';')}"` : '';
    },
    at: (left, right, fallback) => {
      const align = s.align ?? fallback;
      return { x: align === 'left' ? left : align === 'right' ? right : (left + right) / 2, anchor: ANCHOR[align] };
    },
    top: (top, bottom, block, fallback) => {
      const valign = s.valign ?? fallback;
      return valign === 'top' ? top : valign === 'bottom' ? bottom - block : top + (bottom - top - block) / 2;
    },
  };
}

/** The colour of the text of a tone, the same in every theme. */
export const INK_HEX: Record<Ink, string> = { light: '#ffffff', dark: '#1e1a16' };
/** The colour of a text over a background whose tone is `ink`: the one of the page when there is none for every theme. */
export const inkColor = (ink: Ink | undefined): string => (ink ? INK_HEX[ink] : 'var(--ink)');

/** The fill of the head of a table or of a class in the theme. */
export const headFill = (status: Status | undefined): string => (status === 'prop' ? '#8a6d00' : status === 'risk' ? '#b5123e' : 'var(--blue)');

/** For boxes whose fill covers only a header: the title keeps reading on that fill unless it has its own colour. */
export function headerInk(n: NodePaint & { status?: Status | undefined }): string | undefined {
  const fill = paintHex(n.fill);
  const to = paintHex(n.fillTo);
  if (to) return inkColor(gradientInk(fill ?? headFill(n.status), to));
  return fill && inkColor(fillInk(fill));
}
