import { catalogFor, fallbackEntry, type CatalogEntry } from '../model/catalog.js';
import { ARCH_KINDS, type ArchKind, type GeometryParams, type ShapeGeometry } from '../model/kinds.js';
import { usualFill } from '../render/body-paint.js';
import { cornerRoom } from '../render/geometry/paths.js';
import { fillInk, gradientInk } from '../render/gradient.js';
import { paintHex } from '../render/paint.js';
import { geometryParams } from '../render/shape-geometry.js';
import { c4TypeLine, layoutLabelStack, type FittedLabel, type LabelBlock } from '../render/text-fit.js';
import { INK_HEX, TEXT_PAD, inkColor, textLook, type TextLook } from '../render/text-style.js';
import { isSeeThrough } from '../specs/color.js';
import { titleWord, word } from '../words.js';
import { measure, snap, wrap } from '../text.js';
import type { ArchNode } from '../types.js';
import { CONTENT_GAP, contentSize, type PlacedContent } from './arch-content.js';
import { cornersField, fitEntry, roundedAs, roundedFigure, type Rounded } from './fit.js';
import { tagWidth } from './tag.js';

export const PAD = 10;
export const TILE = 28;
export const TITLE = { size: 13, weight: 600 } as const;
export const SMALL = { size: 9.5 } as const;
/** Line heights of a box, and the gap above its description. */
export const LINE = { title: 16, stereo: 13, body: 14 } as const;
export const BODY_GAP = 8;
const MIN_W = 150;
const MAX_W = 260;
export const DEPTH = 8;
const C4_TITLE_SIZE = 16;

export type C4Kind = Exclude<ArchKind, 'box'>;

/** The class of the theme with the colours of each figure of C4. */
export const C4_CLASS: Record<C4Kind, string> = {
  person: 'c4-person',
  'external-person': 'c4-ext-person',
  system: 'c4-system',
  'external-system': 'c4-ext-system',
  container: 'c4-container',
  database: 'c4-container',
  component: 'c4-component',
  queue: 'c4-queue',
  webapp: 'c4-webapp',
  mobile: 'c4-mobile',
};

const C4_KINDS: ReadonlySet<string> = new Set<string>(ARCH_KINDS.filter((k) => k !== 'box'));

export const isC4Kind = (kind: ArchNode['kind']): kind is C4Kind => kind !== undefined && C4_KINDS.has(kind);

const ARCH_ENTRIES = new Map<string, CatalogEntry>();
for (const entry of catalogFor('architecture')) {
  if (entry.family === 'c4' && entry.create?.into === 'node' && typeof entry.create.fields.kind === 'string') {
    ARCH_ENTRIES.set(entry.create.fields.kind, entry);
  }
}

function c4Entry(kind: C4Kind): CatalogEntry {
  return ARCH_ENTRIES.get(kind) ?? fallbackEntry('architecture', kind);
}

export interface ArchMetrics extends Rounded {
  width: number;
  height: number;
  titleLines: string[];
  stereoLines: string[];
  bodyLines: string[];
  c4?: C4Kind;
  fit?: FittedLabel;
  blocks?: LabelBlock[];
  geom?: ShapeGeometry;
  params?: GeometryParams;
  /** Room between the border and what is inside, when round corners need more than `PAD`. */
  pad?: number;
  /** Room under the title for the subtitle that a step writes. */
  lateRoom?: number;
  /** Its endpoints, its table and its meter; missing in most boxes. */
  content?: PlacedContent;
}

/** The radius of the corners of a box that is not of C4. */
export const BOX_CORNER = 5;

export const archLook = (n: ArchNode): TextLook => textLook(n, TITLE.size);

/** The figures of C4 have white text, unless a gradient of their own or the paper under their colour is too light for it. */
function c4Ink(n: ArchNode): string {
  const [fill, to] = [paintHex(n.fill), paintHex(n.fillTo)];
  if (!to || !isC4Kind(n.kind)) return fill && isSeeThrough(fill) ? inkColor(fillInk(fill)) : INK_HEX.light;
  return inkColor(gradientInk(fill ?? usualFill(C4_CLASS[n.kind]), to));
}

export const c4Look = (n: ArchNode): TextLook =>
  textLook(
    { textColor: n.textColor, font: n.font, fontSize: n.fontSize, align: n.align, valign: n.valign },
    C4_TITLE_SIZE,
    c4Ink(n),
  );

/** A node with the words it takes from its technology in the language of the diagram. */
export const worded = (n: ArchNode): ArchNode => ({ ...n, title: titleWord(n.title), stereotype: n.stereotype && word(n.stereotype) });

