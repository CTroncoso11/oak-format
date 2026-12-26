import type { FreeShapeKind, GeometryParams, ShapeGeometry } from '../../model/kinds.js';
import type { EdgeLine, EdgeWeight, TextStyle } from '../../specs/style.js';
import { measure } from '../../text.js';
import { cornersField } from '../../size/fit.js';
import { textPad } from '../../size/shape.js';
import { ownDash } from '../dash.js';
import { r, type Box } from '../geometry.js';
import { cornerOf } from '../geometry/paths.js';
import { SHAPE_WIDTH, isPaletteName, isWide, paintHex, tint, weightPx, wideDash } from '../paint.js';
import { text } from '../pen.js';
import { dashArray, drawGeometry, geometryMarkup, type ShapeRole } from '../shape-geometry.js';
import { drawFittedLabel, type FittedLabel, type LabelBlock } from '../text-fit.js';
import { SHAPE_TEXT, shapeTextAlign, textLook } from '../text-style.js';

interface Written extends TextStyle {
  kind: FreeShapeKind;
  fill?: boolean | undefined;
  radius?: number | undefined;
}

export interface ArrowStroke {
  /** Pixels of a width by name, which the theme does not follow; one that must be seen goes in the style. */
  width: number | undefined;
  /** The value of `stroke-dasharray`; none for a whole line. */
  dash: string | undefined;
  style: string[];
}

/** The line of a free arrow. `line`: the dash it has without one of its own. `followsNames`: a width by name is seen too, which a file without `format` does not expect. */
export function arrowStroke({ weight, dash }: { weight?: EdgeWeight | undefined; dash?: readonly number[] | undefined }, line: Exclude<EdgeLine, 'solid'> | undefined, followsNames = false): ArrowStroke {
  const width = weightPx(weight ?? 'normal', SHAPE_WIDTH);
  const own = dash && ownDash(dash, width);
  const usual = line && (isWide(weight) ? wideDash(line, weight) : dashArray(line));
  const isSeen = typeof weight === 'number' || (followsNames && weight !== undefined);
  return {
    width: isSeen ? undefined : width,
    dash: own?.array ?? usual,
    style: [...(isSeen ? [`stroke-width:${width}`] : []), ...(own?.cap === 'butt' ? ['stroke-linecap:butt'] : [])],
  };
}

/** The colour of a free shape as the theme writes it: the `--sh` of its group, for what is drawn out of it. */
export const shapeTone = (color: string | undefined): string => (isPaletteName(color) ? `var(--c-${color})` : (paintHex(color) ?? 'var(--blue)'));

/** Class and variables of the group of a free shape, which hold its colour and its border. */
export interface ShapeLook {
  cls: string;
  style: string;
}

export function shapeLook(s: { kind: FreeShapeKind; color?: string | undefined; fill?: boolean | undefined; weight?: EdgeWeight | undefined; dash?: readonly number[] | undefined }, params?: GeometryParams): ShapeLook {
  const named = s.color === undefined || isPaletteName(s.color);
  const hex = named ? undefined : paintHex(s.color);
  const border = s.kind === 'arrow' ? undefined : s.weight;
  const dash = s.kind === 'arrow' || !s.dash ? undefined : ownDash(s.dash, weightPx(border ?? 'normal', SHAPE_WIDTH));
  const cls = [
    'oak-shape',
    `sh-${s.kind}`,
    named && s.color !== undefined && `sh-${s.color}`,
    s.fill && 'sh-fill',
    border !== undefined && `sh-w-${typeof border === 'number' ? 'n' : border}`,
    isWide(border) && 'sh-wide',
    dash && 'sh-dash',
  ];
  const vars = [
    hex && `--sh:${hex};--sh-soft:${tint(hex, 0.86)}`,
    typeof border === 'number' && `--sw:${border}`,
    dash ? `--sd:${dash.array}` : isWide(border) && `--sd:${wideDash(params?.dash === 'dotted' ? 'dotted' : 'dashed', border)}`,
    dash?.cap === 'butt' && '--sc:butt',
  ];
  return { cls: cls.filter(Boolean).join(' '), style: vars.filter(Boolean).join(';') };
}

