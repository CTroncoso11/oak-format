import type { TextAlign, TextVAlign } from '../specs/style.js';
import { text } from './pen.js';
import { LINE_RATIO } from './text-style.js';
import type { TextLook } from './text-style.js';
import type { Box } from './geometry.js';

export interface LabelLayout {
  align?: TextAlign;
  valign?: TextVAlign;
  lineH?: number;
}

export function drawLabelLines(
  lines: readonly string[],
  inner: Box,
  tl: TextLook,
  size: number,
  cls: string,
  layout: LabelLayout = {},
): string {
  if (lines.length === 0) return '';
  const k = tl.k;
  const pitch = (layout.lineH ?? size * LINE_RATIO) * k;
  const at = tl.at(inner.x, inner.x + inner.width, layout.align ?? 'center');
  const top = tl.top(inner.y, inner.y + inner.height, lines.length * pitch, layout.valign ?? 'middle');
  const first = top + pitch / 2 + size * k * 0.35;
  const attrs = tl.attr(size);
  return lines.map((l, i) => text(at.x, first + i * pitch, l, cls, at.anchor, false, attrs)).join('');
}