function boxMetrics(n: ArchNode, pad: number, isWrittenLater: boolean): ArchMetrics {
  const tl = archLook(n);
  const title = tl.measure(TITLE);
  const small = tl.measure(SMALL);
  const k = tl.k;
  const depth = n.box3d ? DEPTH : 0;
  const reqW = n.w ?? n.width;
  const reqH = n.h;
  const iconW = n.icon ? TILE + 9 : 0;
  const tagW = n.status ? tagWidth(n.status) + 8 : 0;
  const natural = Math.max(
    measure(n.title, title) + iconW + tagW,
    n.stereotype ? measure(n.stereotype, small) + iconW : 0,
    ...n.lines.map((l) => measure(l, small)),
  );
  const inside = contentSize(n);
  const reqFrontW = reqW !== undefined ? Math.max(1, reqW - depth) : undefined;
  const inner = reqFrontW !== undefined ? Math.max(1, reqFrontW - pad * 2) : Math.max(Math.min(Math.max(MIN_W - pad * 2, natural), MAX_W - pad * 2), inside?.width ?? 0);
  const titleLines = wrap(n.title, Math.max(1, inner - iconW - tagW), title);
  const stereoLines = n.stereotype ? (reqW !== undefined ? wrap(n.stereotype, inner, small) : [n.stereotype]) : [];
  const bodyLines = n.lines.flatMap((l) => wrap(l, inner, small));
  const contentNatural = Math.max(
    inside?.least ?? 0,
    ...titleLines.map((l) => measure(l, title) + iconW + tagW),
    ...stereoLines.map((l) => measure(l, small) + iconW),
    ...bodyLines.map((l) => measure(l, small)),
  );
  const naturalFrontW = snap(contentNatural + pad * 2);
  const frontWidthNoReq = snap(inner + pad * 2);
  const width = reqW !== undefined ? Math.max(reqW, naturalFrontW + depth) : frontWidthNoReq + depth;
  const lateRoom = isWrittenLater && inside && stereoLines.length + bodyLines.length === 0 ? LINE.stereo * k : 0;
  const head = Math.max(n.icon ? TILE : 0, titleLines.length * LINE.title * k + stereoLines.length * LINE.stereo * k + lateRoom);
  const body = bodyLines.length > 0 ? BODY_GAP + bodyLines.length * LINE.body * k : 0;
  const texts = head + body;
  const block = texts + (inside ? CONTENT_GAP + inside.height : 0);
  const naturalFrontH = snap(pad + block + pad);
  const height = Math.max(naturalFrontH + depth, reqH ?? 0);
  const content = inside && { x: pad, y: depth + tl.top(pad, height - depth - pad, block, 'top') + texts + CONTENT_GAP, width: width - depth - pad * 2, height: inside.height, parts: inside.parts };
  return { width, height, titleLines, stereoLines, bodyLines, ...(pad === PAD ? {} : { pad }), ...(lateRoom > 0 ? { lateRoom } : {}), ...(content ? { content } : {}) };
}

/** The faces of a box with depth have no round corners. */
function legacyMetrics(n: ArchNode, isWrittenLater: boolean): ArchMetrics {
  const usual = boxMetrics(n, PAD, isWrittenLater);
  if (n.radius === undefined || n.box3d) return usual;
  const room = (m: ArchMetrics): number => Math.ceil(cornerRoom(roundedAs(n, m).corner ?? 0, PAD));
  let metrics = usual;
  // More room makes the box bigger, and a bigger box can have rounder corners, each time by less.
  for (let pad = room(usual); pad > (metrics.pad ?? PAD); pad = room(metrics)) metrics = boxMetrics(n, pad, isWrittenLater);
  return { ...metrics, ...roundedAs(n, metrics) };
}

const GROWS_MAX = 6;

/** A figure of C4 with room under its texts for its content: a block without text, which grows it as one more line of its label. */
function fitContent(entry: CatalogEntry, params: GeometryParams, blocks: readonly LabelBlock[], n: ArchNode, tl: TextLook): { fit: FittedLabel; content: PlacedContent } | undefined {
  const inside = contentSize(n);
  if (!inside) return undefined;
  const { width, least, height, parts } = inside;
  const asked = n.w ?? n.width;
  const goal = asked === undefined ? width : least;
  const room: LabelBlock = { text: ' ', style: tl.measure({ size: 11 }), lineH: height, gapBefore: CONTENT_GAP, cls: '' };
  const fitAt = (w: number): FittedLabel => fitEntry(entry, params, [...blocks, room], { w, h: n.h }, entry.text?.maxLines === undefined ? {} : { maxLines: entry.text.maxLines + 1 });
  let fit = fitAt(asked ?? goal + TEXT_PAD.x * 2);
  // The sides of a figure can take more from it when it is higher.
  for (let i = 0; i < GROWS_MAX && fit.textBox.width < goal; i++) fit = fitAt(fit.size.w + goal - fit.textBox.width);
  const { textBox, lines } = fit;
  const texts = blocks.reduce((sum, { lineH, gapBefore = 0 }, i) => sum + (lines[i]?.length ? lines[i].length * lineH + (sum > 0 ? gapBefore : 0) : 0), 0);
  const gap = texts > 0 ? CONTENT_GAP : 0;
  const top = tl.top(textBox.y, textBox.y + textBox.height, texts + gap + height, 'middle');
  return {
    fit: { ...fit, lines: lines.slice(0, blocks.length), textBox: { ...textBox, y: top, height: texts } },
    content: { x: textBox.x, y: top + texts + gap, width: textBox.width, height, parts },
  };
}

function c4Metrics(n: ArchNode, kind: C4Kind): ArchMetrics {
  const entry = c4Entry(kind);
  const geom = entry.geometry;
  const params = geometryParams(entry, cornersField(n));
  const tl = c4Look(n);
  const c4Type = typeof params.c4Type === 'string' ? params.c4Type : undefined;
  const blocks = layoutLabelStack(
    'c4',
    { title: n.title, type: c4TypeLine(c4Type, n.stereotype), description: n.lines },
    tl,
  );
  const filled = fitContent(entry, params, blocks, n, tl);
  const fit = filled?.fit ?? fitEntry(entry, params, blocks, { w: n.w ?? n.width, h: n.h });
  return {
    width: fit.size.w,
    height: fit.size.h,
    titleLines: [],
    stereoLines: [],
    bodyLines: [],
    c4: kind,
    fit,
    blocks,
    geom,
    params,
    ...roundedFigure(n, geom, fit),
    ...(filled ? { content: filled.content } : {}),
  };
}

/** `isWrittenLater`: a step writes its subtitle. */
export function archMetrics(n: ArchNode, isWrittenLater = false): ArchMetrics {
  return isC4Kind(n.kind) ? c4Metrics(n, n.kind) : legacyMetrics(n, isWrittenLater);
}
