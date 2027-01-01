import { circleRoom } from './fan.js';
import { catalogFor, fallbackEntry, type CatalogEntry } from '../model/catalog.js';
import type { GeometryParams, ShapeGeometry, StateKind } from '../model/kinds.js';
import { ROWS_RADIUS } from '../render/geometry/paths.js';
import { geometryParams } from '../render/shape-geometry.js';
import { fitLabel, type FittedLabel, type LabelBlock } from '../render/text-fit.js';
import { SHAPE_TEXT, textLook, type TextLook } from '../render/text-style.js';
import { measure, snap, wrap, type TextStyle as MeasureStyle } from '../text.js';
import type { StateNode, Status } from '../types.js';
import { cornersField, fitDiamond, fitEntry, labelBlock, roundedAs, roundedFigure, type Rounded } from './fit.js';
import { showTag, tagWidth } from './tag.js';

export const NAME = { size: 12, weight: 600 } as const;
export const SMALL = { size: 9.5 } as const;
export const COMPOSITE_TITLE = { size: 10, weight: 600, letterSpacing: 0.12, upper: true } as const;
export const NAME_LINE = 15;
export const COMP_LINE = 12;
export const TAG_ROW = 17;
const NAME_MAX = 160;
const COMP_MAX = 190;

export type Activity = 'entry' | 'do' | 'exit';
const ACTIVITIES: Activity[] = ['entry', 'do', 'exit'];

interface Compartment {
  kw: Activity;
  lines: string[];
}

export interface StateMetrics extends Rounded {
  width: number;
  height: number;
  name: string[];
  compartments: Compartment[];
  tag?: Status;
  fit?: FittedLabel;
  blocks?: LabelBlock[];
  geom?: ShapeGeometry;
  params?: GeometryParams;
}

const STATE_ENTRIES = new Map<string, CatalogEntry>();
for (const entry of catalogFor('state')) {
  if (typeof entry.match.kind === 'string') STATE_ENTRIES.set(entry.match.kind, entry);
}

const stateEntry = (kind: StateKind): CatalogEntry => STATE_ENTRIES.get(kind) ?? fallbackEntry('state', kind);

const tagged = (s: Status | undefined): Status | undefined => (showTag(s) ? s : undefined);

export const stateLook = (s: StateNode): TextLook => textLook(s, s.states.length > 0 ? COMPOSITE_TITLE.size : NAME.size);

export function compartments(s: StateNode): Compartment[] {
  const tl = stateLook(s);
  const max = s.w !== undefined ? Math.max(1, s.w - 24) : COMP_MAX * tl.k;
  return ACTIVITIES.flatMap((kw) => {
    const v = s[kw];
    return v ? [{ kw, lines: wrap(`${kw} / ${v}`, max, tl.measure(SMALL)) }] : [];
  });
}

function choiceMetrics(s: StateNode): StateMetrics {
  const entry = stateEntry('choice');
  const floor = entry.size;
  if (!s.label) return { width: Math.max(floor.w, s.w ?? 0), height: Math.max(floor.h, s.h ?? 0), name: [], compartments: [], geom: 'diamond' };
  const blocks = [labelBlock(s.label, textLook(s, SHAPE_TEXT.size))];
  const request = { geometry: 'diamond', params: {}, blocks, floor } as const;
  const fit = fitDiamond(request);
  const w = Math.max(fit.size.w, s.w ?? 0);
  const final = fitLabel({ ...request, requested: { w, h: Math.max(fit.size.h, s.h ?? 0, Math.ceil((w * 2) / 3)) } });
  return { width: final.size.w, height: final.size.h, name: [...(final.lines[0] ?? [])], compartments: [], geom: 'diamond' };
}

/** `fan`: the most transitions that enter it, or that leave it; a bar, a start and an end grow with them. */
export function stateMetrics(s: StateNode, horizontal: boolean, fan: number): StateMetrics {
  const empty = { name: [], compartments: [] };
  const tl = stateLook(s);
  const k = tl.k;
  const name = tl.measure(NAME);
  const small = tl.measure(SMALL);
  const fit = (width: number, height: number): { width: number; height: number } => ({ width: Math.max(width, s.w ?? 0), height: Math.max(height, s.h ?? 0) });
  const room = circleRoom(fan);
  switch (s.kind) {
    case 'start':
      return { ...fit(Math.max(18, room), Math.max(18, room)), ...empty, geom: 'circle-solid' };
    case 'end':
      return { ...fit(Math.max(24, room), Math.max(24, room)), ...empty, geom: 'circle-end' };
    case 'history':
      return { ...fit(26, 26), ...empty, geom: 'ellipse' };
    case 'fork':
    case 'join': {
      const len = Math.max(60, fan * 30);
      return horizontal ? { ...fit(6, len), ...empty } : { ...fit(len, 6), ...empty };
    }
    case 'choice':
      return choiceMetrics(s);
    case 'state': {
      const max = s.w !== undefined ? Math.max(1, s.w - 24) : NAME_MAX * k;
      const names = wrap(s.label ?? s.id, max, name);
      const comps = compartments(s);
      const tag = tagged(s.status);
      const lines = comps.flatMap((c) => c.lines);
      const tw = Math.max(...names.map((l) => measure(l, name)), ...lines.map((l) => measure(l, small)), tag ? tagWidth(tag) : 0);
      const head = names.length * NAME_LINE * k + (tag ? TAG_ROW : 0);
      const body = lines.length > 0 ? 10 + lines.length * COMP_LINE * k : 0;
      const width = snap(Math.max(110, tw + 28));
      const height = snap(Math.max(40, head + body + 20));
      const size = fit(width, height);
      return { ...size, name: names, compartments: comps, tag, ...roundedAs(s, size, lines.length > 0 ? ROWS_RADIUS : undefined) };
    }
    default: {
      const entry = stateEntry(s.kind);
      const params = geometryParams(entry, cornersField(s));
      const blocks = s.label ? [labelBlock(s.label, textLook(s, SHAPE_TEXT.size))] : [];
      const fitted = fitEntry(entry, params, blocks, s);
      return {
        width: fitted.size.w,
        height: fitted.size.h,
        name: [],
        compartments: [],
        fit: fitted,
        blocks,
        geom: entry.geometry,
        params,
        ...roundedFigure(s, entry.geometry, fitted),
      };
    }
  }
}

/** Measure style of a composite's title in its own font and size. */
export const stateTitleStyle = (s: StateNode): MeasureStyle => stateLook(s).measure(COMPOSITE_TITLE);

export function compositePadTop(s: StateNode): number {
  return 38 + compartments(s).reduce((n, c) => n + c.lines.length * COMP_LINE * stateLook(s).k, 0);
}
