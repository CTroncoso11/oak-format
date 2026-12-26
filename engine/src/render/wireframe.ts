import { word } from './lang.js';
import type { RenderedDiagram, WireDevice, WireElement, WireframeSpec, WireScreen } from '../types.js';
import { dataBox, icon, path, r, svgDoc, text } from '../svg.js';
import { wrap } from '../text.js';
import type { Box } from './geometry.js';
import { WT, circle, rect, seg, tx, type NoteAnchor, type WireCtx } from './wireframe-controls.js';
import { layoutElement, layoutModal, layoutStack, preferredWidth, type Entry, type Laid } from './wireframe-layout.js';

const PAD = 16;
const SCREEN_GAP = 56;
const TITLE_H = 34;
const NOTE_W = 176;
const NOTE_GAP = 30;
const NOTE_STYLE = { size: 10.5 } as const;

interface Device {
  label: string;
  screenW: number;
  bezel: number;
  outerR: number;
  innerR: number;
  top: number;
  bottom: number;
  pad: number;
  minH: number;
  sidebarW: number;
  modalW: number;
}

const DEVICE: Record<WireDevice, Device> = {
  phone: { label: 'Móvil · 390 px', screenW: 390, bezel: 12, outerR: 54, innerR: 42, top: 50, bottom: 30, pad: 16, minH: 764, sidebarW: 0, modalW: 350 },
  tablet: { label: 'Tablet · 820 px', screenW: 820, bezel: 18, outerR: 36, innerR: 20, top: 30, bottom: 22, pad: 24, minH: 900, sidebarW: 200, modalW: 460 },
  desktop: { label: 'Escritorio · 1280 px', screenW: 1280, bezel: 0, outerR: 10, innerR: 10, top: 44, bottom: 0, pad: 28, minH: 720, sidebarW: 230, modalW: 500 },
};

const slug = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/* ---------- Device chrome ---------- */

function phoneChrome(dev: Device, sx: number, sy: number, h: number): { under: string; over: string } {
  const w = dev.screenW;
  const fx = sx - dev.bezel;
  const fy = sy - dev.bezel;
  const fw = w + 2 * dev.bezel;
  const fh = h + 2 * dev.bezel;
  let under = rect('wf-device', fx - 3, fy + 150, 4, 34, 2) + rect('wf-device', fx - 3, fy + 196, 4, 56, 2) + rect('wf-device', fx + fw - 1, fy + 180, 4, 80, 2);
  under += rect('wf-device', fx, fy, fw, fh, dev.outerR) + rect('wf-screen', sx, sy, w, h, dev.innerR);
  let over = rect('wf-island', sx + w / 2 - 56, sy + 11, 112, 31, 15.5);
  over += text(sx + 44, sy + 31, '9:41', 'wf-sb-t', 'middle');
  const bx = sx + w - 34;
  for (let k = 0; k < 4; k++) over += rect('wf-sb', bx - 52 + k * 5, sy + 30 - (k + 1) * 2.6, 3, (k + 1) * 2.6, 0.8);
  over += rect('wf-sb-outline', bx - 25, sy + 20, 24, 12, 3.5) + rect('wf-sb', bx - 23, sy + 22, 17, 8, 2) + rect('wf-sb', bx, sy + 24, 2, 4, 1);
  over += rect('wf-home', sx + w / 2 - 67, sy + h - 13, 134, 5, 2.5);
  return { under, over };
}

function tabletChrome(dev: Device, sx: number, sy: number, h: number): { under: string; over: string } {
  const w = dev.screenW;
  let under = rect('wf-device', sx - dev.bezel, sy - dev.bezel, w + 2 * dev.bezel, h + 2 * dev.bezel, dev.outerR);
  under += circle('wf-island', sx + w / 2, sy - dev.bezel / 2, 3) + rect('wf-screen', sx, sy, w, h, dev.innerR);
  let over = text(sx + 28, sy + 20, '9:41', 'wf-sb-t wf-sb-sm');
  over += rect('wf-sb-outline', sx + w - 48, sy + 10, 22, 11, 3) + rect('wf-sb', sx + w - 46, sy + 12, 15, 7, 1.5);
  over += rect('wf-home', sx + w / 2 - 80, sy + h - 11, 160, 5, 2.5);
  return { under, over };
}

