import { catalogFor, fallbackEntry, type CatalogEntry } from '../model/catalog.js';
import { ER_STEREOTYPES, type GeometryParams, type ShapeGeometry } from '../model/kinds.js';
import { MODEL_LANGS } from '../i18n/model.js';
import { drawLang } from '../words.js';
import { ROWS_RADIUS } from '../render/geometry/paths.js';
import { geometryParams } from '../render/shape-geometry.js';
import type { FittedLabel, LabelBlock } from '../render/text-fit.js';
import { SHAPE_TEXT, headerInk, textLook, type TextLook } from '../render/text-style.js';
import { measure, snap } from '../text.js';
import type { ErColumn, ErEntity } from '../types.js';
import { cornersField, fitEntry, labelBlock, roundedAs, roundedFigure, type Rounded } from './fit.js';
import { showTag, tagWidth } from './tag.js';

const HEAD = 30;
export const ROW = 19;
export const NOTE_H = 11;
export const PAD = 10;
export const BADGE_W = 20;
const MIN_W = 170;
export const TITLE = { size: 12.5, weight: 600 } as const;
export const PHYS = { size: 9, mono: true } as const;
export const COL = { size: 10.5 } as const;
export const COL_PK = { size: 10.5, weight: 600 } as const;
export const TYPE = { size: 9, mono: true } as const;
export const NOTE = { size: 8.5 } as const;

const ER_ENTRIES = new Map<string, CatalogEntry>();
for (const entry of catalogFor('er')) {
  if (typeof entry.match.kind === 'string') ER_ENTRIES.set(entry.match.kind, entry);
}

const erEntry = (kind: string): CatalogEntry => ER_ENTRIES.get(kind) ?? fallbackEntry('er', kind);

export interface EntityMetrics extends Rounded {
  width: number;
  height: number;
  title: string;
  phys?: string;
  /** The small word of a view or a routine, between guillemets. */
  mark?: string;
  keyed: boolean;
  typeX: number;
  head: number;
  chen?: Rounded & {
    geom: ShapeGeometry;
    params: GeometryParams;
    blocks: LabelBlock[];
    fit: FittedLabel;
  };
}

export const erLook = (e: ErEntity): TextLook => textLook(e, TITLE.size, headerInk(e));
const headHeight = (k: number): number => Math.max(HEAD, Math.round(TITLE.size * k + 14));

export const rowHeight = (c: ErColumn): number => ROW + (c.note ? NOTE_H : 0);
export const typeText = (c: ErColumn): string => (c.type ?? '') + (c.nullable ? '?' : '');

function markOf(e: ErEntity): string | undefined {
  if (e.kind !== 'view' && e.kind !== 'routine') return undefined;
  const said = e.stereotype ?? e.kind;
  const known = ER_STEREOTYPES.find((s) => s === said);
  const [es, en] = MODEL_LANGS;
  return `«${known ? (drawLang() === 'en' ? en : es).stereotypes[known] : said}»`;
}

function chenMetrics(e: ErEntity): EntityMetrics {
  const kind = e.kind ?? 'entity';
  const entry = erEntry(kind);
  const geom = entry.geometry;
  const params = geometryParams(entry, cornersField(e));
  const title = e.label ?? e.id;
  const tl = textLook(e, SHAPE_TEXT.size);
  const cls = `t-lbl${entry.text?.underline ? ' cls-static' : ''}${entry.text?.italic ? ' cls-italic' : ''}`;
  const blocks = [labelBlock(title, tl, cls)];
  const fit = fitEntry(entry, params, blocks, e);
  return {
    width: fit.size.w,
    height: fit.size.h,
    title,
    keyed: false,
    typeX: 0,
    head: 0,
    chen: { geom, params, blocks, fit, ...roundedFigure(e, geom, fit) },
  };
}

export function erMetrics(e: ErEntity): EntityMetrics {
  const mark = markOf(e);
  if (e.kind !== undefined && e.kind !== 'entity' && mark === undefined) return chenMetrics(e);
  const title = e.label ?? e.id;
  const phys = e.label && e.label.toLowerCase() !== e.id.toLowerCase() ? e.id : undefined;
  const keyed = e.columns.some((c) => c.key);
  const nameX = PAD + (keyed ? BADGE_W + 7 : 0);
  const nameW = Math.max(0, ...e.columns.map((c) => measure(c.name, c.key === 'pk' ? COL_PK : COL)));
  const typeW = Math.max(0, ...e.columns.map((c) => measure(typeText(c), TYPE)));
  const noteW = Math.max(0, ...e.columns.map((c) => (c.note ? measure(c.note, NOTE) : 0)));
  const typeX = nameX + nameW + (typeW > 0 ? 18 : 0);
  const tl = erLook(e);
  const head = PAD + measure(title, tl.measure(TITLE)) + (phys ? 8 + measure(phys, tl.measure(PHYS)) : 0) + (mark ? 12 + measure(mark, tl.measure(PHYS)) : 0) + (showTag(e.status) ? 12 + tagWidth(e.status) : 0) + PAD;
  const naturalWidth = snap(Math.max(MIN_W, head, typeX + typeW + PAD, nameX + noteW + PAD));
  const body = e.columns.length > 0 ? 8 + e.columns.reduce((sum, c) => sum + rowHeight(c), 0) : 14;
  const headH = headHeight(tl.k);
  const width = Math.max(naturalWidth, e.w ?? 0);
  const height = Math.max(headH + body, e.h ?? 0);
  return { width, height, title, phys, mark, keyed, typeX, head: headH, ...roundedAs(e, { width, height }, ROWS_RADIUS) };
}