/** The line of a shape replaces the one of its geometry. */
export function lineParams(params: GeometryParams, line: EdgeLine | undefined): GeometryParams {
  if (line === undefined) return params;
  const { dash: _dash, ...rest } = params;
  return line === 'solid' ? rest : { ...rest, dash: line };
}

export interface FittedShape {
  fit: FittedLabel;
  blocks: readonly LabelBlock[];
  geom: ShapeGeometry;
  params: GeometryParams;
}

export function labelLines(s: Written, lines: string[], region: { left: number; right: number; top: number; bottom: number }): string {
  const tl = textLook(s, SHAPE_TEXT.size);
  const fallback = shapeTextAlign(s.kind);
  const pitch = SHAPE_TEXT.size * tl.k * 1.25;
  const at = tl.at(region.left, region.right, fallback.align);
  const first = tl.top(region.top, region.bottom, lines.length * pitch, fallback.valign) + (s.kind === 'text' ? pitch * 0.78 : pitch / 2 + SHAPE_TEXT.size * tl.k * 0.35);
  return lines.map((l, i) => text(at.x, first + i * pitch, l, 'sh-t', at.anchor, false, tl.attr(SHAPE_TEXT.size))).join('');
}

export function geometryClasses(role: ShapeRole): string {
  if (role === 'body') return 'sh-body';
  if (role === 'detail') return 'sh-detail';
  if (role === 'solid') return 'sh-solid';
  return 'sh-shade';
}

function fittedTextSize(fit: FittedLabel, blocks: readonly LabelBlock[]): { w: number; h: number } {
  let w = 0;
  let h = 0;
  fit.lines.forEach((lines, i) => {
    const block = blocks[i];
    if (!block || lines.length === 0) return;
    h += lines.length * block.lineH;
    for (const line of lines) w = Math.max(w, measure(line, block.style));
  });
  return { w, h };
}

export function drawTextShape(s: Written, lines: string[], b: Box): string {
  const pad = textPad(s.fill);
  const bg = s.fill ? `<rect class="sh-body" x="${r(b.x)}" y="${r(b.y)}" width="${r(b.width)}" height="${r(b.height)}" rx="${r(cornerOf(cornersField(s), 3, b.width, b.height))}"/>` : '';
  return bg + labelLines(s, lines, { left: b.x + pad.x, right: b.x + b.width - pad.x, top: b.y + pad.y, bottom: b.y + b.height - pad.y });
}

export function drawFittedShape(s: Written, { fit, blocks, geom, params }: FittedShape, b: Box): string {
  const figure: Box = { x: b.x + fit.figure.x, y: b.y + fit.figure.y, width: fit.figure.width, height: fit.figure.height };
  const written = fittedTextSize(fit, blocks);
  const drawing = drawGeometry(geom, figure, { params, ...(written.h > 0 ? { text: written } : {}) });
  return geometryMarkup(drawing, geometryClasses) + drawFittedLabel(fit, blocks, { x: b.x, y: b.y }, textLook(s, SHAPE_TEXT.size));
}

const CHART_CORNER = 8;

interface Framed extends Written {
  weight?: EdgeWeight | undefined;
}

const chartCorner = (s: Framed, b: Box): number => cornerOf(cornersField(s), CHART_CORNER, b.width, b.height);

export const chartFrame = (s: Framed, b: Box): string =>
  `<rect class="sh-body" x="${r(b.x)}" y="${r(b.y)}" width="${r(b.width)}" height="${r(b.height)}" rx="${r(chartCorner(s, b))}" data-body/>`;

/** Inside the border: each drawing of a chart covers the one before it. */
export function chartBackdrop(s: Framed, b: Box): string {
  const inset = weightPx(s.weight ?? 'normal', SHAPE_WIDTH) / 2 + 0.25;
  const fill = s.fill ? 'var(--sh-soft)' : 'var(--paper,#fff)';
  return `<rect x="${r(b.x + inset)}" y="${r(b.y + inset)}" width="${r(b.width - 2 * inset)}" height="${r(b.height - 2 * inset)}" rx="${r(Math.max(0, chartCorner(s, b) - inset))}" style="fill:${fill}"/>`;
}
