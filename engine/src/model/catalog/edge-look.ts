import { EDGE_MARKERS, type EdgeLine, type EdgeMarker } from '../kinds.js';
import type { PartDash, ShapeRole } from '../../render/geometry/types.js';
import { drawGeometry, geometryMarkup } from '../../render/shape-geometry.js';
import type { CatalogEntry, EdgePreset } from './types.js';
import { CLASS_RELATION_LOOK } from './uml-structure.js';
import type { LineEnd } from '../../render/geometry.js';

export interface EdgeLook {
  line: EdgeLine;
  dash: PartDash | undefined;
  dashArray: string | undefined;
  start: EdgeMarker;
  end: EdgeMarker;
}

export interface ShapePartPaint {
  fill: string;
  stroke?: string;
  strokeWidth?: number;
  fillOpacity?: number;
}

const PART_STROKE = 1.3;

/** The panel's surface: thumbs are opaque, so a part in front hides the lines behind it. */
const SURFACE = 'var(--color-white, #ffffff)';

export const SHAPE_PART_PAINT: Readonly<Record<ShapeRole, ShapePartPaint>> = {
  body: { fill: SURFACE, stroke: 'currentColor', strokeWidth: PART_STROKE },
  detail: { fill: 'none', stroke: 'currentColor', strokeWidth: PART_STROKE },
  solid: { fill: 'currentColor' },
  shade: { fill: 'currentColor', fillOpacity: 0.14 },
  light: { fill: SURFACE, stroke: 'currentColor', strokeWidth: 1 },
};

// Read the dash pattern from the renderer markup so core looks and SVG strokes cannot drift.
function rendererDashArray(dash: PartDash): string {
  const markup = geometryMarkup(drawGeometry('rect', { x: 0, y: 0, width: 1, height: 1 }, { params: { dash } }), () => '');
  const found = /stroke-dasharray="([^"]+)"/.exec(markup)?.[1];
  if (found === undefined) throw new Error(`El renderizador no define el trazo ${dash}`);
  return found;
}

export const EDGE_DASH_ARRAYS: Readonly<Record<PartDash, string>> = {
  dashed: rendererDashArray('dashed'),
  dotted: rendererDashArray('dotted'),
};

export const edgeDashArray = (dash: PartDash | undefined): string | undefined => (dash === undefined ? undefined : EDGE_DASH_ARRAYS[dash]);

export function fieldString(entry: CatalogEntry, key: string): string | undefined {
  const fromCreate = entry.create?.fields[key];
  if (typeof fromCreate === 'string') return fromCreate;
  const fromParams = entry.params?.[key];
  return typeof fromParams === 'string' ? fromParams : undefined;
}

export function entryDash(entry: CatalogEntry): PartDash | undefined {
  const line = fieldString(entry, 'line') ?? fieldString(entry, 'dash');
  return line === 'dashed' || line === 'dotted' ? line : undefined;
}

export function markerOf(entry: CatalogEntry, side: LineEnd): EdgeMarker {
  const explicit = fieldString(entry, side);
  if (explicit && (EDGE_MARKERS as readonly string[]).includes(explicit)) return explicit as EdgeMarker;
  if (side === 'end' && fieldString(entry, 'kind') === 'arrow') return 'arrow';
  return 'none';
}

function makeEdgeLook(line: EdgeLine | undefined, start: EdgeMarker | undefined, end: EdgeMarker | undefined): EdgeLook {
  const resolved = line ?? 'solid';
  const dash = resolved === 'dashed' || resolved === 'dotted' ? resolved : undefined;
  return {
    line: resolved,
    dash,
    dashArray: edgeDashArray(dash),
    start: start ?? 'none',
    end: end ?? 'none',
  };
}

export function catalogEdgeLook(entry: CatalogEntry): EdgeLook {
  return makeEdgeLook(entryDash(entry), markerOf(entry, 'start'), markerOf(entry, 'end'));
}

export function presetEdgeLook(preset: EdgePreset): EdgeLook {
  const look = preset.relation ? CLASS_RELATION_LOOK[preset.relation] : undefined;
  const line = look?.line ?? preset.edge?.line;
  const start = look?.start ?? preset.edge?.start;
  const end = look?.end ?? preset.edge?.end;
  return makeEdgeLook(line, start, end);
}
