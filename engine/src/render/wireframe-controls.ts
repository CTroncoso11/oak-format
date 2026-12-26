import { word } from './lang.js';
import type { WireControl, WireDevice, WireElement } from '../types.js';
import { icon, r, text, type Anchor } from '../svg.js';
import { measure, wrap, type TextStyle } from '../text.js';
import type { Box } from './geometry.js';

export type LeafControl = Exclude<WireControl, 'row' | 'column' | 'card' | 'section' | 'modal'>;
export type Variant = WireElement['variant'];

export interface NoteAnchor {
  box: Box;
  text: string;
}

export interface WireCtx {
  device: WireDevice;
  screen: number;
  notes: NoteAnchor[];
}

export interface Leaf {
  h: number;
  draw: (x: number, y: number, h: number) => string;
}

export const WT = {
  body: { size: 12 },
  strong: { size: 12, weight: 700 },
  sm: { size: 10.5 },
  label: { size: 11, weight: 700 },
  btn: { size: 12.5, weight: 700 },
  h1: { size: 22, weight: 700 },
  h1sm: { size: 18, weight: 700 },
  h2: { size: 15, weight: 700 },
  badge: { size: 10, weight: 700 },
} satisfies Record<string, TextStyle>;

const compact = (ctx: WireCtx): boolean => ctx.device === 'phone';

export function rect(cls: string, x: number, y: number, w: number, h: number, rx = 0): string {
  return `<rect class="${cls}" x="${r(x)}" y="${r(y)}" width="${r(Math.max(0, w))}" height="${r(Math.max(0, h))}"${rx ? ` rx="${r(rx)}"` : ''}/>`;
}

export const seg = (cls: string, x1: number, y1: number, x2: number, y2: number): string =>
  `<path class="${cls}" d="M${r(x1)} ${r(y1)}L${r(x2)} ${r(y2)}"/>`;

export const circle = (cls: string, cx: number, cy: number, rad: number): string =>
  `<circle class="${cls}" cx="${r(cx)}" cy="${r(cy)}" r="${r(rad)}"/>`;

export function tx(x: number, yc: number, content: string, cls: string, style: TextStyle, anchor: Anchor = 'start'): string {
  return text(x, yc + style.size * 0.35, content, cls, anchor);
}

export function fit(value: string, max: number, style: TextStyle): string {
  if (measure(value, style) <= max) return value;
  let out = value;
  while (out.length > 1 && measure(`${out}…`, style) > max) out = out.slice(0, -1);
  return `${out.trimEnd()}…`;
}

const chevron = (cls: string, cx: number, cy: number, dir: 'down' | 'right' | 'left', s = 4): string => {
  const d =
    dir === 'down'
      ? `M${r(cx - s)} ${r(cy - s / 2)}L${r(cx)} ${r(cy + s / 2)}L${r(cx + s)} ${r(cy - s / 2)}`
      : dir === 'right'
        ? `M${r(cx - s / 2)} ${r(cy - s)}L${r(cx + s / 2)} ${r(cy)}L${r(cx - s / 2)} ${r(cy + s)}`
        : `M${r(cx + s / 2)} ${r(cy - s)}L${r(cx - s / 2)} ${r(cy)}L${r(cx + s / 2)} ${r(cy + s)}`;
  return `<path class="${cls}" d="${d}"/>`;
};

export const checkMark = (cx: number, cy: number, s: number): string =>
  `<path class="wf-check" d="M${r(cx - s * 0.45)} ${r(cy)}L${r(cx - s * 0.1)} ${r(cy + s * 0.35)}L${r(cx + s * 0.5)} ${r(cy - s * 0.35)}"/>`;

function glyph(name: string | undefined, x: number, y: number, size: number, cls: string): string {
  const drawn = name ? icon(name, x, y, size, cls) : '';
  return drawn || rect('wf-fill-2', x + size * 0.1, y + size * 0.1, size * 0.8, size * 0.8, size * 0.2);
}

const ARROWS: Record<string, 'left' | 'right'> = { '‹': 'left', '›': 'right', '<': 'left', '>': 'right' };

const cells = (row: string): string[] => row.split('|').map((c) => c.trim());

/* ---------- Buttons ---------- */

const BTN_H = { phone: 44, tablet: 40, desktop: 36 } satisfies Record<WireDevice, number>;

export function buttonWidth(label: string, withIcon: boolean): number {
  return Math.max(72, measure(label, WT.btn) + 32 + (withIcon ? 22 : 0));
}

