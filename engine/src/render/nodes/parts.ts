import type { Part, PartPlace, Parts, PartState } from '../../model/four/parts.js';
import type { ShapeColor } from '../../model/model.js';
import { portsOf } from '../../model/four/parts.js';
import { classesOf, elementsOf, isElement, writeMarkup, type MarkupNode } from '../../motion/markup.js';
import { cssColor, isPaletteName, PALETTE } from '../../specs/color.js';
import type { TextStyle } from '../../specs/style.js';
import { ellipsize, measure, wrap } from '../../text.js';
import { r, type Box, type Point } from '../geometry.js';
import { paintHex } from '../paint.js';
import { esc, NO_ICONS, text, type IconPen } from '../pen.js';
import { PORT_R, portPoint } from '../route.js';
import { FONT_STACK, LINE_RATIO, textLook } from '../text-style.js';
import { landing, type Turn } from '../turn.js';

/* What a template puts inside a box, over the drawing of any type. */

/** A box that can have parts: the types call its texts by different names. */
export interface PartedNode extends TextStyle {
  id: string;
  drawnParts?: Parts | undefined;
  title?: string | undefined;
  label?: string | undefined;
  sub?: string | undefined;
  stereotype?: string | undefined;
  icon?: string | undefined;
}

const USUAL = { x: 12, y: 10 } as const;
const TITLE_SIZE = 13;
const TEXT_SIZE = 10;
const ICON_SIZE = 18;
const DOT_SIZE = 9;
/** Between the letters and the edge of their plate. */
const PLATE = { x: 6, y: 3 } as const;
const GAP = 6;
const STATE_FILL: Record<PartState, ShapeColor> = { ok: 'green', warn: 'amber', error: 'red', off: 'gray' };

const tone = (color: string | undefined): string | undefined => {
  if (color === undefined) return undefined;
  if (isPaletteName(color)) return `var(--c-${color}, ${PALETTE[color]})`;
  const hex = paintHex(color);
  return hex && cssColor(hex);
};

const sideAcross = (at: PartPlace): 'left' | 'middle' | 'right' => (at.endsWith('left') ? 'left' : at.endsWith('right') ? 'right' : 'middle');
const sideDown = (at: PartPlace): 'top' | 'middle' | 'bottom' => (at.startsWith('top') ? 'top' : at.startsWith('bottom') ? 'bottom' : 'middle');

const start = (side: 'left' | 'top' | 'middle' | 'right' | 'bottom', from: number, whole: number, own: number, gap: number): number =>
  side === 'left' || side === 'top' ? from + gap : side === 'middle' ? from + (whole - own) / 2 + gap : from + whole - own - gap;

/** The box of a part of this size, in its place of the body. */
function spotOf(part: Part, body: Box, width: number, height: number): Box {
  const at = part.at ?? 'top-left';
  const [across, down] = [sideAcross(at), sideDown(at)];
  const [x, y] = [part.x ?? (across === 'middle' ? 0 : USUAL.x), part.y ?? (down === 'middle' ? 0 : USUAL.y)];
  return { x: start(across, body.x, body.width, width, x), y: start(down, body.y, body.height, height, y), width, height };
}

/** A part that goes from edge to edge says how far it stays from both, so in the middle that is no move. */
const spanned = (part: Part): Part => {
  const at = part.at ?? 'top-left';
  return { ...part, ...(part.w === undefined && sideAcross(at) === 'middle' ? { x: 0 } : {}), ...(part.vertical && part.h === undefined && sideDown(at) === 'middle' ? { y: 0 } : {}) };
};

interface Drawn {
  name: string;
  box: Box;
  svg: string;
}

const group = (name: string, box: Box, svg: string): Drawn => ({ name, box, svg: `<g class="oak-part" data-part="${esc(name)}">${svg}</g>` });

/** The text of the box that a part writes when it has none. */
function wordsOf(name: string, part: Part, n: PartedNode): string | undefined {
  if (part.label !== undefined) return part.label;
  if (name === 'title') return n.title ?? n.label ?? n.id;
  return name === 'sub' ? (n.stereotype ?? n.sub) : undefined;
}

