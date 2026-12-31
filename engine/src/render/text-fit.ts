import type { GeometryParams, ShapeGeometry } from '../model/kinds.js';
import type { Size } from '../model/edit/placement.js';
import { longestThat, measure, wrap, type TextStyle as MeasureStyle } from '../text.js';
import type { Box, Point } from './geometry.js';
import { minimalAxis } from './geometry/paths.js';
import { Memory } from './memory.js';
import { esc } from './pen.js';
import { drawGeometry, recipeOf, type GeometryRecipe } from './shape-geometry.js';
import type { LabelLayout } from './shape-label.js';
import {
  AUTO_W_MAX,
  CAPTION_MAX,
  MAX_LINES,
  TEXT_PAD,
  WRAP_MAX,
  lineHeight,
  type TextLook,
} from './text-style.js';
import { tenths } from '../round.js';

export interface LabelBlock {
  text: string;
  style: MeasureStyle;
  lineH: number;
  gapBefore?: number;
  cls: string;
}

export interface FitRequest {
  geometry: ShapeGeometry;
  params: GeometryParams;
  blocks: readonly LabelBlock[];
  floor: Size;
  requested?: { w?: number; h?: number };
  fixedAspect?: boolean;
  reserve?: { left?: number; right?: number; top?: number };
  maxLines?: number;
  wrapMax?: number;
}

export interface FittedLabel {
  size: Size;
  figure: Box;
  textBox: Box;
  lines: readonly (readonly string[])[];
  truncated: boolean;
}

export type GrowthAxis = 'w' | 'h';

export interface GrowthFit {
  grow?: GrowthAxis | ((params: GeometryParams) => GrowthAxis);
}

const HEIGHT_GROWTH_RATIO = 3.05;

function hasGrow(fit: GeometryRecipe['fit']): fit is GeometryRecipe['fit'] & GrowthFit {
  return 'grow' in fit;
}

function growthAxis(recipe: GeometryRecipe, params: GeometryParams): GrowthAxis {
  if (!hasGrow(recipe.fit) || recipe.fit.grow === undefined) return 'w';
  const grow = recipe.fit.grow;
  return typeof grow === 'function' ? grow(params) : grow;
}

function innerAt(g: ShapeGeometry, params: GeometryParams, w: number, h: number): Box {
  return drawGeometry(g, { x: 0, y: 0, width: Math.max(0, w), height: Math.max(0, h) }, { params }).inner;
}

function widenForLines(
  g: ShapeGeometry,
  params: GeometryParams,
  blocks: readonly LabelBlock[],
  width: number,
  height: number,
  longestWord: number,
  reserveL: number,
  reserveR: number,
  maxLines: number | undefined,
): { width: number; lines: string[][] } {
  const wrapAt = (w: number): string[][] => {
    const inner = innerAt(g, params, w, height);
    const wrapW = Math.max(longestWord, inner.width - reserveL - reserveR - 2 * TEXT_PAD.x, 1);
    return truncateLines(wrapAll(blocks, wrapW), blocks, maxLines, wrapW).lines;
  };
  let W = width;
  let lines = wrapAt(W);
  let guard = 0;
  while (countLines(lines) > MAX_LINES && W < AUTO_W_MAX && guard < 400) {
    W = Math.min(AUTO_W_MAX, W + 8);
    lines = wrapAt(W);
    guard++;
  }
  return { width: W, lines };
}

function singleLineWidths(blocks: readonly LabelBlock[]): number {
  let max = 0;
  for (const b of blocks) {
    for (const para of b.text.split('\n')) max = Math.max(max, measure(para, b.style));
  }
  return max;
}

function longestWordWidth(blocks: readonly LabelBlock[]): number {
  let max = 0;
  for (const b of blocks) {
    for (const word of b.text.split(/\s+/).filter(Boolean)) max = Math.max(max, measure(word, b.style));
  }
  return max;
}

function wrapBlock(b: LabelBlock, width: number): string[] {
  if (b.text === '') return [];
  return b.text.split('\n').flatMap((para) => wrap(para, Math.max(1, width), b.style));
}

function wrapAll(blocks: readonly LabelBlock[], width: number): string[][] {
  return blocks.map((b) => wrapBlock(b, width));
}

