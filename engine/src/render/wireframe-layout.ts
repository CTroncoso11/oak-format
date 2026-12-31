import { word } from './lang.js';
import type { WireElement } from '../types.js';
import { dataBox } from '../svg.js';
import { LEAVES, WT, button, buttonWidth, fit, intrinsicWidth, rect, seg, tx, type WireCtx } from './wireframe-controls.js';
import type { Axis } from './geometry.js';

export interface Laid {
  w: number;
  h: number;
  draw: (x: number, y: number, h?: number) => string;
}

export interface Entry {
  el: WireElement;
  path: number[];
}

const GAP = 12;
const MIN_FLEX = 40;
const STRETCH: ReadonlySet<WireElement['kind']> = new Set(['card', 'section', 'column', 'sidebar']);

const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0);

/** JSON path of a control in the spec: screen 0, layout path [2, 1] → `screens.0.elements.2.children.1`. */
export const wirePath = (screen: number, path: readonly number[]): string =>
  [`screens.${screen}`, ...path.map((i, k) => `${k === 0 ? 'elements' : 'children'}.${i}`)].join('.');

export function preferredWidth(el: WireElement, ctx: WireCtx): number | undefined {
  if (typeof el.width === 'number') return el.width;
  if (el.width === 'fill') return undefined;
  return intrinsicWidth(el, ctx);
}

const childEntries = (el: WireElement, path: number[]): Entry[] => el.children.map((c, i) => ({ el: c, path: [...path, i] }));

function node(el: WireElement, path: number[], ctx: WireCtx, w: number, h: number, inner: (x: number, y: number, h: number) => string, axis?: Axis): Laid {
  return {
    w,
    h,
    draw: (x, y, hh = h) => {
      const box = { x, y, width: w, height: hh };
      if (el.note) ctx.notes.push({ box, text: el.note });
      const stack = axis ? ` data-axis="${axis}"` : '';
      return `<g class="oak-node" data-path="${wirePath(ctx.screen, path)}" data-id="${ctx.screen}.${path.join('.')}" ${dataBox(box)}${stack}>${inner(x, y, hh)}</g>`;
    },
  };
}

export function layoutStack(entries: Entry[], w: number, ctx: WireCtx, gap = GAP): Laid {
  const kids = entries.map((e) => layoutElement(e.el, w, ctx, e.path));
  const h = sum(kids.map((k) => k.h)) + gap * Math.max(0, kids.length - 1);
  return {
    w,
    h,
    draw: (x, y) => {
      let cy = y;
      return kids
        .map((k) => {
          const out = k.draw(x, cy, k.h);
          cy += k.h + gap;
          return out;
        })
        .join('');
    },
  };
}

function layoutRow(el: WireElement, w: number, ctx: WireCtx, path: number[]): Laid {
  const kids = el.children;
  const gaps = GAP * Math.max(0, kids.length - 1);
  const pref = kids.map((c) => preferredWidth(c, ctx));
  const fixed = sum(pref.map((p) => p ?? 0));
  const flexN = pref.filter((p) => p === undefined).length;
  const room = w - gaps - flexN * MIN_FLEX;
  const scale = fixed > room && fixed > 0 ? Math.max(0, room) / fixed : 1;
  const share = flexN > 0 ? Math.max(MIN_FLEX, (w - gaps - fixed * scale) / flexN) : 0;
  const laid = kids.map((c, i) => {
    const p = pref[i];
    return layoutElement(c, p === undefined ? share : p * scale, ctx, [...path, i]);
  });
  const h = Math.max(el.height ?? 0, ...laid.map((k) => k.h));
  return node(el, path, ctx, w, h, (x, y, hh) => {
    let cx = x;
    return laid
      .map((k, i) => {
        const stretch = STRETCH.has(kids[i]?.kind ?? 'row');
        const out = k.draw(cx, stretch ? y : y + (hh - k.h) / 2, stretch ? hh : k.h);
        cx += k.w + GAP;
        return out;
      })
      .join('');
  }, 'x');
}

function placeholderBars(w: number, ctx: WireCtx): { h: number; draw: (x: number, y: number) => string } {
  const leaf = LEAVES.text({ kind: 'text', items: [], variant: 'default', children: [] }, w, ctx);
  return { h: leaf.h, draw: (x, y) => leaf.draw(x, y, leaf.h) };
}

