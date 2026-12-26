import { PARAM_FIELDS, type GeometryParams, type GeometryParamValue, type ShapeGeometry } from '../model/kinds.js';
import type { Size } from '../model/edit/placement.js';
import type { JsonObject } from '../model/model.js';
import { r, type Box } from './geometry.js';
import { ADVANCED_GEOMETRY } from './geometry/advanced.js';
import { BPMN_GEOMETRY } from './geometry/bpmn.js';
import { C4_GEOMETRY } from './geometry/c4.js';
import { CORE_GEOMETRY } from './geometry/core.js';
import { ER_GEOMETRY } from './geometry/er.js';
import { FLOWCHART_GEOMETRY } from './geometry/flowchart.js';
import { GENERAL_GEOMETRY } from './geometry/general.js';
import { insetBox, minimalAxis, placeholderRecipe } from './geometry/paths.js';
import { UML_BEHAVIOR_GEOMETRY } from './geometry/uml-behavior.js';
import { UML_STRUCTURE_GEOMETRY } from './geometry/uml-structure.js';
import type { GeometryBuild, GeometryRecipe, PartDash, ShapePart, ShapeRole } from './geometry/types.js';

export type { ShapeRole, ShapePart, GeometryRecipe, TextFit } from './geometry/types.js';

export interface DrawOptions {
  rx?: number;
  params?: GeometryParams;
  text?: Size;
}

export interface ShapeDrawing {
  parts: readonly ShapePart[];
  body: number | undefined;
  outline: string;
  inner: Box;
}

const RECIPES: Readonly<Record<ShapeGeometry, GeometryRecipe>> = {
  ...CORE_GEOMETRY,
  ...GENERAL_GEOMETRY,
  ...FLOWCHART_GEOMETRY,
  ...UML_STRUCTURE_GEOMETRY,
  ...UML_BEHAVIOR_GEOMETRY,
  ...C4_GEOMETRY,
  ...ER_GEOMETRY,
  ...BPMN_GEOMETRY,
  ...ADVANCED_GEOMETRY,
};

export function recipeOf(g: ShapeGeometry): GeometryRecipe {
  return RECIPES[g] ?? placeholderRecipe();
}

const dashOf = (v: GeometryParamValue | undefined): PartDash | undefined => (v === 'dashed' || v === 'dotted' ? v : undefined);

function withBodyDash(built: GeometryBuild, body: number | undefined, dash: PartDash | undefined): readonly ShapePart[] {
  if (dash === undefined || body === undefined) return built.parts;
  return built.parts.map((p, i) => (i === body && p.tag !== 'glyph' ? { ...p, dash } : p));
}

export function drawGeometry(g: ShapeGeometry, b: Box, opts: DrawOptions = {}): ShapeDrawing {
  const params: GeometryParams = {
    ...(opts.params ?? {}),
    ...(opts.rx !== undefined ? { radius: opts.rx } : {}),
  };
  const recipe = recipeOf(g);
  const built = recipe.build({ box: b, params, ...(opts.text !== undefined ? { text: opts.text } : {}) });
  const [left, top, right, bottom] = built.inset;
  const dash = dashOf(params.dash);
  return {
    parts: withBodyDash(built, built.body, dash),
    body: built.body,
    outline: built.outline,
    inner: insetBox(b, left, top, right, bottom),
  };
}

function innerAt(g: ShapeGeometry, w: number, h: number, params?: GeometryParams): Box {
  return drawGeometry(g, { x: 0, y: 0, width: w, height: h }, { params }).inner;
}

function holds(g: ShapeGeometry, w: number, h: number, text: Size, params?: GeometryParams): boolean {
  const inner = innerAt(g, w, h, params);
  return inner.width >= text.w - 0.01 && inner.height >= text.h - 0.01;
}