const countLines = (lines: readonly (readonly string[])[]): number => lines.reduce((n, l) => n + l.length, 0);

function heightOf(lines: readonly (readonly string[])[], blocks: readonly LabelBlock[]): number {
  let total = 0;
  let prev = false;
  for (let i = 0; i < lines.length; i++) {
    const ls = lines[i] ?? [];
    const b = blocks[i];
    if (ls.length === 0 || !b) continue;
    if (prev) total += b.gapBefore ?? 0;
    total += ls.length * b.lineH;
    prev = true;
  }
  return total;
}

function widthOf(lines: readonly (readonly string[])[], blocks: readonly LabelBlock[]): number {
  let max = 0;
  for (let i = 0; i < lines.length; i++) {
    const b = blocks[i];
    if (!b) continue;
    for (const line of lines[i] ?? []) max = Math.max(max, measure(line, b.style));
  }
  return max;
}

function truncateLines(
  lines: string[][],
  blocks: readonly LabelBlock[],
  maxLines: number | undefined,
  wrapWidth: number,
): { lines: string[][]; truncated: boolean } {
  if (maxLines === undefined) return { lines, truncated: false };
  const total = countLines(lines);
  if (total <= maxLines) return { lines, truncated: false };
  const out: string[][] = lines.map(() => []);
  let left = Math.max(0, maxLines);
  let cut = false;
  for (let i = 0; i < lines.length && left > 0; i++) {
    const src = lines[i] ?? [];
    const b = blocks[i];
    if (!b || src.length === 0) continue;
    if (src.length <= left) {
      out[i] = [...src];
      left -= src.length;
      continue;
    }
    const kept = src.slice(0, left);
    const base = (kept[kept.length - 1] ?? '').replace(/…$/, '');
    const fits = (letters: number): boolean => measure(`${base.slice(0, letters)}…`, b.style) <= wrapWidth;
    kept[kept.length - 1] = `${fits(1) ? base.slice(0, longestThat(base.length, fits)) : ''}…`;
    out[i] = kept;
    left = 0;
    cut = true;
  }
  return { lines: out, truncated: cut };
}

type Reserve = { left?: number; right?: number; top?: number };

function textBoxOf(inner: Box, reserve?: Reserve): Box {
  const left = reserve?.left ?? 0;
  const right = reserve?.right ?? 0;
  const top = reserve?.top ?? 0;
  return {
    x: inner.x + TEXT_PAD.x + left,
    y: inner.y + TEXT_PAD.y + top,
    width: Math.max(0, inner.width - 2 * TEXT_PAD.x - left - right),
    height: Math.max(0, inner.height - 2 * TEXT_PAD.y - top),
  };
}

function finish(
  g: ShapeGeometry,
  params: GeometryParams,
  W: number,
  H: number,
  blocks: readonly LabelBlock[],
  wrapWidth: number,
  maxLines: number | undefined,
  reserve?: Reserve,
): FittedLabel {
  const inner = innerAt(g, params, W, H);
  const wrapped = truncateLines(wrapAll(blocks, wrapWidth), blocks, maxLines, wrapWidth);
  return {
    size: { w: W, h: H },
    figure: { x: 0, y: 0, width: W, height: H },
    textBox: textBoxOf(inner, reserve),
    lines: wrapped.lines,
    truncated: wrapped.truncated,
  };
}

function emptyFit(
  g: ShapeGeometry,
  params: GeometryParams,
  W: number,
  H: number,
  blocks: readonly LabelBlock[],
  reserve?: Reserve,
): FittedLabel {
  const inner = innerAt(g, params, W, H);
  return {
    size: { w: W, h: H },
    figure: { x: 0, y: 0, width: W, height: H },
    textBox: textBoxOf(inner, reserve),
    lines: blocks.map(() => []),
    truncated: false,
  };
}

/** Each draw asks again for the same texts in the same figures. */
const fits = new Memory<FittedLabel>(4000, 4_000_000);

const copyOf = ({ size, figure, textBox, lines, truncated }: FittedLabel): FittedLabel => ({ size: { ...size }, figure: { ...figure }, textBox: { ...textBox }, lines: lines.map((block) => [...block]), truncated });