function drawWords(name: string, part: Part, n: PartedNode, body: Box, others: readonly Box[]): Drawn | undefined {
  const words = wordsOf(name, part, n)?.trim();
  if (!words) return undefined;
  const isTitle = name === 'title';
  const size = part.size ?? (isTitle ? TITLE_SIZE : TEXT_SIZE);
  const weight = (part.bold ?? isTitle) ? 600 : 400;
  const style = textLook({ font: n.font }, size).measure({ size, weight });
  const pad = part.fill === undefined ? { x: 0, y: 0 } : PLATE;
  const lineH = size * LINE_RATIO;
  const most = part.maxLines ?? 1;
  const at = part.at ?? 'top-left';
  const across = sideAcross(at);
  const gap = part.x ?? (across === 'middle' ? 0 : USUAL.x);
  // What it can take: up to the other edge, or up to what is beside it.
  const reach = across === 'middle' ? body.width - 2 * Math.max(Math.abs(gap), GAP) : body.width - gap - GAP;
  const band = spotOf(part, body, 0, lineH * most + 2 * pad.y);
  const beside = others.filter((o) => o.y < band.y + band.height && o.y + o.height > band.y);
  const free =
    across === 'left'
      ? Math.min(reach, ...beside.filter((o) => o.x > body.x + gap).map((o) => o.x - GAP - body.x - gap))
      : reach;
  const room = Math.max(size, (part.w === undefined ? free : Math.min(part.w, free)) - 2 * pad.x);
  const whole = most === 1 ? [words.replace(/\s+/g, ' ')] : wrap(words, room, style);
  const kept = whole.slice(0, most).map((line, i) => ellipsize(i === most - 1 && whole.length > most ? `${line} ${whole[most] ?? ''}` : line, room, style));
  const width = Math.max(...kept.map((line) => measure(line, style))) + 2 * pad.x;
  const box = spotOf(part, body, width, kept.length * lineH + 2 * pad.y);
  const color = tone(part.color ?? n.textColor);
  const css = [`font-size:${r(size)}px`, `font-weight:${weight}`, color && `fill:${color}`, n.font && `font-family:${FONT_STACK[n.font]}`].filter(Boolean).join(';');
  const [anchor, x] = across === 'left' ? (['start', box.x + pad.x] as const) : across === 'right' ? (['end', box.x + box.width - pad.x] as const) : (['middle', box.x + box.width / 2] as const);
  const plate = part.fill === undefined ? '' : `<rect class="oak-part-plate" x="${r(box.x)}" y="${r(box.y)}" width="${r(box.width)}" height="${r(box.height)}" rx="${r(Math.min(part.radius ?? 999, box.height / 2))}" style="fill:${tone(part.fill) ?? 'none'}"/>`;
  return group(name, box, plate + kept.map((line, i) => text(x, box.y + pad.y + i * lineH + lineH / 2 + size * 0.35, line, isTitle ? 't-title' : 't-sm', anchor, false, ` style="${esc(css)}"`)).join(''));
}

function drawMark(name: string, part: Part, n: PartedNode, body: Box, pen: IconPen): Drawn | undefined {
  switch (part.kind) {
    case 'icon': {
      const icon = part.icon ?? (name === 'icon' ? n.icon : undefined);
      if (!icon) return undefined;
      const size = part.size ?? ICON_SIZE;
      const pad = part.fill === undefined ? 0 : Math.round(size * 0.35);
      const box = spotOf(part, body, size + 2 * pad, size + 2 * pad);
      const tile = part.fill === undefined ? '' : `<rect class="oak-part-plate" x="${r(box.x)}" y="${r(box.y)}" width="${r(box.width)}" height="${r(box.height)}" rx="${r(Math.min(part.radius ?? 8, box.width / 2))}" style="fill:${tone(part.fill) ?? 'none'}"/>`;
      const color = tone(part.color);
      const drawing = pen.draw(icon, box.x + pad, box.y + pad, size, 'ic', false);
      // The class of the icon sets its own colour, so the one of the part goes on it.
      return group(name, box, tile + (color === undefined ? drawing : drawing.replace(/^<([\w-]+)/, `<$1 style="color:${color}"`)));
    }
    case 'status': {
      const size = part.size ?? DOT_SIZE;
      const box = spotOf(part, body, size, size);
      return group(name, box, `<circle class="oak-part-dot" cx="${r(box.x + size / 2)}" cy="${r(box.y + size / 2)}" r="${r(size / 2)}" style="fill:${tone(STATE_FILL[part.state ?? 'ok']) ?? 'none'}"/>`);
    }
    case 'line': {
      const thick = part.size ?? 1;
      const across = Math.max(1, part.w ?? body.width - 2 * (part.x ?? USUAL.x));
      const down = Math.max(1, part.h ?? body.height - 2 * (part.y ?? USUAL.y));
      const box = spotOf(part.vertical ? spanned({ ...part, w: thick }) : spanned(part), body, part.vertical ? thick : across, part.vertical ? down : thick);
      return group(name, box, `<rect class="oak-part-line" x="${r(box.x)}" y="${r(box.y)}" width="${r(box.width)}" height="${r(box.height)}" style="fill:${tone(part.color) ?? 'var(--line,#d8d2c8)'}"/>`);
    }
    case 'figure': {
      const width = Math.max(1, part.w ?? body.width - 2 * (part.x ?? USUAL.x));
      const height = Math.max(1, part.h ?? 24);
      const box = spotOf(spanned(part), body, width, height);
      const corner = part.figure === 'pill' || part.figure === 'circle' ? Math.min(width, height) / 2 : Math.min(part.radius ?? 4, width / 2, height / 2);
      const paint = `fill:${tone(part.fill) ?? (part.stroke === undefined ? 'var(--soft)' : 'none')}${part.stroke === undefined ? '' : `;stroke:${tone(part.stroke) ?? 'none'}`}`;
      return group(name, box, `<rect class="oak-part-figure" x="${r(box.x)}" y="${r(box.y)}" width="${r(width)}" height="${r(height)}" rx="${r(corner)}" style="${paint}"/>`);
    }
    default:
      return undefined;
  }
}

