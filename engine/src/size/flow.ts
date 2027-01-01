import { catalogEntryOf, catalogFor, fallbackEntry, type CatalogEntry } from '../model/catalog.js';
import type { GeometryParams, ShapeGeometry } from '../model/kinds.js';
import type { JsonObject } from '../model/model.js';
import { geometryParams } from '../render/shape-geometry.js';
import type { FittedLabel, LabelBlock } from '../render/text-fit.js';
import { SHAPE_TEXT, textLook, type TextLook } from '../render/text-style.js';
import type { FlowNode } from '../types.js';
import { circleRoom } from './fan.js';
import { cornersField, fitDiamondEntry, fitEntry, labelBlock, roundedFigure, type Rounded } from './fit.js';
import { showTag } from './tag.js';

const SUB = { size: 9.5, weight: 400 } as const;
const TAG_ROOM = 17;
const ICON_ROOM = 22;

export interface FlowMetrics extends Rounded {
  width: number;
  height: number;
  fit: FittedLabel;
  blocks: LabelBlock[];
  geom: ShapeGeometry;
  params: GeometryParams;
}

const FLOW_ENTRIES = new Map<string, CatalogEntry>();
for (const entry of catalogFor('flow')) {
  if (typeof entry.match.kind === 'string') FLOW_ENTRIES.set(entry.match.kind, entry);
}

function flowEntryFor(n: FlowNode): CatalogEntry {
  const obj: JsonObject = { id: n.id, kind: n.kind };
  if (n.marker !== undefined) obj.marker = n.marker;
  return catalogEntryOf('flow', obj) ?? FLOW_ENTRIES.get(n.kind) ?? fallbackEntry('flow', n.kind);
}

export const flowLook = (n: FlowNode): TextLook => textLook(n, SHAPE_TEXT.size);

function flowParams(entry: CatalogEntry, n: FlowNode): GeometryParams {
  const obj: JsonObject = cornersField(n);
  if (n.marker !== undefined) obj.marker = n.marker;
  const params = geometryParams(entry, obj);
  return n.kind === 'action' && params.radius === undefined ? { ...params, radius: 8 } : params;
}

function fitDecision(n: FlowNode, entry: CatalogEntry, params: GeometryParams, blocks: LabelBlock[]): FittedLabel {
  if (n.w === undefined && n.h === undefined) return fitDiamondEntry(entry, params, blocks);
  const w = Math.max(entry.size.w, n.w ?? 0);
  return fitEntry(entry, params, blocks, { w, h: Math.max(entry.size.h, n.h ?? 0, (w * 2) / 3) });
}

/** `fan`: the most lines that enter it, or that leave it; a start and an end grow with them. */
export function flowMetrics(n: FlowNode, horizontal: boolean, fan = 0): FlowMetrics {
  const entry = flowEntryFor(n);
  const geom = entry.geometry;
  const done = (fit: FittedLabel, blocks: LabelBlock[], params: GeometryParams): FlowMetrics => ({ width: fit.size.w, height: fit.size.h, fit, blocks, geom, params, ...roundedFigure(n, geom, fit) });
  if (n.kind === 'fork') {
    const natural = horizontal ? { w: 8, h: 80 } : { w: 80, h: 8 };
    const params: GeometryParams = { orient: horizontal ? 'v' : 'h' };
    const floor = { w: Math.max(natural.w, n.w ?? 0), h: Math.max(natural.h, n.h ?? 0) };
    return done(fitEntry(entry, params, [], {}, { floor, fixedAspect: false }), [], params);
  }
  const tl = flowLook(n);
  const params = flowParams(entry, n);
  const blocks = [labelBlock(n.label ?? '', tl)];
  if (n.kind === 'decision') return done(fitDecision(n, entry, params, blocks), blocks, params);
  if (n.kind === 'start' || n.kind === 'end') {
    const room = circleRoom(fan);
    const asked = room === 0 ? n : { w: Math.max(room, n.w ?? 0), h: Math.max(room, n.h ?? 0) };
    return done(fitEntry(entry, params, blocks, asked), blocks, params);
  }
  if (n.kind !== 'action') return done(fitEntry(entry, params, blocks, n), blocks, params);
  if (n.sub) blocks.push(labelBlock(n.sub, tl, 't-sm', SUB, 2));
  const reserve = { left: n.icon ? ICON_ROOM : 0, top: showTag(n.status) ? TAG_ROOM : 0 };
  return done(fitEntry(entry, params, blocks, n, { reserve }), blocks, params);
}