/** What `make` gives for this data, which has to be all that it depends on. */
export function keptFit(from: readonly unknown[], make: () => FittedLabel): FittedLabel {
  const key = JSON.stringify(from);
  const known = fits.get(key);
  if (known) return copyOf(known);
  const made = make();
  fits.keep(key, copyOf(made), key.length);
  return made;
}

export const fitLabel = (req: FitRequest): FittedLabel => keptFit([req], () => freshFit(req));

/** The same without looking for it in what is kept: for who tries many sizes and keeps only the last one. */
export function freshFit(req: FitRequest): FittedLabel {
  const recipe = recipeOf(req.geometry);
  const floorW = Math.max(0, req.floor.w, recipe.minSize.w);
  const floorH = Math.max(0, req.floor.h, recipe.minSize.h);
  const reqW = req.requested?.w;
  const reqH = req.requested?.h;
  const maxLines = req.maxLines;
  const wrapMax = req.wrapMax ?? WRAP_MAX;
  const params = req.params;
  const g = req.geometry;
  let mode = recipe.fit.mode;
  if (mode === 'box' && req.fixedAspect === true) mode = 'aspect';

  if (mode === 'none') {
    const W = Math.max(floorW, reqW ?? 0);
    const H = Math.max(floorH, reqH ?? 0);
    const inner = innerAt(g, params, W, H);
    return { size: { w: W, h: H }, figure: { x: 0, y: 0, width: W, height: H }, textBox: inner, lines: req.blocks.map(() => []), truncated: false };
  }

  const blocks = req.blocks;
  if (mode === 'aspect') return fitAspect(g, params, blocks, floorW, floorH, reqW, reqH, maxLines, wrapMax);
  if (mode === 'caption') return fitCaption(g, params, blocks, floorW, floorH, reqW, reqH, maxLines, wrapMax);
  if (mode === 'band') return fitBand(g, params, blocks, floorW, floorH, reqW, reqH, maxLines, wrapMax);

  const singleW = singleLineWidths(blocks);
  const longestWord = longestWordWidth(blocks);
  const extra = req.reserve;
  const reserveL = extra?.left ?? 0;
  const reserveR = extra?.right ?? 0;
  const reserveT = extra?.top ?? 0;
  const grow = growthAxis(recipe, params);
  if (blocks.length === 0 || (singleW === 0 && longestWord === 0)) {
    return emptyFit(g, params, Math.max(floorW, reqW ?? 0), Math.max(floorH, reqH ?? 0), blocks, extra);
  }

  if (reqW !== undefined) {
    let W = Math.max(floorW, reqW);
    let H = Math.max(floorH, reqH ?? 0);
    const startH = Math.max(floorH, reqH ?? 0);
    let prevW = -1;
    let prevH = -1;
    for (let iter = 0; iter < 4; iter++) {
      if (longestWord > 0) {
        const wordNeed = longestWord + (grow === 'h' ? 0 : 2 * TEXT_PAD.x) + reserveL + reserveR;
        const hit = minimalAxis(W, wordNeed, (w) => innerAt(g, params, w, H).width - reserveL - reserveR);
        if (hit.ok) W = Math.max(W, hit.value);
      }
      const inner = innerAt(g, params, W, H);
      const available = inner.width - reserveL - reserveR - 2 * TEXT_PAD.x;
      const wrapW = Math.max(longestWord, available, 1);
      const lines = truncateLines(wrapAll(blocks, wrapW), blocks, maxLines, wrapW).lines;
      const textH = heightOf(lines, blocks);
      const need = Math.max(textH + 2 * TEXT_PAD.y + reserveT, 0);
      const hitH = minimalAxis(startH, need, (h) => innerAt(g, params, W, h).height - reserveT);
      const newH = hitH.ok ? Math.max(startH, hitH.value) : H;
      if (Math.abs(W - prevW) < 0.01 && Math.abs(newH - prevH) < 0.01) {
        H = newH;
        break;
      }
      prevW = W;
      prevH = newH;
      H = newH;
    }
    const finalW = Math.max(floorW, reqW, Math.ceil(W - 1e-6));
    const finalH = Math.max(startH, Math.ceil(H - 1e-6));
    const inner = innerAt(g, params, finalW, finalH);
    const wrapW = Math.max(longestWord, inner.width - reserveL - reserveR - 2 * TEXT_PAD.x, 1);
    return finish(g, params, finalW, finalH, blocks, wrapW, maxLines, extra);
  }

  if (grow === 'h') {
    return fitPreferHeight(g, params, blocks, floorW, Math.max(floorH, reqH ?? 0), maxLines, extra);
  }

  let W = floorW;
  let H = Math.max(floorH, reqH ?? 0);
  const startH = Math.max(floorH, reqH ?? 0);
  let prevW = -1;
  let prevH = -1;
  for (let iter = 0; iter < 4; iter++) {
    const target = Math.min(singleW, wrapMax);
    const hitW = minimalAxis(floorW, target + 2 * TEXT_PAD.x + reserveL + reserveR, (w) => innerAt(g, params, w, H).width - reserveL - reserveR);
    if (hitW.ok) W = Math.max(floorW, hitW.value);
    const widened = widenForLines(g, params, blocks, W, H, longestWord, reserveL, reserveR, maxLines);
    W = widened.width;
    const textH = heightOf(widened.lines, blocks);
    const needH = Math.max(textH + 2 * TEXT_PAD.y + reserveT, 0);
    const hitH = minimalAxis(startH, needH, (h) => innerAt(g, params, W, h).height - reserveT);
    const newH = hitH.ok ? Math.max(startH, hitH.value) : H;
    if (Math.abs(W - prevW) < 0.01 && Math.abs(newH - prevH) < 0.01) {
      H = newH;
      break;
    }
    prevW = W;
    prevH = newH;
    H = newH;
  }
  const finalW = Math.max(floorW, Math.ceil(W - 1e-6));
  const finalH = Math.max(startH, Math.ceil(H - 1e-6));
  const inner = innerAt(g, params, finalW, finalH);
  const wrapW = Math.max(longestWord, inner.width - reserveL - reserveR - 2 * TEXT_PAD.x, 1);
  return finish(g, params, finalW, finalH, blocks, wrapW, maxLines, extra);
}