const INWARD: Record<'left' | 'right' | 'top' | 'bottom', Point> = { left: { x: 1, y: 0 }, right: { x: -1, y: 0 }, top: { x: 0, y: 1 }, bottom: { x: 0, y: -1 } };

function drawPorts(parts: Parts, body: Box, outline: Turn | undefined): string {
  // The drawing is turned with its box, so the port is where it is before that.
  const flat = outline && { ...outline, angle: 0 };
  return [...portsOf(parts)]
    .map(([name, { side, along }]) => {
      const at = portPoint(body, side, along, flat);
      const p = flat?.outline ? landing(at, INWARD[side], body, flat) : at;
      const color = tone(parts[name]?.color) ?? 'var(--muted)';
      return `<g class="oak-part oak-port" data-port="${esc(name)}" data-side="${side}"><title>${esc(parts[name]?.label ?? name)}</title><circle class="oak-part-port" cx="${r(p.x)}" cy="${r(p.y)}" r="${PORT_R}" style="fill:var(--paper,#fff);stroke:${color};stroke-width:1.5"/></g>`;
    })
    .join('');
}

const INSIDE = /^(?:ic(?:-|$)|tg-|tgt)/;
/** The drawing of a box without its texts, its icon and its tag: a template with a `title` says where all of it goes. */
function bodyOnly(drawing: string): string {
  const keep = (node: MarkupNode): boolean => !isElement(node) || (node.name !== 'text' && node.name !== 'use' && !classesOf(node).some((name) => INSIDE.test(name)));
  const bare = (node: MarkupNode): MarkupNode => {
    if (isElement(node)) node.children = node.children.filter(keep).map(bare);
    return node;
  };
  return elementsOf(drawing).filter(keep).map(bare).map(writeMarkup).join('');
}

export function withParts(n: PartedNode & { drawnParts: Parts }, body: Box, drawing: string, outline?: Turn, pen: IconPen = NO_ICONS): string {
  const entries = Object.entries(n.drawnParts);
  const drawn = new Map<string, Drawn>();
  const add = (name: string, one: Drawn | undefined): void => void (one && drawn.set(name, one));
  for (const [name, part] of entries) if (part.kind !== 'text' && part.kind !== 'port') add(name, drawMark(name, part, n, body, pen));
  const isLeft = (part: Part): boolean => sideAcross(part.at ?? 'top-left') === 'left';
  const marks = entries.flatMap(([name, part]) => (part.kind === 'icon' || part.kind === 'status' ? (drawn.get(name)?.box ?? []) : []));
  for (const [name, part] of entries) if (part.kind === 'text' && !isLeft(part)) add(name, drawWords(name, part, n, body, marks));
  const beside = [...marks, ...entries.flatMap(([name, part]) => (part.kind === 'text' ? (drawn.get(name)?.box ?? []) : []))];
  for (const [name, part] of entries) if (part.kind === 'text' && isLeft(part)) add(name, drawWords(name, part, n, body, beside));
  const inOrder = [...entries.filter(([, { kind }]) => kind === 'figure'), ...entries.filter(([, { kind }]) => kind !== 'figure')];
  return (Object.hasOwn(n.drawnParts, 'title') ? bodyOnly(drawing) : drawing) + inOrder.map(([name]) => drawn.get(name)?.svg ?? '').join('') + drawPorts(n.drawnParts, body, outline);
}
