import { catalogEntryOfShape, fallbackEntry, type CatalogEntry } from '../model/catalog.js';
import type { Size } from '../model/edit/placement.js';
import type { GeometryParams, FreeShapeKind } from '../model/kinds.js';
import { layoutLabelStack, type FittedLabel, type LabelBlock } from '../render/text-fit.js';
import { SHAPE_TEXT, textLook } from '../render/text-style.js';
import { geometryParams } from '../render/shape-geometry.js';
import type { TextStyle } from '../specs/style.js';
import { measure, wrap } from '../text.js';
import type { JsonObject } from '../model/model.js';
import { ICON_SIZE } from './defaults.js';
import { fitEntry, labelBlock } from './fit.js';
import { bool, num, str, textStyle } from './read.js';

/** Room around the text of a free text: with a background, and without one. */
export const textPad = (fill: boolean | undefined): { x: number; y: number } => (fill ? { x: 10, y: 6 } : { x: 0, y: 2 });
const TEXT_LINE = 12;

export const CHART_SHAPE = { width: 420, height: 280, minWidth: 220, minHeight: 160 } as const;

export const chartShapeSize = (width: number | undefined, height: number | undefined): Size => ({
  w: Math.max(CHART_SHAPE.minWidth, width ?? CHART_SHAPE.width),
  h: Math.max(CHART_SHAPE.minHeight, height ?? CHART_SHAPE.height),
});

/** What the size of a free shape depends on. */
export interface SizedShape extends TextStyle {
  kind: FreeShapeKind;
  text?: string | undefined;
  width?: number | undefined;
  height?: number | undefined;
  fixed?: boolean | undefined;
  fill?: boolean | undefined;
}

export function textShapeMetrics(s: SizedShape): { size: Size; lines: string[] } {
  const pad = textPad(s.fill);
  const tl = textLook(s, SHAPE_TEXT.size);
  const lineH = TEXT_LINE * tl.k;
  const style = tl.measure(SHAPE_TEXT);
  const lines = s.text ? (s.width ? wrap(s.text, s.width - 2 * pad.x, style) : s.text.split('\n')) : [];
  const widest = Math.max(0, ...lines.map((l) => measure(l, style)));
  return {
    size: { w: s.width ?? Math.max(20, widest + 2 * pad.x), h: s.height ?? Math.max(lineH, lines.length * lineH) + 2 * pad.y },
    lines,
  };
}

export function shapeMetrics(entry: CatalogEntry, s: SizedShape, params: GeometryParams): { size: Size; fit: FittedLabel; blocks: LabelBlock[] } {
  const tl = textLook(s, SHAPE_TEXT.size);
  const blocks = s.text ? (entry.geometry === 'subject' ? layoutLabelStack('uml', { title: s.text }, tl) : [labelBlock(s.text, tl, 'sh-t')]) : [];
  const least = s.kind === 'icon' ? ICON_SIZE : entry.size;
  const fit = fitEntry(entry, params, blocks, { w: s.width, h: s.height }, {
    floor: { w: s.width ?? least.w, h: s.height ?? least.h },
    fixedAspect: s.fixed === true || entry.aspect === 'fixed',
  });
  return { size: fit.size, fit, blocks };
}

export const readShape = (kind: FreeShapeKind, shape: JsonObject): SizedShape => ({ ...textStyle(shape), kind, text: str(shape.text), width: num(shape.width), height: num(shape.height), fixed: bool(shape.fixed), fill: bool(shape.fill) });

/** As the drawing writes it, to a tenth. */
const drawn = (size: Size): Size => ({ w: Math.round(size.w * 10) / 10, h: Math.round(size.h * 10) / 10 });

/** Size a free shape of the document is drawn at. */
export function shapeSize(kind: FreeShapeKind, shape: JsonObject): Size {
  const s = readShape(kind, shape);
  if (kind === 'text') return drawn(textShapeMetrics(s).size);
  if (kind === 'chart') return drawn(chartShapeSize(s.width, s.height));
  const entry = catalogEntryOfShape(shape) ?? fallbackEntry('free', kind);
  return drawn(shapeMetrics(entry, s, geometryParams(entry, shape)).size);
}