function fitPreferHeight(
  g: ShapeGeometry,
  params: GeometryParams,
  blocks: readonly LabelBlock[],
  floorW: number,
  startH: number,
  maxLines: number | undefined,
  extra?: Reserve,
): FittedLabel {
  const longestWord = longestWordWidth(blocks);
  const reserveL = extra?.left ?? 0;
  const reserveR = extra?.right ?? 0;
  const reserveT = extra?.top ?? 0;
  const wrapWidthAt = (W: number, H: number): number => {
    const inner = innerAt(g, params, W, H);
    return Math.max(longestWord, inner.width - reserveL - reserveR - TEXT_PAD.x, 1);
  };
  const solve = (W: number): { H: number; ok: boolean } => {
    let H = startH;
    for (let iter = 0; iter < 4; iter++) {
      const wrapW = wrapWidthAt(W, H);
      const lines = truncateLines(wrapAll(blocks, wrapW), blocks, maxLines, wrapW).lines;
      const need = Math.max(heightOf(lines, blocks) + 2 * TEXT_PAD.y + reserveT, 0);
      const hit = minimalAxis(startH, need, (h) => innerAt(g, params, W, h).height - reserveT);
      if (!hit.ok) return { H, ok: false };
      const nextH = Math.max(startH, hit.value);
      if (Math.abs(nextH - H) < 0.01) return { H: nextH, ok: true };
      H = nextH;
    }
    return { H, ok: true };
  };
  const feasible = (W: number): boolean => {
    const solved = solve(W);
    return solved.ok && solved.H <= Math.max(startH, HEIGHT_GROWTH_RATIO * W) + 1e-6;
  };
  let W = floorW;
  if (!feasible(W)) {
    let hi = Math.max(floorW * 2, floorW + 8);
    let steps = 0;
    while (!feasible(hi) && steps < 20) {
      hi *= 2;
      steps++;
    }
    if (feasible(hi)) {
      let lo = floorW;
      for (let i = 0; i < 24; i++) {
        const mid = (lo + hi) / 2;
        if (feasible(mid)) hi = mid;
        else lo = mid;
      }
    }
    W = hi;
  }
  const finalW = Math.max(floorW, Math.ceil(W - 1e-6));
  const solved = solve(finalW);
  const finalH = Math.max(startH, Math.ceil(solved.H - 1e-6));
  const wrapW = wrapWidthAt(finalW, finalH);
  return finish(g, params, finalW, finalH, blocks, wrapW, maxLines, extra);
}

