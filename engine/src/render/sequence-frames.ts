import type { SeqBlockKind } from '../types.js';
import { dataBox, esc, r, text } from '../svg.js';
import { measure } from '../text.js';
import type { Box } from './geometry.js';

export const TAB_H = 18;
export const SECTION_H = 26;
const TAB_TEXT = { size: 9, weight: 700, letterSpacing: 0.1, upper: true } as const;
export const GUARD_TEXT = { size: 9.5, weight: 600 } as const;
const DIVIDER_TEXT = { size: 9.5, weight: 600 } as const;

export interface Frame {
  path: string;
  kind: SeqBlockKind;
  label?: string;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  sections: { y: number; label?: string; path: string }[];
}

export interface Divider {
  path: string;
  y: number;
  label: string;
}

export const tabWidth = (kind: SeqBlockKind): number => measure(kind, TAB_TEXT) + 18;
export const guardText = (label: string | undefined): string | undefined => (label ? `[${label}]` : undefined);

/** Selectable wrapper of a sequence element: canvas hook keyed by the element's JSON path in the spec. */
export const partGroup = (path: string, box: Box, inner: string): string => `<g class="oak-node sq-step" data-path="${esc(path)}" ${dataBox(box)}>${inner}</g>`;

/** Frame body (painted under the lifelines) and its tab and guards (painted over them), both keyed by the block path. */
export function frameSvg(f: Frame): { back: string; front: string } {
  const tw = tabWidth(f.kind);
  const warn = f.kind === 'critical' || f.kind === 'break' ? ' sq-warn' : '';
  const box: Box = { x: f.x0, y: f.y0, width: f.x1 - f.x0, height: f.y1 - f.y0 };
  let back = `<g class="sq-frame${warn}" data-block="${f.kind}"><rect class="sq-frame-box" x="${r(f.x0)}" y="${r(f.y0)}" width="${r(f.x1 - f.x0)}" height="${r(f.y1 - f.y0)}" rx="4"/>`;
  for (const s of f.sections) back += `<path class="sq-else" d="M${r(f.x0)} ${r(s.y)}H${r(f.x1)}"/>`;
  let out = `<g class="sq-frame${warn}"><path class="sq-tab" d="M${r(f.x0 + 4)} ${r(f.y0)}H${r(f.x0 + tw)}V${r(f.y0 + TAB_H - 6)}L${r(f.x0 + tw - 6)} ${r(f.y0 + TAB_H)}H${r(f.x0)}V${r(f.y0 + 4)}Q${r(f.x0)} ${r(f.y0)} ${r(f.x0 + 4)} ${r(f.y0)}Z"/>`;
  out += text(f.x0 + 8, f.y0 + 12.5, f.kind, 'sq-tab-t');
  const guard = guardText(f.label);
  if (guard) out += text(f.x0 + tw + 8, f.y0 + 13, guard, 'sq-guard');
  for (const s of f.sections) {
    const g = guardText(s.label);
    const hit = `<path class="oak-hit" d="M${r(f.x0)} ${r(s.y)}H${r(f.x1)}"/>`;
    out += partGroup(s.path, { x: f.x0, y: s.y, width: f.x1 - f.x0, height: SECTION_H - 6 }, hit + (g ? text(f.x0 + 8, s.y + 14, g, 'sq-guard') : ''));
  }
  return { back: partGroup(f.path, box, `${back}</g>`), front: partGroup(f.path, box, `${out}</g>`) };
}

export function dividerSvg(d: Divider, area: Box): string {
  const w = measure(d.label, DIVIDER_TEXT) + 24;
  const mid = area.x + area.width / 2;
  let out = `<g class="sq-divider"><path class="sq-div-line" d="M${r(area.x)} ${r(d.y - 2)}H${r(area.x + area.width)}M${r(area.x)} ${r(d.y + 2)}H${r(area.x + area.width)}"/>`;
  out += `<rect class="pill" x="${r(mid - w / 2)}" y="${r(d.y - 10)}" width="${r(w)}" height="20" rx="10"/>${text(mid, d.y + 3.5, d.label, 'sq-div-t', 'middle')}</g>`;
  const hit = `<path class="oak-hit" d="M${r(area.x)} ${r(d.y)}H${r(area.x + area.width)}"/>`;
  return partGroup(d.path, { x: area.x, y: d.y - 10, width: area.width, height: 20 }, hit + out);
}