export function button(label: string, variant: Variant, x: number, y: number, w: number, h: number, iconName?: string): string {
  const onDark = variant === 'primary' || variant === 'danger';
  let out = rect(`wf-btn wf-btn-${variant}`, x, y, w, h, 6);
  const tw = measure(label, WT.btn) + (iconName ? 22 : 0);
  let cx = x + (w - tw) / 2;
  if (iconName) {
    out += icon(iconName, cx, y + h / 2 - 8, 16, onDark ? 'ic-w' : 'ic');
    cx += 22;
  }
  return out + tx(cx, y + h / 2, label, `wf-btnt wf-btnt-${variant}`, WT.btn);
}

/* ---------- Leaf controls ---------- */

type Builder = (el: WireElement, w: number, ctx: WireCtx) => Leaf;

const FIELD_DEFAULT: Record<'input' | 'textarea' | 'select' | 'search' | 'datepicker', string> = {
  input: 'Escribe aquí…',
  textarea: 'Escribe un comentario…',
  select: 'Selecciona una opción',
  search: 'Buscar…',
  datepicker: 'dd/mm/aaaa',
};

function field(el: WireElement, w: number, ctx: WireCtx, kind: keyof typeof FIELD_DEFAULT): Leaf {
  const label = el.items[0];
  const labelH = label ? 20 : 0;
  const fh = kind === 'textarea' ? (el.height ?? 88) : compact(ctx) ? 44 : 38;
  return {
    h: labelH + fh,
    draw: (x, y) => {
      let out = label ? tx(x, y + 7, label, 'wf-t-label', WT.label) : '';
      const fy = y + labelH;
      const pill = kind === 'search';
      out += rect('wf-field', x, fy, w, fh, pill ? fh / 2 : 6);
      const ph = el.text ?? word(FIELD_DEFAULT[kind]);
      let left = x + 12;
      let right = x + w - 12;
      if (pill) {
        out += icon('search', x + 12, fy + fh / 2 - 8, 16, 'wf-ic');
        left += 24;
      }
      if (kind === 'select') {
        out += chevron('wf-stroke', x + w - 16, fy + fh / 2, 'down');
        right -= 18;
      }
      if (kind === 'datepicker') {
        const cx = x + w - 24;
        const cy = fy + fh / 2 - 7;
        out += rect('wf-glyph', cx, cy + 2, 14, 12, 2) + seg('wf-stroke', cx, cy + 6, cx + 14, cy + 6);
        out += seg('wf-stroke', cx + 4, cy, cx + 4, cy + 3) + seg('wf-stroke', cx + 10, cy, cx + 10, cy + 3);
        right -= 22;
      }
      const cls = el.text && kind !== 'search' ? 'wf-t' : 'wf-t-ph';
      if (kind === 'textarea') {
        const lines = wrap(ph, w - 24, WT.body).slice(0, Math.max(1, Math.floor((fh - 16) / 16)));
        lines.forEach((l, i) => {
          out += tx(left, fy + 16 + i * 16, l, cls, WT.body);
        });
        out += seg('wf-stroke', x + w - 12, fy + fh - 5, x + w - 5, fy + fh - 12) + seg('wf-stroke', x + w - 8, fy + fh - 5, x + w - 5, fy + fh - 8);
      } else {
        out += tx(left, fy + fh / 2, fit(ph, right - left, WT.body), cls, WT.body);
      }
      return out;
    },
  };
}

function choice(el: WireElement, w: number, kind: 'checkbox' | 'radio'): Leaf {
  const options = el.items.length > 0 ? el.items : [el.text ?? word('Opción')];
  const rowH = 26;
  return {
    h: options.length * rowH,
    draw: (x, y) =>
      options
        .map((opt, i) => {
          const on = i === 0 && el.checked === true;
          const cy = y + i * rowH + rowH / 2;
          let out =
            kind === 'checkbox'
              ? rect(on ? 'wf-box-on' : 'wf-field', x, cy - 8, 16, 16, 3) + (on ? checkMark(x + 8, cy, 10) : '')
              : circle(on ? 'wf-field wf-radio-on' : 'wf-field', x + 8, cy, 8) + (on ? circle('wf-primary', x + 8, cy, 4) : '');
          out += tx(x + 24, cy, fit(opt, w - 24, WT.body), 'wf-t', WT.body);
          return out;
        })
        .join(''),
  };
}

function media(el: WireElement, w: number, ratio: number, min: number, max: number): number {
  return el.height ?? Math.round(Math.min(max, Math.max(min, w * ratio)));
}

function nested(x: number, y: number, w: number, h: number, body: string): string {
  return `<svg x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}" viewBox="0 0 ${r(w)} ${r(h)}" overflow="hidden">${body}</svg>`;
}

const listRow = (item: string): { title: string; sub?: string; value?: string } => {
  const [title = '', sub, value] = cells(item);
  return { title, sub: sub || undefined, value: value || undefined };
};