function fitAspect(
  g: ShapeGeometry,
  params: GeometryParams,
  blocks: readonly LabelBlock[],
  floorW: number,
  floorH: number,
  reqW: number | undefined,
  reqH: number | undefined,
  maxLines: number | undefined,
  wrapMax: number,
): FittedLabel {
  const singleW = singleLineWidths(blocks);
  const longestWord = longestWordWidth(blocks);
  let d = Math.max(floorW, floorH, reqW ?? 0, reqH ?? 0);
  if (blocks.length === 0 || (singleW === 0 && longestWord === 0)) {
    const side = innerAt(g, params, d, d);
    return {
      size: { w: d, h: d },
      figure: { x: 0, y: 0, width: d, height: d },
      textBox: textBoxOf(side),
      lines: blocks.map(() => []),
      truncated: false,
    };
  }
  for (let iter = 0; iter < 4; iter++) {
    const inner = innerAt(g, params, d, d);
    const sideLen = Math.max(0, Math.min(inner.width, inner.height));
    const avail = Math.max(longestWord, sideLen - 2 * TEXT_PAD.x, 1);
    const t = truncateLines(wrapAll(blocks, avail), blocks, maxLines, avail);
    const textW = widthOf(t.lines, blocks);
    const textH = heightOf(t.lines, blocks);
    const needSide = Math.max(
      textW + 2 * TEXT_PAD.x,
      textH + 2 * TEXT_PAD.y,
      Math.hypot(textW, textH) / Math.SQRT2 + 2 * TEXT_PAD.x,
    );
    void wrapMax;
    if (sideLen >= needSide - 0.01) break;
    const hit = minimalAxis(d, needSide, (v) => {
      const i = innerAt(g, params, v, v);
      return Math.min(i.width, i.height);
    });
    if (!hit.ok || hit.value <= d + 0.01) break;
    d = hit.value;
  }
  const finalD = Math.max(floorW, floorH, reqW ?? 0, reqH ?? 0, Math.ceil(d - 1e-6));
  const inner = innerAt(g, params, finalD, finalD);
  const avail = Math.max(longestWord, Math.min(inner.width, inner.height) - 2 * TEXT_PAD.x, 1);
  const t = truncateLines(wrapAll(blocks, avail), blocks, maxLines, avail);
  return {
    size: { w: finalD, h: finalD },
    figure: { x: 0, y: 0, width: finalD, height: finalD },
    textBox: textBoxOf(inner),
    lines: t.lines,
    truncated: t.truncated,
  };
}

function fitCaption(
  g: ShapeGeometry,
  params: GeometryParams,
  blocks: readonly LabelBlock[],
  floorW: number,
  floorH: number,
  reqW: number | undefined,
  reqH: number | undefined,
  maxLines: number | undefined,
  wrapMax: number,
): FittedLabel {
  const figW = Math.max(floorW, reqW ?? 0);
  const figH = Math.max(floorH, reqH ?? 0);
  const longestWord = longestWordWidth(blocks);
  const wrapW = Math.max(longestWord, Math.max(figW, CAPTION_MAX), 1);
  void wrapMax;
  const t = truncateLines(wrapAll(blocks, wrapW), blocks, maxLines, wrapW);
  if (countLines(t.lines) === 0) {
    const inner = innerAt(g, params, figW, figH);
    return {
      size: { w: figW, h: figH },
      figure: { x: 0, y: 0, width: figW, height: figH },
      textBox: { x: inner.x + TEXT_PAD.x, y: inner.y + TEXT_PAD.y, width: Math.max(0, inner.width - 2 * TEXT_PAD.x), height: 0 },
      lines: t.lines,
      truncated: t.truncated,
    };
  }
  const textW = widthOf(t.lines, blocks);
  const textH = heightOf(t.lines, blocks);
  const bandH = textH + 4;
  const boxW = Math.ceil(Math.max(figW, textW + 2 * TEXT_PAD.x));
  const boxH = Math.ceil(figH + 4 + bandH);
  return {
    size: { w: boxW, h: boxH },
    figure: { x: (boxW - figW) / 2, y: 0, width: figW, height: figH },
    textBox: { x: TEXT_PAD.x, y: figH + 4 + 2, width: Math.max(0, boxW - 2 * TEXT_PAD.x), height: Math.max(0, bandH - 4) },
    lines: t.lines,
    truncated: t.truncated,
  };
}