function desktopChrome(dev: Device, sx: number, sy: number, h: number, url: string): { under: string; over: string } {
  const w = dev.screenW;
  const top = dev.top;
  const rad = dev.outerR;
  let under = rect('wf-window', sx, sy, w, h, rad);
  under += `<path class="wf-chrome" d="M${r(sx)} ${r(sy + top)}V${r(sy + rad)}Q${r(sx)} ${r(sy)} ${r(sx + rad)} ${r(sy)}H${r(sx + w - rad)}Q${r(sx + w)} ${r(sy)} ${r(sx + w)} ${r(sy + rad)}V${r(sy + top)}Z"/>`;
  under += seg('wf-line', sx, sy + top, sx + w, sy + top);
  ['wf-tl-r', 'wf-tl-y', 'wf-tl-g'].forEach((cls, i) => {
    under += circle(cls, sx + 20 + i * 20, sy + top / 2, 6);
  });
  under += `<path class="wf-stroke wf-stroke-strong" d="M${r(sx + 96)} ${r(sy + top / 2 - 5)}L${r(sx + 91)} ${r(sy + top / 2)}L${r(sx + 96)} ${r(sy + top / 2 + 5)}M${r(sx + 112)} ${r(sy + top / 2 - 5)}L${r(sx + 117)} ${r(sy + top / 2)}L${r(sx + 112)} ${r(sy + top / 2 + 5)}"/>`;
  const uw = Math.min(640, w - 300);
  const ux = sx + (w - uw) / 2;
  under += rect('wf-url', ux, sy + 8, uw, top - 16, (top - 16) / 2);
  under += icon('lock', ux + 12, sy + top / 2 - 6, 12, 'wf-ic') + tx(ux + 30, sy + top / 2, url, 'wf-t-sm', WT.sm);
  return { under, over: '' };
}

/* ---------- Notes ---------- */

function drawNotes(anchors: NoteAnchor[], frameRight: number, top: number): { svg: string; bottom: number } {
  const nx = frameRight + NOTE_GAP;
  let cursor = top;
  let svg = '';
  const sorted = [...anchors].sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x);
  sorted.forEach((a, i) => {
    const n = String(i + 1);
    const lines = wrap(a.text, NOTE_W - 34, NOTE_STYLE);
    const h = lines.length * 14 + 16;
    const ny = Math.max(a.box.y - 6, cursor);
    const mx = a.box.x + a.box.width;
    const my = a.box.y;
    svg += path([{ x: mx + 8, y: my }, { x: frameRight + 14, y: my }, { x: frameRight + 14, y: ny + 15 }, { x: nx, y: ny + 15 }], 'wf-leader', 4);
    svg += circle('wf-note-n', mx, my, 8) + tx(mx, my, n, 'wf-note-nt', { size: 9, weight: 700 }, 'middle');
    svg += `<path class="wf-note" d="M${r(nx)} ${r(ny)}H${r(nx + NOTE_W)}V${r(ny + h - 10)}L${r(nx + NOTE_W - 10)} ${r(ny + h)}H${r(nx)}Z"/>`;
    svg += `<path class="wf-note-fold" d="M${r(nx + NOTE_W)} ${r(ny + h - 10)}H${r(nx + NOTE_W - 10)}V${r(ny + h)}Z"/>`;
    svg += circle('wf-note-n', nx + 13, ny + 15, 7) + tx(nx + 13, ny + 15, n, 'wf-note-nt', { size: 9, weight: 700 }, 'middle');
    lines.forEach((l, k) => {
      svg += tx(nx + 26, ny + 15 + k * 14, l, 'wf-note-t', NOTE_STYLE);
    });
    cursor = ny + h + 10;
  });
  return { svg, bottom: cursor };
}

/* ---------- Screen ---------- */

interface ScreenOut {
  svg: string;
  width: number;
  height: number;
}