function tableColumns(rows: string[][], w: number): number[] {
  const n = Math.max(...rows.map((row) => row.length));
  const natural = Array.from({ length: n }, (_, c) => Math.max(60, ...rows.map((row) => measure(row[c] ?? '', WT.strong) + 24)));
  const total = natural.reduce((a, b) => a + b, 0);
  return natural.map((v) => (v / total) * w);
}

const BADGE_CELL = /^\[(.+)\]$/;

function badge(label: string, variant: Variant, x: number, yc: number): string {
  const bw = measure(label, WT.badge) + 18;
  return rect(`wf-badge wf-badge-${variant}`, x, yc - 11, bw, 22, 11) + tx(x + bw / 2, yc, label, `wf-badget wf-badget-${variant}`, WT.badge, 'middle');
}

const BADGE_VARIANT: Record<string, Variant> = {
  pagado: 'primary',
  activo: 'primary',
  completado: 'primary',
  entregado: 'primary',
  pendiente: 'secondary',
  'en curso': 'secondary',
  rechazado: 'danger',
  cancelado: 'danger',
  error: 'danger',
};

const ALERT_ICON: Record<Variant, { name: string; cls: string }> = {
  default: { name: 'alert', cls: 'ic' },
  primary: { name: 'check', cls: 'wf-ic-ok' },
  secondary: { name: 'alert', cls: 'ic-prop' },
  danger: { name: 'alert', cls: 'ic-risk' },
  ghost: { name: 'alert', cls: 'wf-ic' },
};

function textBars(n: number, x: number, y: number, w: number): string {
  const widths = [1, 0.94, 0.88, 0.97, 0.62];
  return Array.from({ length: n }, (_, i) => rect('wf-bar', x, y + i * 14 + 3, w * (i === n - 1 && n > 1 ? 0.62 : (widths[i % 4] ?? 1)), 7, 3.5)).join('');
}