function fitBand(
  g: ShapeGeometry,
  params: GeometryParams,
  blocks: readonly LabelBlock[],
  floorW: number,
  floorH: number,
  reqW: number | undefined,
  reqH: number | undefined,
  maxLines: number | undefined,
  wrapMax: number,
): FittedLabel {
  const H = Math.max(floorH, reqH ?? 0);
  let W = Math.max(floorW, reqW ?? 0);
  const singleW = singleLineWidths(blocks);
  const longestWord = longestWordWidth(blocks);
  if (blocks.length === 0 || (singleW === 0 && longestWord === 0)) {
    const inner = innerAt(g, params, W, H);
    return {
      size: { w: W, h: H },
      figure: { x: 0, y: 0, width: W, height: H },
      textBox: textBoxOf(inner),
      lines: blocks.map(() => []),
      truncated: false,
    };
  }
  let finalLines: string[][] = [];
  let truncated = false;
  for (let iter = 0; iter < 64; iter++) {
    if (reqW === undefined) {
      const target = Math.min(singleW, wrapMax);
      const hit = minimalAxis(W, target + 2 * TEXT_PAD.x, (w) => innerAt(g, params, w, H).width);
      if (hit.ok) W = Math.max(W, hit.value);
    } else if (longestWord > 0) {
      const hit = minimalAxis(W, longestWord + 2 * TEXT_PAD.x, (w) => innerAt(g, params, w, H).width);
      if (hit.ok) W = Math.max(W, hit.value);
    }
    let inner = innerAt(g, params, W, H);
    let wrapW = Math.max(longestWord, inner.width - 2 * TEXT_PAD.x, 1);
    let t = truncateLines(wrapAll(blocks, wrapW), blocks, maxLines, wrapW);
    let guard = 0;
    while (countLines(t.lines) > MAX_LINES && W < AUTO_W_MAX && guard < 400) {
      W = Math.min(AUTO_W_MAX, W + 8);
      inner = innerAt(g, params, W, H);
      wrapW = Math.max(longestWord, inner.width - 2 * TEXT_PAD.x, 1);
      t = truncateLines(wrapAll(blocks, wrapW), blocks, maxLines, wrapW);
      guard++;
    }
    const textW = widthOf(t.lines, blocks);
    const textH = heightOf(t.lines, blocks);
    const built = drawGeometry(g, { x: 0, y: 0, width: W, height: H }, { params, text: { w: textW, h: textH } });
    inner = built.inner;
    const availW = inner.width - 2 * TEXT_PAD.x;
    const availH = inner.height - 2 * TEXT_PAD.y;
    finalLines = t.lines;
    truncated = t.truncated;
    if (textW <= availW + 0.01 && textH <= availH + 0.01 && countLines(t.lines) <= MAX_LINES) {
      const finalW = Math.ceil(W - 1e-6);
      const finalH = Math.ceil(H - 1e-6);
      const finalBuilt = drawGeometry(g, { x: 0, y: 0, width: finalW, height: finalH }, { params, text: { w: textW, h: textH } });
      const innerFinal = finalBuilt.inner;
      const finalWrap = Math.max(longestWord, innerFinal.width - 2 * TEXT_PAD.x, 1);
      const ft = truncateLines(wrapAll(blocks, finalWrap), blocks, maxLines, finalWrap);
      return {
        size: { w: finalW, h: finalH },
        figure: { x: 0, y: 0, width: finalW, height: finalH },
        textBox: textBoxOf(innerFinal),
        lines: ft.lines,
        truncated: ft.truncated,
      };
    }
    if (W >= AUTO_W_MAX) break;
    W = Math.min(AUTO_W_MAX, W + 8);
  }
  const finalW = Math.ceil(W - 1e-6);
  const inner = innerAt(g, params, finalW, H);
  return {
    size: { w: finalW, h: H },
    figure: { x: 0, y: 0, width: finalW, height: H },
    textBox: textBoxOf(inner),
    lines: finalLines,
    truncated,
  };
}