function layoutCard(el: WireElement, w: number, ctx: WireCtx, path: number[]): Laid {
  const pad = ctx.device === 'phone' ? 14 : 18;
  const head = el.text ? 30 : 0;
  const innerW = w - 2 * pad;
  const body = el.children.length > 0 ? layoutStack(childEntries(el, path), innerW, ctx, 10) : placeholderBars(innerW, ctx);
  const h = Math.max(el.height ?? 0, 2 * pad + head + body.h);
  return node(el, path, ctx, w, h, (x, y, hh) => {
    let out = rect('wf-card', x, y, w, hh, 8);
    if (el.text) out += tx(x + pad, y + pad + 9, fit(el.text, innerW, WT.h2), 'wf-h2', WT.h2);
    return out + body.draw(x + pad, y + pad + head);
  }, 'y');
}

function layoutSection(el: WireElement, w: number, ctx: WireCtx, path: number[]): Laid {
  const head = el.text ? 32 : 0;
  const body = layoutStack(childEntries(el, path), w, ctx);
  return node(el, path, ctx, w, Math.max(el.height ?? 0, head + body.h), (x, y) => {
    let out = '';
    if (el.text) out += tx(x, y + 9, el.text, 'wf-t-sm wf-t-caps', WT.label) + seg('wf-line', x, y + 22, x + w, y + 22);
    return out + body.draw(x, y + head);
  }, 'y');
}

export function layoutModal(el: WireElement, w: number, ctx: WireCtx, path: number[]): Laid {
  const pad = 20;
  const head = 54;
  const foot = 68;
  const innerW = w - 2 * pad;
  const body = el.children.length > 0 ? layoutStack(childEntries(el, path), innerW, ctx) : placeholderBars(innerW, ctx);
  const actions = el.items.length > 0 ? el.items : ['Cancelar', 'Confirmar'].map(word);
  const h = Math.max(el.height ?? 0, head + pad + body.h + foot);
  return node(el, path, ctx, w, h, (x, y, hh) => {
    let out = rect('wf-card wf-modal', x, y, w, hh, 12);
    out += tx(x + pad, y + head / 2, fit(el.text ?? word('Diálogo'), innerW - 30, WT.h2), 'wf-h2', WT.h2);
    const cx = x + w - pad - 6;
    const cy = y + head / 2;
    out += seg('wf-stroke wf-stroke-strong', cx - 5, cy - 5, cx + 5, cy + 5) + seg('wf-stroke wf-stroke-strong', cx + 5, cy - 5, cx - 5, cy + 5);
    out += seg('wf-line', x, y + head, x + w, y + head);
    out += body.draw(x + pad, y + head + pad);
    const by = y + hh - foot + 16;
    out += seg('wf-line', x, by - 16, x + w, by - 16);
    let bx = x + w - pad;
    [...actions].reverse().forEach((a, k) => {
      const bw = buttonWidth(a, false);
      bx -= bw;
      out += button(a, k === 0 ? (el.variant === 'danger' ? 'danger' : 'primary') : 'ghost', bx, by, bw, 36);
      bx -= 8;
    });
    return out;
  }, 'y');
}

export function layoutElement(el: WireElement, avail: number, ctx: WireCtx, path: number[]): Laid {
  const p = preferredWidth(el, ctx);
  const w = Math.max(0, p === undefined ? avail : Math.min(p, avail));
  const kind = el.kind;
  switch (kind) {
    case 'row':
      return layoutRow(el, w, ctx, path);
    case 'column': {
      const body = layoutStack(childEntries(el, path), w, ctx);
      return node(el, path, ctx, w, Math.max(el.height ?? 0, body.h), (x, y) => body.draw(x, y), 'y');
    }
    case 'card':
      return layoutCard(el, w, ctx, path);
    case 'section':
      return layoutSection(el, w, ctx, path);
    case 'modal':
      return layoutModal(el, w, ctx, path);
    default: {
      const leaf = LEAVES[kind](el, w, ctx);
      return node(el, path, ctx, w, leaf.h, leaf.draw);
    }
  }
}