export const LEAVES: Record<LeafControl, Builder> = {
  navbar: (el, w, ctx) => {
    const h = compact(ctx) ? 52 : 60;
    return {
      h,
      draw: (x, y) => {
        let out = rect('wf-screen', x, y, w, h) + seg('wf-line', x, y + h, x + w, y + h);
        const pad = compact(ctx) ? 16 : 24;
        out += el.icon ? glyph(el.icon, x + pad, y + h / 2 - 11, 22, 'ic') : rect('wf-primary', x + pad, y + h / 2 - 11, 22, 22, 6);
        out += tx(x + pad + 32, y + h / 2, el.text ?? 'Marca', 'wf-t-strong wf-t-brand', WT.h2);
        if (compact(ctx)) {
          for (let k = -1; k <= 1; k++) out += seg('wf-stroke wf-stroke-strong', x + w - pad - 18, y + h / 2 + k * 6, x + w - pad, y + h / 2 + k * 6);
          return out;
        }
        out += circle('wf-fill-2', x + w - pad - 16, y + h / 2, 16);
        let ix = x + w - pad - 48;
        const items = el.items.map((it, i) => ({ it, i, tw: measure(it, i === 0 ? WT.strong : WT.body) })).reverse();
        for (const { it, i, tw } of items) {
          ix -= tw;
          out += tx(ix, y + h / 2, it, i === 0 ? 'wf-t-strong wf-t-brand' : 'wf-t', i === 0 ? WT.strong : WT.body);
          if (i === 0) out += seg('wf-accent-line', ix, y + h - 2, ix + tw, y + h - 2);
          ix -= 28;
        }
        return out;
      },
    };
  },

  sidebar: (el, w) => {
    const items = el.items.length > 0 ? el.items : ['Inicio', 'Reportes', 'Configuración'].map(word);
    const head = el.text ? 52 : 12;
    return {
      h: head + items.length * 38 + 16,
      draw: (x, y, h) => {
        let out = rect('wf-side', x, y, w, h) + seg('wf-line', x + w, y, x + w, y + h);
        if (el.text) out += tx(x + 20, y + 28, el.text, 'wf-t-sm wf-t-caps', WT.label);
        items.forEach((it, i) => {
          const iy = y + head + i * 38;
          const active = i === 0;
          if (active) out += rect('wf-active-bg', x + 10, iy + 2, w - 20, 34, 6) + rect('wf-accent', x + 10, iy + 9, 3, 20, 1.5);
          out += rect(active ? 'wf-primary' : 'wf-fill-2', x + 24, iy + 12, 14, 14, 3);
          out += tx(x + 48, iy + 19, fit(it, w - 60, WT.body), active ? 'wf-t-strong wf-t-brand' : 'wf-t', active ? WT.strong : WT.body);
        });
        return out;
      },
    };
  },

  header: (el, w, ctx) => {
    const style = compact(ctx) ? WT.h1sm : WT.h1;
    const actions = el.items;
    return {
      h: compact(ctx) ? 40 : 48,
      draw: (x, y, h) => {
        let bx = x + w;
        let out = '';
        const bh = compact(ctx) ? 36 : 34;
        [...actions].reverse().forEach((a, k) => {
          const bw = buttonWidth(a, false);
          if (bx - bw < x + w * 0.45) return;
          bx -= bw;
          out += button(a, k === 0 ? 'primary' : 'default', bx, y + (h - bh) / 2, bw, bh);
          bx -= 10;
        });
        return tx(x, y + h / 2, fit(el.text ?? 'Encabezado', bx - x - 12, style), compact(ctx) ? 'wf-h1-sm' : 'wf-h1', style) + out;
      },
    };
  },

  footer: (el, w, ctx) => {
    const tabBar = compact(ctx) && el.items.length > 0;
    const h = tabBar ? 60 : 48;
    return {
      h,
      draw: (x, y) => {
        let out = rect(tabBar ? 'wf-screen' : 'wf-side', x, y, w, h) + seg('wf-line', x, y, x + w, y);
        if (tabBar) {
          const slot = w / el.items.length;
          el.items.forEach((it, i) => {
            const cx = x + slot * (i + 0.5);
            const on = i === 0;
            out += rect(on ? 'wf-primary' : 'wf-fill-2', cx - 10, y + 10, 20, 20, 6);
            out += tx(cx, y + 43, fit(it, slot - 6, WT.sm), on ? 'wf-t-sm wf-t-brand wf-t-bold' : 'wf-t-sm', WT.sm, 'middle');
          });
          return out;
        }
        const pad = compact(ctx) ? 16 : 24;
        out += tx(compact(ctx) ? x + w / 2 : x + pad, y + h / 2, el.text ?? '© 2026 Empresa', 'wf-t-sm', WT.sm, compact(ctx) ? 'middle' : 'start');
        let ix = x + w - pad;
        for (const it of [...el.items].reverse()) {
          ix -= measure(it, WT.sm);
          out += tx(ix, y + h / 2, it, 'wf-t-sm wf-t-link', WT.sm);
          ix -= 20;
        }
        return out;
      },
    };
  },

  tabs: (el, w) => {
    const items = el.items.length > 0 ? el.items : [1, 2, 3].map((n) => `${word('Pestaña')} ${n}`);
    return {
      h: 40,
      draw: (x, y) => {
        let out = seg('wf-line', x, y + 39, x + w, y + 39);
        let ix = x;
        items.forEach((it, i) => {
          const tw = measure(it, i === 0 ? WT.strong : WT.body);
          if (ix + tw > x + w) return;
          out += tx(ix + 4, y + 19, it, i === 0 ? 'wf-t-strong wf-t-brand' : 'wf-t wf-t-muted', i === 0 ? WT.strong : WT.body);
          if (i === 0) out += seg('wf-accent-line', ix + 2, y + 38, ix + tw + 6, y + 38);
          ix += tw + 32;
        });
        return out;
      },
    };
  },

  breadcrumb: (el) => {
    const items = el.items.length > 0 ? el.items : ['Inicio', 'Sección', 'Página'].map(word);
    return {
      h: 20,
      draw: (x, y) => {
        let out = '';
        let ix = x;
        items.forEach((it, i) => {
          const last = i === items.length - 1;
          out += tx(ix, y + 10, it, last ? 'wf-t-strong' : 'wf-t wf-t-link-plain', last ? WT.strong : WT.body);
          ix += measure(it, last ? WT.strong : WT.body);
          if (!last) {
            out += chevron('wf-stroke', ix + 10, y + 10, 'right', 3.5);
            ix += 20;
          }
        });
        return out;
      },
    };
  },

  menu: (el, w) => {
    const items = el.items.length > 0 ? el.items : ['Editar', 'Duplicar', 'Eliminar'].map(word);
    const head = el.text ? 26 : 0;
    return {
      h: head + items.length * 34 + 12,
      draw: (x, y, h) => {
        let out = rect('wf-card', x, y, w, h, 8);
        if (el.text) out += tx(x + 14, y + 19, el.text, 'wf-t-sm wf-t-caps', WT.label);
        items.forEach((it, i) => {
          const iy = y + 6 + head + i * 34;
          if (i === 0) out += rect('wf-active-bg', x + 6, iy, w - 12, 34, 5);
          out += rect('wf-fill-2', x + 16, iy + 10, 14, 14, 3);
          out += tx(x + 40, iy + 17, fit(it, w - 52, WT.body), i === 0 ? 'wf-t-strong' : 'wf-t', i === 0 ? WT.strong : WT.body);
        });
        return out;
      },
    };
  },

  pagination: (el) => {
    const items = el.items.length > 0 ? el.items : ['‹', '1', '2', '3', '…', '12', '›'];
    const active = Math.max(0, items.findIndex((i) => /^\d+$/.test(i)));
    return {
      h: 32,
      draw: (x, y) => {
        let out = '';
        let ix = x;
        items.forEach((it, i) => {
          const bw = Math.max(32, measure(it, WT.strong) + 18);
          if (it !== '…') out += rect(i === active ? 'wf-primary' : 'wf-field', ix, y, bw, 32, 6);
          const arrow = ARROWS[it];
          if (arrow) out += chevron('wf-stroke wf-stroke-strong', ix + bw / 2, y + 16, arrow, 4);
          else out += tx(ix + bw / 2, y + 16, it, i === active ? 'wf-t-strong wf-t-w' : 'wf-t', i === active ? WT.strong : WT.body, 'middle');
          ix += bw + 6;
        });
        return out;
      },
    };
  },

  stepper: (el, w) => {
    const items = el.items.length > 0 ? el.items : ['Carrito', 'Envío', 'Pago', 'Confirmación'].map(word);
    const n = items.length;
    const current = el.value !== undefined ? Math.round((el.value / 100) * (n - 1)) : 0;
    return {
      h: 54,
      draw: (x, y) => {
        const slot = w / n;
        let out = '';
        for (let i = 0; i < n - 1; i++) {
          const a = x + slot * (i + 0.5) + 15;
          const b = x + slot * (i + 1.5) - 15;
          out += seg(i < current ? 'wf-step-line-done' : 'wf-step-line', a, y + 14, b, y + 14);
        }
        items.forEach((it, i) => {
          const cx = x + slot * (i + 0.5);
          const state = i < current ? 'done' : i === current ? 'cur' : 'next';
          out += circle(`wf-step-${state}`, cx, y + 14, 13);
          out += state === 'done' ? checkMark(cx, y + 14, 11) : tx(cx, y + 14, String(i + 1), state === 'cur' ? 'wf-t-strong wf-t-w' : 'wf-t wf-t-muted', WT.strong, 'middle');
          out += tx(cx, y + 44, fit(it, slot - 6, WT.sm), state === 'cur' ? 'wf-t-sm wf-t-strong' : 'wf-t-sm', state === 'cur' ? WT.label : WT.sm, 'middle');
        });
        return out;
      },
    };
  },

  title: (el, w, ctx) => {
    const style = compact(ctx) ? WT.h1sm : WT.h1;
    const lines = wrap(el.text ?? word('Título'), w, style);
    const lh = style.size * 1.25;
    return {
      h: lines.length * lh,
      draw: (x, y) => lines.map((l, i) => tx(x, y + lh * (i + 0.5), l, compact(ctx) ? 'wf-h1-sm' : 'wf-h1', style)).join(''),
    };
  },

  text: (el, w) => {
    if (!el.text) {
      const n = el.height ? Math.max(1, Math.floor(el.height / 14)) : 3;
      return { h: n * 14, draw: (x, y) => textBars(n, x, y, w) };
    }
    const lines = wrap(el.text, w, WT.body);
    return { h: lines.length * 17, draw: (x, y) => lines.map((l, i) => tx(x, y + 8.5 + i * 17, l, 'wf-t', WT.body)).join('') };
  },

  link: (el) => ({ h: 18, draw: (x, y) => tx(x, y + 9, el.text ?? word('Ver más'), 'wf-t wf-t-link', WT.body) }),

  badge: (el) => ({ h: 22, draw: (x, y) => badge(el.text ?? word('Nuevo'), el.variant, x, y + 11) }),

  alert: (el, w) => {
    const lines = wrap(el.text ?? word('Mensaje informativo para el usuario.'), w - 54, WT.body);
    const h = Math.max(44, lines.length * 16 + 22);
    return {
      h,
      draw: (x, y) => {
        const ic = ALERT_ICON[el.variant];
        let out = rect(`wf-alert wf-alert-${el.variant}`, x, y, w, h, 6) + rect(`wf-stripe-${el.variant}`, x, y, 4, h, 2);
        out += icon(ic.name, x + 16, y + h / 2 - 9, 18, ic.cls);
        lines.forEach((l, i) => {
          out += tx(x + 44, y + h / 2 + (i - (lines.length - 1) / 2) * 16, l, 'wf-t wf-t-ink', WT.body);
        });
        return out;
      },
    };
  },

  divider: (el, w) => {
    const h = el.text ? 20 : 9;
    return {
      h,
      draw: (x, y) => {
        if (!el.text) return seg('wf-line', x, y + h / 2, x + w, y + h / 2);
        const tw = measure(el.text, WT.sm) + 16;
        return (
          seg('wf-line', x, y + h / 2, x + (w - tw) / 2, y + h / 2) +
          seg('wf-line', x + (w + tw) / 2, y + h / 2, x + w, y + h / 2) +
          tx(x + w / 2, y + h / 2, el.text, 'wf-t-sm', WT.sm, 'middle')
        );
      },
    };
  },

  spacer: (el) => ({ h: el.height ?? 16, draw: () => '' }),

  button: (el, w, ctx) => ({
    h: el.height ?? BTN_H[ctx.device],
    draw: (x, y, h) => button(el.text ?? word('Botón'), el.variant, x, y, w, h, el.icon),
  }),

  input: (el, w, ctx) => field(el, w, ctx, 'input'),
  textarea: (el, w, ctx) => field(el, w, ctx, 'textarea'),
  select: (el, w, ctx) => field(el, w, ctx, 'select'),
  search: (el, w, ctx) => field(el, w, ctx, 'search'),
  datepicker: (el, w, ctx) => field(el, w, ctx, 'datepicker'),
  checkbox: (el, w) => choice(el, w, 'checkbox'),
  radio: (el, w) => choice(el, w, 'radio'),

  toggle: (el, w) => ({
    h: 26,
    draw: (x, y) => {
      const on = el.checked === true;
      let out = rect(on ? 'wf-on' : 'wf-off', x, y + 3, 38, 20, 10) + circle('wf-knob', on ? x + 28 : x + 10, y + 13, 8);
      if (el.text) out += tx(x + 48, y + 13, fit(el.text, w - 48, WT.body), 'wf-t', WT.body);
      return out;
    },
  }),

  slider: (el, w) => {
    const labelH = el.text ? 20 : 0;
    const v = (el.value ?? 50) / 100;
    return {
      h: labelH + 22,
      draw: (x, y) => {
        let out = el.text ? tx(x, y + 7, el.text, 'wf-t-label', WT.label) : '';
        const cy = y + labelH + 11;
        const kx = x + 9 + (w - 18) * v;
        out += rect('wf-off', x, cy - 2, w, 4, 2) + rect('wf-primary', x, cy - 2, kx - x, 4, 2) + circle('wf-knob wf-knob-ring', kx, cy, 9);
        return out;
      },
    };
  },

  progress: (el, w) => {
    const labelH = el.text ? 20 : 0;
    const v = el.value ?? 60;
    return {
      h: labelH + 22,
      draw: (x, y) => {
        let out = el.text ? tx(x, y + 7, el.text, 'wf-t-label', WT.label) : '';
        const pct = `${Math.round(v)} %`;
        const bw = w - measure(pct, WT.label) - 10;
        const by = y + labelH + 7;
        out += rect('wf-off', x, by, bw, 8, 4) + rect('wf-accent', x, by, Math.max(8, (bw * v) / 100), 8, 4);
        return out + tx(x + w, by + 4, pct, 'wf-t-label', WT.label, 'end');
      },
    };
  },

  image: (el, w) => {
    const h = media(el, w, 0.56, 80, 240);
    return {
      h,
      draw: (x, y) => {
        let out = rect('wf-img', x, y, w, h, 6) + seg('wf-img-x', x, y, x + w, y + h) + seg('wf-img-x', x + w, y, x, y + h);
        if (el.text) {
          const tw = measure(el.text, WT.sm) + 16;
          out += rect('wf-screen', x + (w - tw) / 2, y + h / 2 - 10, tw, 20, 10) + tx(x + w / 2, y + h / 2, el.text, 'wf-t-sm', WT.sm, 'middle');
        }
        return out;
      },
    };
  },

  avatar: (el) => {
    const s = el.height ?? 40;
    const sub = el.items[0];
    return {
      h: s,
      draw: (x, y) => {
        const cx = x + s / 2;
        const cy = y + s / 2;
        let out = circle('wf-fill-2', cx, cy, s / 2);
        out += circle('wf-avatar', cx, cy - s * 0.1, s * 0.17);
        out += `<path class="wf-avatar" d="M${r(cx - s * 0.3)} ${r(cy + s * 0.34)}A${r(s * 0.3)} ${r(s * 0.24)} 0 0 1 ${r(cx + s * 0.3)} ${r(cy + s * 0.34)}Z"/>`;
        if (el.text) {
          out += tx(x + s + 10, sub ? cy - 7 : cy, el.text, 'wf-t-strong', WT.strong);
          if (sub) out += tx(x + s + 10, cy + 9, sub, 'wf-t-sm', WT.sm);
        }
        return out;
      },
    };
  },

  icon: (el) => ({
    h: 22,
    draw: (x, y) => glyph(el.icon, x + 1, y + 1, 20, 'wf-ic') + (el.text ? tx(x + 30, y + 11, el.text, 'wf-t', WT.body) : ''),
  }),

  video: (el, w) => {
    const h = media(el, w, 0.56, 100, 280);
    return {
      h,
      draw: (x, y) => {
        const cx = x + w / 2;
        const cy = y + h / 2 - 8;
        let out = rect('wf-video', x, y, w, h, 6) + circle('wf-play', cx, cy, 22);
        out += `<path class="wf-play-tri" d="M${r(cx - 6)} ${r(cy - 10)}L${r(cx + 11)} ${r(cy)}L${r(cx - 6)} ${r(cy + 10)}Z"/>`;
        out += rect('wf-scrub', x + 12, y + h - 16, w - 24, 4, 2) + rect('wf-accent', x + 12, y + h - 16, (w - 24) * 0.32, 4, 2);
        return out + tx(x + 12, y + h - 28, '0:42 / 2:15', 'wf-t-sm wf-t-w', WT.sm);
      },
    };
  },

  map: (el, w) => {
    const h = media(el, w, 0.5, 120, 260);
    return {
      h,
      draw: (x, y) => {
        const body =
          rect('wf-map', 0, 0, w, h) +
          `<path class="wf-park" d="M${r(w * 0.62)} ${r(h * 0.08)}h${r(w * 0.22)}v${r(h * 0.3)}h${r(-w * 0.22)}Z"/>` +
          `<path class="wf-water" d="M0 ${r(h * 0.78)}Q${r(w * 0.3)} ${r(h * 0.66)} ${r(w * 0.5)} ${r(h)}H0Z"/>` +
          `<path class="wf-road" d="M${r(-10)} ${r(h * 0.45)}L${r(w + 10)} ${r(h * 0.3)}"/>` +
          `<path class="wf-road" d="M${r(w * 0.35)} -10L${r(w * 0.48)} ${r(h + 10)}"/>` +
          `<path class="wf-road-sm" d="M${r(w * 0.7)} -10L${r(w * 0.78)} ${r(h + 10)}M-10 ${r(h * 0.75)}L${r(w + 10)} ${r(h * 0.62)}"/>`;
        const px = x + w * 0.42;
        const py = y + h * 0.38;
        const pin = `<path class="wf-pin" d="M${r(px)} ${r(py + 14)}C${r(px - 4)} ${r(py + 6)} ${r(px - 11)} ${r(py + 1)} ${r(px - 11)} ${r(py - 7)}A11 11 0 1 1 ${r(px + 11)} ${r(py - 7)}C${r(px + 11)} ${r(py + 1)} ${r(px + 4)} ${r(py + 6)} ${r(px)} ${r(py + 14)}Z"/>${circle('wf-screen', px, py - 7, 4)}`;
        return nested(x, y, w, h, body) + rect('wf-img-frame', x, y, w, h, 6) + pin;
      },
    };
  },

  chart: (el, w) => {
    const head = el.text ? 24 : 0;
    const h = head + (el.height ?? 120);
    const parsed = el.items.map(Number).filter((n) => Number.isFinite(n));
    const values = parsed.length > 0 ? parsed : [45, 70, 55, 85, 60, 95, 75];
    const max = Math.max(1, ...values);
    return {
      h,
      draw: (x, y) => {
        let out = el.text ? tx(x, y + 8, el.text, 'wf-t-strong', WT.strong) : '';
        const top = y + head;
        const ph = h - head - 4;
        for (let k = 0; k <= 3; k++) out += seg(k === 3 ? 'wf-line wf-line-strong' : 'wf-line', x, top + (ph * k) / 3, x + w, top + (ph * k) / 3);
        const slot = w / values.length;
        const bw = Math.min(28, slot * 0.56);
        values.forEach((v, i) => {
          const bh = (ph - 6) * (v / max);
          out += rect(i === values.length - 1 ? 'wf-accent' : 'wf-chart-bar', x + slot * (i + 0.5) - bw / 2, top + ph - bh, bw, bh, 2);
        });
        return out;
      },
    };
  },

  list: (el, w, ctx) => {
    const items = el.items.length > 0 ? el.items : ['Elemento 1', 'Elemento 2', 'Elemento 3'];
    const rows = items.map(listRow);
    const rowH = rows.some((row) => row.sub) ? 56 : compact(ctx) ? 48 : 42;
    return {
      h: rows.length * rowH,
      draw: (x, y) => {
        let out = '';
        rows.forEach((row, i) => {
          const ry = y + i * rowH;
          const cy = ry + rowH / 2;
          const lead = rowH >= 48 ? 36 : 28;
          out += el.icon
            ? rect('wf-fill', x, cy - lead / 2, lead, lead, 8) + glyph(el.icon, x + lead / 2 - 9, cy - 9, 18, 'wf-ic')
            : rect('wf-fill-2', x, cy - lead / 2, lead, lead, lead / 4);
          const tx0 = x + lead + 12;
          const valueW = row.value ? measure(row.value, WT.strong) + 8 : 0;
          const maxW = x + w - tx0 - valueW - (row.value ? 0 : 20);
          out += tx(tx0, row.sub ? cy - 8 : cy, fit(row.title, maxW, WT.strong), 'wf-t-strong', WT.strong);
          if (row.sub) out += tx(tx0, cy + 10, fit(row.sub, maxW, WT.sm), 'wf-t-sm', WT.sm);
          out += row.value ? tx(x + w, cy, row.value, 'wf-t-strong', WT.strong, 'end') : chevron('wf-stroke', x + w - 6, cy, 'right');
          if (i < rows.length - 1) out += seg('wf-line', tx0, ry + rowH, x + w, ry + rowH);
        });
        return out;
      },
    };
  },

  table: (el, w) => {
    const rows = (el.items.length > 0 ? el.items : [[1, 2, 3].map((n) => `${word('Columna')} ${n}`).join('|'), '||', '||', '||']).map(cells);
    const cols = tableColumns(rows, w);
    const hdrH = 34;
    const rowH = 36;
    return {
      h: hdrH + (rows.length - 1) * rowH,
      draw: (x, y, h) => {
        let out = rect('wf-table-hdr', x, y, w, hdrH, 6) + rect('wf-table-hdr', x, y + hdrH - 6, w, 6);
        rows.forEach((row, ri) => {
          const ry = ri === 0 ? y : y + hdrH + (ri - 1) * rowH;
          const rh = ri === 0 ? hdrH : rowH;
          let cx = x;
          cols.forEach((cw, ci) => {
            const cell = row[ci] ?? '';
            const yc = ry + rh / 2;
            const badgeMatch = BADGE_CELL.exec(cell);
            if (badgeMatch?.[1]) out += badge(badgeMatch[1], BADGE_VARIANT[badgeMatch[1].toLowerCase()] ?? 'default', cx + 12, yc);
            else if (cell) out += tx(cx + 12, yc, fit(cell, cw - 20, ri === 0 ? WT.label : WT.body), ri === 0 ? 'wf-t-label' : 'wf-t', ri === 0 ? WT.label : WT.body);
            else if (ri > 0) out += rect('wf-bar', cx + 12, yc - 3.5, (cw - 24) * (0.5 + ((ri + ci) % 3) * 0.2), 7, 3.5);
            cx += cw;
          });
          if (ri > 0 && ri < rows.length - 1) out += seg('wf-line', x, ry + rh, x + w, ry + rh);
        });
        return out + rect('wf-frame-line', x, y, w, h, 6);
      },
    };
  },
};

