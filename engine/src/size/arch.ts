import { catalogFor, fallbackEntry, type CatalogEntry } from '../model/catalog.js';
import { ARCH_KINDS, type ArchKind, type GeometryParams, type ShapeGeometry } from '../model/kinds.js';
import { usualFill } from '../render/body-paint.js';
import { cornerRoom } from '../render/geometry/paths.js';
import { gradientInk } from '../render/gradient.js';
import { paintHex } from '../render/paint.js';
import { geometryParams } from '../render/shape-geometry.js';
import { c4TypeLine, layoutLabelStack, type FittedLabel, type LabelBlock } from '../render/text-fit.js';
import { INK_HEX, textLook, type TextLook } from '../render/text-style.js';
import { titleWord, word } from '../words.js';
import { measure, snap, wrap } from '../text.js';
import type { ArchNode } from '../types.js';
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
}

/** The radius of the corners of a box that is not of C4. */
export const BOX_CORNER = 5;

export const archLook = (n: ArchNode): TextLook => textLook(n, TITLE.size);

/** The figures of C4 have white text, unless a gradient of their own is too light for it. */
function c4Ink(n: ArchNode): string {
  const to = paintHex(n.fillTo);
  if (!to || !isC4Kind(n.kind)) return INK_HEX.light;
  return INK_HEX[gradientInk(paintHex(n.fill) ?? usualFill(C4_CLASS[n.kind]), to) ?? 'dark'];
}

export const c4Look = (n: ArchNode): TextLook =>
  textLook(
    { textColor: n.textColor ?? c4Ink(n), font: n.font, fontSize: n.fontSize, align: n.align, valign: n.valign },
    C4_TITLE_SIZE,
  );

/** A node with the words it takes from its technology in the language of the diagram. */
export const worded = (n: ArchNode): ArchNode => ({ ...n, title: titleWord(n.title), stereotype: n.stereotype && word(n.stereotype) });

function boxMetrics(n: ArchNode, pad: number): ArchMetrics {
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
  const reqFrontW = reqW !== undefined ? Math.max(1, reqW - depth) : undefined;
  const inner = reqFrontW !== undefined ? Math.max(1, reqFrontW - pad * 2) : Math.min(Math.max(MIN_W - pad * 2, natural), MAX_W - pad * 2);
  const titleLines = wrap(n.title, Math.max(1, inner - iconW - tagW), title);
  const stereoLines = n.stereotype ? (reqW !== undefined ? wrap(n.stereotype, inner, small) : [n.stereotype]) : [];
  const bodyLines = n.lines.flatMap((l) => wrap(l, inner, small));
  const contentNatural = Math.max(
    0,
    ...titleLines.map((l) => measure(l, title) + iconW + tagW),
    ...stereoLines.map((l) => measure(l, small) + iconW),
    ...bodyLines.map((l) => measure(l, small)),
  );
  const naturalFrontW = snap(contentNatural + pad * 2);
  const frontWidthNoReq = snap(inner + pad * 2);
  const width = reqW !== undefined ? Math.max(reqW, naturalFrontW + depth) : frontWidthNoReq + depth;
  const head = Math.max(n.icon ? TILE : 0, titleLines.length * LINE.title * k + stereoLines.length * LINE.stereo * k);
  const body = bodyLines.length > 0 ? BODY_GAP + bodyLines.length * LINE.body * k : 0;
  const naturalFrontH = snap(pad + head + body + pad);
  const height = Math.max(naturalFrontH + depth, reqH ?? 0);
  return { width, height, titleLines, stereoLines, bodyLines, ...(pad === PAD ? {} : { pad }) };
}

/** The faces of a box with depth have no round corners. */
function legacyMetrics(n: ArchNode): ArchMetrics {
  const usual = boxMetrics(n, PAD);
  if (n.radius === undefined || n.box3d) return usual;
  const room = (m: ArchMetrics): number => Math.ceil(cornerRoom(roundedAs(n, m).corner ?? 0, PAD));
  let metrics = usual;
  // More room makes the box bigger, and a bigger box can have rounder corners, each time by less.
  for (let pad = room(usual); pad > (metrics.pad ?? PAD); pad = room(metrics)) metrics = boxMetrics(n, pad);
  return { ...metrics, ...roundedAs(n, metrics) };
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
  const fit = fitEntry(entry, params, blocks, { w: n.w ?? n.width, h: n.h });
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
  };
}

export function archMetrics(n: ArchNode): ArchMetrics {
  return isC4Kind(n.kind) ? c4Metrics(n, n.kind) : legacyMetrics(n);
}
