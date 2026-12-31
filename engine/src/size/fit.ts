import type { CatalogEntry } from '../model/catalog.js';
import type { Size } from '../model/edit/placement.js';
import type { GeometryParams, ShapeGeometry } from '../model/kinds.js';
import { cornerOf } from '../render/geometry/paths.js';
import { recipeOf } from '../render/shape-geometry.js';
import type { NodePaint } from '../specs/common.js';
import { fitLabel, freshFit, keptFit, type FitRequest, type FittedLabel, type LabelBlock } from '../render/text-fit.js';
import { SHAPE_TEXT, lineHeight, type TextLook } from '../render/text-style.js';
import type { TextStyle as MeasureStyle } from '../text.js';

export interface Asked {
  w?: number | undefined;
  h?: number | undefined;
}

/** The corners that a box says, for the figures that have them. */
export const cornersField = ({ radius }: Pick<NodePaint, 'radius'>): Record<string, number> => (radius === undefined ? {} : { radius });

/** Of a box that says how round its corners are, and whose body has them. */
export interface Rounded {
  /** The radius that is drawn. */
  corner?: number;
}

/** `most`: the roundest corner that its rows leave. */
export const roundedAs = (n: Pick<NodePaint, 'radius'>, { width, height }: { width: number; height: number }, most = Infinity): Rounded =>
  n.radius === undefined ? {} : { corner: Math.min(cornerOf(cornersField(n), 0, width, height), most) };

/** The same for the body of a figure. */
export const roundedFigure = (n: Pick<NodePaint, 'radius'>, geom: ShapeGeometry, fit: FittedLabel): Rounded => (recipeOf(geom).corners ? roundedAs(n, fit.figure) : {});

export function labelBlock(text: string, tl: TextLook, cls = 't-lbl', base: MeasureStyle = SHAPE_TEXT, gapBefore?: number): LabelBlock {
  return { text, style: tl.measure(base), lineH: lineHeight(base.size * tl.k), ...(gapBefore !== undefined ? { gapBefore } : {}), cls };
}

/** Fits the text in the figure of a catalogue entry, with its least size, its proportions and its text limits. */
export const fitEntry = (entry: CatalogEntry, params: GeometryParams, blocks: readonly LabelBlock[], asked: Asked, more: Partial<FitRequest> = {}): FittedLabel =>
  fitLabel(entryRequest(entry, params, blocks, asked, more));

function entryRequest(entry: CatalogEntry, params: GeometryParams, blocks: readonly LabelBlock[], asked: Asked, more: Partial<FitRequest> = {}): FitRequest {
  return {
    geometry: entry.geometry,
    params,
    blocks,
    floor: entry.size,
    requested: { ...(asked.w !== undefined ? { w: asked.w } : {}), ...(asked.h !== undefined ? { h: asked.h } : {}) },
    fixedAspect: entry.aspect === 'fixed',
    ...(entry.text?.maxLines !== undefined ? { maxLines: entry.text.maxLines } : {}),
    ...(entry.text?.wrapMax !== undefined ? { wrapMax: entry.text.wrapMax } : {}),
    ...more,
  };
}

/** The narrowest diamond, two high for every three wide, that holds its text; `request` is for any size. */
export const fitDiamond = (request: Omit<FitRequest, 'requested'>): FittedLabel =>
  keptFit(['diamond', request], () => narrowest((requested) => freshFit({ ...request, requested }), request.floor));

export const fitDiamondEntry = (entry: CatalogEntry, params: GeometryParams, blocks: readonly LabelBlock[]): FittedLabel => fitDiamond(entryRequest(entry, params, blocks, {}));

function narrowest(run: (size: Size) => FittedLabel, floor: Size): FittedLabel {
  const heightAt = (w: number): number => Math.max(floor.h, (w * 2) / 3);
  const at = (w: number): FittedLabel => run({ w, h: heightAt(w) });
  const holds = (fit: FittedLabel): boolean => fit.size.h <= heightAt(fit.size.w) + 0.5;
  const least = at(floor.w);
  if (holds(least)) return least;
  let lo = floor.w;
  let hi = Math.max(lo * 2, 240);
  let top = at(hi);
  for (let steps = 0; !holds(top) && steps < 12; steps++) {
    lo = hi;
    hi *= 2;
    top = at(hi);
  }
  if (!holds(top)) return top;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (holds(at(mid))) hi = mid;
    else lo = mid;
  }
  return at(Math.ceil(hi - 1e-3));
}