function renderScreen(screen: WireScreen, si: number, device: WireDevice, ox: number, oy: number, titled: boolean): ScreenOut {
  const dev = DEVICE[device];
  const ctx: WireCtx = { device, screen: si, notes: [] };
  const W = dev.screenW;
  const entries: Entry[] = screen.elements.map((el, i) => ({ el, path: [i] }));
  const is = (k: WireElement['kind']) => (e: Entry): boolean => e.el.kind === k;
  const navs = entries.filter(is('navbar'));
  const foots = entries.filter(is('footer'));
  const modals = entries.filter(is('modal'));
  const side = device === 'phone' ? undefined : entries.find(is('sidebar'));
  const rest = entries.filter((e) => !['navbar', 'footer', 'modal'].includes(e.el.kind) && e !== side);

  const navLaid = navs.map((e) => layoutElement(e.el, W, ctx, e.path));
  const footLaid = foots.map((e) => layoutElement(e.el, W, ctx, e.path));
  const sideW = side ? Math.min(preferredWidth(side.el, ctx) ?? dev.sidebarW, W / 2) : 0;
  const sideLaid = side ? layoutElement({ ...side.el, width: sideW }, sideW, ctx, side.path) : undefined;
  const body = layoutStack(rest, W - sideW - 2 * dev.pad, ctx, 16);

  const navH = navLaid.reduce((a, l) => a + l.h, 0);
  const footH = footLaid.reduce((a, l) => a + l.h, 0);
  const bodyH = Math.max(body.h + 2 * dev.pad, sideLaid?.h ?? 0);
  const contentH = Math.max(dev.minH, navH + bodyH + footH);
  const screenH = dev.top + contentH + dev.bottom;

  const fx = ox;
  const fy = oy + (titled ? TITLE_H : 0);
  const sx = fx + dev.bezel;
  const sy = fy + dev.bezel;
  const frameW = W + 2 * dev.bezel;
  const frameH = screenH + 2 * dev.bezel;
  const url = `${word('app.ejemplo.cl')}/${slug(screen.title ?? '') || word('inicio')}`;
  const chrome =
    device === 'phone' ? phoneChrome(dev, sx, sy, screenH) : device === 'tablet' ? tabletChrome(dev, sx, sy, screenH) : desktopChrome(dev, sx, sy, screenH, url);

  const clip = `wf-clip-${si}`;
  let content = '';
  let cy = sy + dev.top;
  const placeStack = (items: Laid[], y0: number): string => {
    let y = y0;
    return items
      .map((l) => {
        const out = l.draw(sx, y, l.h);
        y += l.h;
        return out;
      })
      .join('');
  };
  content += placeStack(navLaid, cy);
  cy += navH;
  const bodyBottom = sy + dev.top + contentH - footH;
  if (sideLaid) content += sideLaid.draw(sx, cy, bodyBottom - cy);
  content += body.draw(sx + sideW + dev.pad, cy + dev.pad);
  content += placeStack(footLaid, bodyBottom);

  for (const m of modals) {
    const mw = Math.min(preferredWidth(m.el, ctx) ?? dev.modalW, W - 32);
    const laid = layoutModal(m.el, mw, ctx, m.path);
    content += rect('wf-dim', sx, sy, W, screenH);
    content += laid.draw(sx + (W - mw) / 2, sy + dev.top + Math.max(16, (contentH - laid.h) / 2.4));
  }

  let svg = `<defs><clipPath id="${clip}">${rect('', sx, sy, W, screenH, dev.innerR)}</clipPath></defs>`;
  svg += chrome.under + `<g clip-path="url(#${clip})">${content}</g>` + chrome.over;
  if (titled) {
    svg += text(fx, oy + 14, screen.title ?? '', 'wf-screen-title');
    svg += text(fx + frameW, oy + 14, word(dev.label), 'wf-screen-sub', 'end');
  }

  const frame: Box = { x: fx, y: fy, width: frameW, height: frameH };
  let width = frameW;
  let height = frameH + (titled ? TITLE_H : 0);
  if (ctx.notes.length > 0) {
    const notes = drawNotes(ctx.notes, fx + frameW, fy);
    svg += notes.svg;
    width += NOTE_GAP + NOTE_W;
    height = Math.max(height, notes.bottom - oy);
  }
  return { svg: `<g class="oak-node oak-screen" data-path="screens.${si}" data-id="${si}" ${dataBox(frame)} data-axis="y">${svg}</g>`, width, height };
}

export async function renderWireframe(spec: WireframeSpec): Promise<RenderedDiagram> {
  const titled = spec.screens.some((s) => s.title);
  let x = PAD;
  let height = 0;
  let body = '';
  spec.screens.forEach((screen, si) => {
    const out = renderScreen(screen, si, screen.device ?? spec.device, x, PAD, titled);
    body += out.svg;
    x += out.width + SCREEN_GAP;
    height = Math.max(height, out.height);
  });
  const width = Math.round(x - SCREEN_GAP + PAD);
  const total = Math.round(height + 2 * PAD);
  return { svg: svgDoc(width, total, body, { kind: 'wireframe' }), width, height: total, legend: '' };
}