export function intrinsicWidth(el: WireElement, ctx: WireCtx): number | undefined {
  const label = (s: string, style: TextStyle, extra: number): number => measure(s, style) + extra;
  switch (el.kind) {
    case 'button':
      return buttonWidth(el.text ?? word('Botón'), el.icon !== undefined);
    case 'badge':
      return label(el.text ?? word('Nuevo'), WT.badge, 18);
    case 'link':
      return label(el.text ?? word('Ver más'), WT.body, 2);
    case 'title':
      return label(el.text ?? word('Título'), compact(ctx) ? WT.h1sm : WT.h1, 2);
    case 'checkbox':
    case 'radio': {
      const opts = el.items.length > 0 ? el.items : [el.text ?? word('Opción')];
      return 24 + Math.max(...opts.map((o) => measure(o, WT.body))) + 2;
    }
    case 'toggle':
      return 38 + (el.text ? 10 + measure(el.text, WT.body) : 0);
    case 'avatar': {
      const s = el.height ?? 40;
      const names = [el.text ? measure(el.text, WT.strong) : 0, el.items[0] ? measure(el.items[0], WT.sm) : 0];
      return s + (el.text ? 10 + Math.max(...names) : 0);
    }
    case 'icon':
      return 22 + (el.text ? 8 + measure(el.text, WT.body) : 0);
    case 'breadcrumb': {
      const items = el.items.length > 0 ? el.items : ['Inicio', 'Sección', 'Página'].map(word);
      return items.reduce((a, it) => a + measure(it, WT.strong) + 20, 0);
    }
    case 'pagination': {
      const items = el.items.length > 0 ? el.items : ['‹', '1', '2', '3', '…', '12', '›'];
      return items.reduce((a, it) => a + Math.max(32, measure(it, WT.strong) + 18) + 6, -6);
    }
    case 'menu': {
      const items = el.items.length > 0 ? el.items : ['Editar', 'Duplicar', 'Eliminar'].map(word);
      return Math.max(190, ...items.map((it) => measure(it, WT.strong) + 64));
    }
    case 'sidebar':
      return compact(ctx) ? undefined : 220;
    default:
      return undefined;
  }
}