export function drawFittedLabel(
  fit: FittedLabel,
  blocks: readonly LabelBlock[],
  at: Point,
  tl: TextLook,
  layout: LabelLayout = {},
): string {
  const area: Box = {
    x: at.x + fit.textBox.x,
    y: at.y + fit.textBox.y,
    width: fit.textBox.width,
    height: fit.textBox.height,
  };
  const pitches = fit.lines.map((_, i) => layout.lineH ?? blocks[i]?.lineH ?? 0);
  let totalH = 0;
  let prev = false;
  fit.lines.forEach((lines, i) => {
    if (lines.length === 0) return;
    const b = blocks[i];
    if (!b) return;
    if (prev) totalH += b.gapBefore ?? 0;
    totalH += lines.length * (pitches[i] ?? 0);
    prev = true;
  });
  let y = tl.top(area.y, area.y + area.height, totalH, layout.valign ?? 'middle');
  const anchorAt = tl.at(area.x, area.x + area.width, layout.align ?? 'center');
  let out = '';
  prev = false;
  for (let i = 0; i < fit.lines.length; i++) {
    const lines = fit.lines[i] ?? [];
    const b = blocks[i];
    if (!b || lines.length === 0) continue;
    if (prev) y += b.gapBefore ?? 0;
    const pitch = pitches[i] ?? b.lineH;
    const drawSize = b.style.size;
    const baseSize = tl.k > 0 ? drawSize / tl.k : drawSize;
    const attrs = tl.attr(baseSize);
    for (const line of lines) {
      const baseline = y + pitch / 2 + drawSize * 0.35;
      const anchor = anchorAt.anchor === 'start' ? '' : ` text-anchor="${anchorAt.anchor}"`;
      out += `<text x="${tenths(anchorAt.x)}" y="${tenths(baseline)}" class="${esc(b.cls)}"${anchor}${attrs}>${esc(line)}</text>`;
      y += pitch;
    }
    prev = true;
  }
  return out;
}

export function layoutLabelStack(
  kind: 'c4' | 'uml',
  parts: { stereotype?: string; title: string; type?: string; description?: readonly string[]; italic?: boolean },
  tl: TextLook,
): LabelBlock[] {
  const blocks: LabelBlock[] = [];
  const push = (text: string, size: number, weight: number, cls: string, gapBefore?: number): void => {
    if (text === '') return;
    blocks.push({
      text,
      style: tl.measure({ size, weight }),
      lineH: lineHeight(size * tl.k),
      ...(gapBefore !== undefined ? { gapBefore } : {}),
      cls,
    });
  };
  if (parts.stereotype) push(parts.stereotype, 11, 400, 'oak-stereo');
  const titleSize = kind === 'c4' ? 16 : 12.5;
  const titleCls = `${kind === 'c4' ? 'c4-title' : 'oak-shape-name'}${parts.italic ? ' cls-italic' : ''}`;
  push(parts.title, titleSize, 700, titleCls, blocks.length > 0 ? 2 : undefined);
  if (parts.type) push(parts.type, 11, 400, 'oak-type', blocks.length > 0 ? 2 : undefined);
  const desc = (parts.description ?? []).filter((l) => l !== '');
  if (desc.length > 0) push(desc.join('\n'), 11, 400, 'oak-desc', blocks.length > 0 ? 6 : undefined);
  return blocks;
}

export function c4TypeLine(c4Type: string | undefined, stereotype: string | undefined): string | undefined {
  const raw = (stereotype ?? '').trim();
  const stripped = raw.startsWith('[') && raw.endsWith(']') ? raw.slice(1, -1).trim() : raw;
  const type = (c4Type ?? '').trim();
  if (!stripped) return type ? `[${type}]` : undefined;
  if (!type) return `[${stripped}]`;
  if (stripped.toLowerCase().startsWith(type.toLowerCase())) return `[${stripped}]`;
  return `[${type}: ${stripped}]`;
}