export function fitGeometry(g: ShapeGeometry, text: Size, floor: Size, params?: GeometryParams): Size {
  const floorW = Math.max(0, floor.w);
  const floorH = Math.max(0, floor.h);
  if (holds(g, floorW, floorH, text, params)) return { w: floorW, h: floorH };
  let w = Math.max(1, floorW);
  let h = Math.max(1, floorH);
  for (let i = 0; i < 16; i++) {
    let changed = false;
    if (innerAt(g, w, h, params).width < text.w - 0.01) {
      const hit = minimalAxis(w, text.w, (v) => innerAt(g, v, h, params).width);
      if (hit.ok) {
        w = hit.value;
        changed = true;
      }
    }
    if (innerAt(g, w, h, params).height < text.h - 0.01) {
      const hit = minimalAxis(h, text.h, (v) => innerAt(g, w, v, params).height);
      if (hit.ok) {
        h = hit.value;
        changed = true;
      }
    }
    if (!changed) break;
    if (holds(g, w, h, text, params)) break;
  }
  let outW = Math.max(floorW, Math.ceil(w));
  let outH = Math.max(floorH, Math.ceil(h));
  if (!holds(g, outW, outH, text, params)) {
    let lo = 0;
    let hi = 8;
    let steps = 0;
    while (!holds(g, outW + hi, outH + hi, text, params) && steps < 20) {
      lo = hi;
      hi *= 2;
      steps++;
    }
    for (let i = 0; i < 32; i++) {
      const mid = (lo + hi) / 2;
      if (holds(g, outW + mid, outH + mid, text, params)) hi = mid;
      else lo = mid;
    }
    outW = Math.ceil(outW + hi);
    outH = Math.ceil(outH + hi);
  }
  for (let i = 0; i < 4 && !holds(g, outW, outH, text, params); i++) {
    outW += 1;
    outH += 1;
  }
  return { w: outW, h: outH };
}

const XML: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const xml = (s: string): string => s.replace(/[&<>"]/g, (c) => XML[c] ?? c);

/** The dashes of a free shape or a free arrow by their name. */
export const dashArray = (dash: PartDash): string => (dash === 'dashed' ? '6 4' : '1.5 3');

function partAttrs(p: ShapePart): string {
  const attrs = ['stroke-linejoin="round"', 'stroke-linecap="round"'];
  if (p.role === 'detail') attrs.push('vector-effect="non-scaling-stroke"');
  if (p.tag !== 'glyph' && p.dash) attrs.push(`stroke-dasharray="${dashArray(p.dash)}"`);
  return attrs.join(' ');
}

function markupPart(p: ShapePart, cls: (role: ShapeRole) => string, marked: boolean): string {
  const mark = marked ? ' data-body' : '';
  const c = cls(p.role);
  const attrs = partAttrs(p);
  switch (p.tag) {
    case 'path':
      return `<path class="${c}" d="${p.d}" ${attrs}${mark}/>`;
    case 'rect':
      return `<rect class="${c}" x="${r(p.x)}" y="${r(p.y)}" width="${r(p.w)}" height="${r(p.h)}" rx="${r(p.rx)}" ${attrs}${mark}/>`;
    case 'ellipse':
      return `<ellipse class="${c}" cx="${r(p.cx)}" cy="${r(p.cy)}" rx="${r(p.rx)}" ry="${r(p.ry)}" ${attrs}${mark}/>`;
    case 'glyph':
      return `<text x="${r(p.x)}" y="${r(p.y)}" class="${c} oak-glyph" font-size="${r(p.size)}" text-anchor="middle" dominant-baseline="central"${p.bold ? ' font-weight="700"' : ''} ${attrs}${mark}>${xml(p.text)}</text>`;
  }
}

export function geometryMarkup(d: ShapeDrawing, cls: (role: ShapeRole) => string): string {
  const parts = d.parts.map((p, i) => markupPart(p, cls, d.body === i)).join('');
  const hidden =
    d.body === undefined
      ? `<path class="oak-body" data-body d="${d.outline}" stroke-linejoin="round" stroke-linecap="round"/>`
      : '';
  return parts + hidden;
}

export function geometryParams(entry: { params?: GeometryParams } | undefined, obj: JsonObject): GeometryParams {
  const out: Record<string, GeometryParamValue> = { ...(entry?.params ?? {}) };
  for (const key of PARAM_FIELDS) {
    const value = obj[key];
    if (Array.isArray(value) && value.every((item) => typeof item === 'string')) out[key] = value.join(',');
    else if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') out[key] = value;
  }
  return out;
}
