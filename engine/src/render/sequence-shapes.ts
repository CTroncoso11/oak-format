import type { MessageKind, Participant, ParticipantKind, Status } from '../types.js';
import { icon, iconTileClass, r, statusTag, text, type LegendItem } from '../svg.js';
import { tagWidth } from '../size/tag.js';
import { measure, wrap } from '../text.js';
import type { Box } from './geometry.js';
import { word } from './lang.js';

export const HEAD_TITLE = { size: 13, weight: 600 } as const;
const SMALL = { size: 9.5 } as const;
const PAD = 10;
const TILE = 26;
const ICON = 16;
const TITLE_LINE = 16;
const SUB_LINE = 12;
const TAG_ROW = 17;
const MIN_W = 104;
const MAX_TEXT = 170;
const CYL = 6;
const ACTOR_FIGURE = 36;

const KIND_SUB: Record<ParticipantKind, string | undefined> = {
  participant: undefined,
  actor: undefined,
  service: 'servicio',
  database: 'base de datos',
  queue: 'cola',
  external: 'externo',
};

const DEFAULT_ICON: Partial<Record<ParticipantKind, string>> = { service: 'server', external: 'cloud' };

export interface HeadMetrics {
  width: number;
  height: number;
  lines: string[];
  sub?: string;
  icon?: string;
  tag?: Status;
}

const tagged = (s: Status | undefined): Status | undefined => (s === 'exist' || s === 'open' ? s : undefined);

export function headMetrics(p: Participant): HeadMetrics {
  const tag = tagged(p.status);
  if (p.kind === 'actor') {
    const lines = wrap(p.label, MAX_TEXT, HEAD_TITLE);
    const tw = Math.max(...lines.map((l) => measure(l, HEAD_TITLE)), tag ? tagWidth(tag) : 0);
    return { width: Math.max(72, tw + 12), height: ACTOR_FIGURE + lines.length * TITLE_LINE + (tag ? TAG_ROW : 0) + 4, lines, tag };
  }
  const ic = p.icon ?? DEFAULT_ICON[p.kind];
  const iconW = ic ? TILE + 9 : 0;
  const lines = wrap(p.label, MAX_TEXT, HEAD_TITLE);
  const kindSub = KIND_SUB[p.kind];
  const sub = kindSub && word(kindSub);
  const tw = Math.max(...lines.map((l) => measure(l, HEAD_TITLE)), sub ? measure(sub, SMALL) : 0, tag ? tagWidth(tag) : 0);
  const capX = p.kind === 'queue' ? CYL * 2 : 0;
  const capY = p.kind === 'database' ? CYL * 2 : 0;
  const textH = lines.length * TITLE_LINE + (sub ? SUB_LINE : 0) + (tag ? TAG_ROW : 0);
  return {
    width: Math.max(MIN_W, Math.ceil(tw + iconW + PAD * 2 + capX)),
    height: Math.ceil(Math.max(ic ? TILE : 0, textH) + PAD * 2 + capY),
    lines,
    sub,
    icon: ic,
    tag,
  };
}

function cardClass(p: Participant): { card: string; tile: string; ic: string } {
  if (p.status === 'prop') return { card: 'n-prop', tile: 'ic-tile-prop', ic: 'ic-prop' };
  if (p.status === 'risk') return { card: 'n-risk', tile: 'ic-tile-risk', ic: 'ic-risk' };
  if (p.kind === 'external') return { card: 'n-ext', tile: 'ic-tile-ext', ic: 'ic-muted' };
  return { card: 'n', tile: 'ic-tile', ic: 'ic' };
}

/** What a lid lets see of the colour of its body, which can change. */
const LID = 'fill-opacity=".5"';

function outline(p: Participant, b: Box, cls: string, isPiece: boolean): string {
  const { x, y, width: w, height: h } = b;
  const mark = isPiece ? ' data-body' : '';
  const cap = isPiece ? `class="sq-cap oak-detail" ${LID}` : 'class="sq-cap"';
  if (p.kind === 'database') {
    const body = `M${r(x)} ${r(y + CYL)}A${r(w / 2)} ${CYL} 0 0 1 ${r(x + w)} ${r(y + CYL)}V${r(y + h - CYL)}A${r(w / 2)} ${CYL} 0 0 1 ${r(x)} ${r(y + h - CYL)}Z`;
    return `<path class="${cls}" d="${body}"${mark}/><ellipse ${cap} cx="${r(x + w / 2)}" cy="${r(y + CYL)}" rx="${r(w / 2)}" ry="${CYL}"/>`;
  }
  if (p.kind === 'queue') {
    const body = `M${r(x + CYL)} ${r(y)}H${r(x + w - CYL)}A${CYL} ${r(h / 2)} 0 0 1 ${r(x + w - CYL)} ${r(y + h)}H${r(x + CYL)}A${CYL} ${r(h / 2)} 0 0 1 ${r(x + CYL)} ${r(y)}Z`;
    return `<path class="${cls}" d="${body}"${mark}/><ellipse ${cap} cx="${r(x + w - CYL)}" cy="${r(y + h / 2)}" rx="${CYL}" ry="${r(h / 2)}"/>`;
  }
  return `<rect class="${cls}" x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}" rx="6"${mark}/>`;
}

function actor(p: Participant, m: HeadMetrics, b: Box, isPiece: boolean): string {
  const cx = b.x + b.width / 2;
  const top = b.y + 2;
  const cls = p.status === 'prop' ? 'sq-actor sq-actor-prop' : p.status === 'risk' ? 'sq-actor sq-actor-risk' : 'sq-actor';
  const head = isPiece ? `<ellipse class="${cls}" cx="${r(cx)}" cy="${r(top + 6)}" rx="6" ry="6" style="filter:none" data-body/>` : `<circle cx="${r(cx)}" cy="${r(top + 6)}" r="6"/>`;
  let out =
    `<g class="${cls}">${head}` +
    `<path${isPiece ? ' class="oak-detail" style="stroke:inherit;stroke-width:1.6"' : ''} d="M${r(cx)} ${r(top + 12)}V${r(top + 24)}M${r(cx - 10)} ${r(top + 16)}H${r(cx + 10)}M${r(cx - 8)} ${r(top + 33)}L${r(cx)} ${r(top + 24)}L${r(cx + 8)} ${r(top + 33)}"/></g>`;
  let y = b.y + ACTOR_FIGURE + 12;
  for (const l of m.lines) {
    out += text(cx, y, l, 't-title', 'middle');
    y += TITLE_LINE;
  }
  if (m.tag) out += statusTag(m.tag, cx - tagWidth(m.tag) / 2, y - 9);
  return out;
}

/** `isPiece`: the actions of a scene paint it, so it says which part is its body. */
export function drawHead(p: Participant, m: HeadMetrics, b: Box, brand: boolean, isPiece = false): string {
  if (p.kind === 'actor') return actor(p, m, b, isPiece);
  const cls = cardClass(p);
  let out = outline(p, b, cls.card, isPiece);
  const capY = p.kind === 'database' ? CYL * 2 : 0;
  const capX = p.kind === 'queue' ? CYL * 2 : 0;
  const innerTop = b.y + capY;
  const innerH = b.height - capY;
  const iconW = m.icon ? TILE + 9 : 0;
  const textW = Math.max(...m.lines.map((l) => measure(l, HEAD_TITLE)), m.sub ? measure(m.sub, SMALL) : 0, m.tag ? tagWidth(m.tag) : 0);
  const left = b.x + (b.width - capX - iconW - textW) / 2;
  if (m.icon) {
    const ty = innerTop + (innerH - TILE) / 2;
    out += `<rect class="${iconTileClass(m.icon, brand, cls.tile)}" x="${r(left)}" y="${r(ty)}" width="${TILE}" height="${TILE}" rx="6"/>`;
    out += icon(m.icon, left + (TILE - ICON) / 2, ty + (TILE - ICON) / 2, ICON, cls.ic, brand);
  }
  const blockH = m.lines.length * TITLE_LINE + (m.sub ? SUB_LINE : 0) + (m.tag ? TAG_ROW : 0);
  let y = innerTop + (innerH - blockH) / 2 + 12;
  const tx = left + iconW;
  for (const l of m.lines) {
    out += text(tx, y, l, 't-title');
    y += TITLE_LINE;
  }
  if (m.sub) {
    out += text(tx, y - 3, m.sub, 't-sm');
    y += SUB_LINE;
  }
  if (m.tag) out += statusTag(m.tag, tx, y - 9);
  return out;
}

export type HeadStyle = 'filled' | 'open';

export const HEAD_OF: Record<MessageKind, HeadStyle> = { sync: 'filled', async: 'open', reply: 'open', create: 'open', destroy: 'filled' };

export function arrowHead(style: HeadStyle, tipX: number, y: number, dir: 1 | -1): string {
  if (style === 'filled') {
    return `<path class="sq-head" d="M${r(tipX)} ${r(y)}L${r(tipX - 9 * dir)} ${r(y - 4.2)}L${r(tipX - 6.8 * dir)} ${r(y)}L${r(tipX - 9 * dir)} ${r(y + 4.2)}Z"/>`;
  }
  return `<path class="sq-head-open" d="M${r(tipX - 8 * dir)} ${r(y - 4.5)}L${r(tipX)} ${r(y)}L${r(tipX - 8 * dir)} ${r(y + 4.5)}"/>`;
}

export function destroyMark(x: number, y: number): string {
  return `<path class="sq-x" d="M${r(x - 6)} ${r(y - 6)}L${r(x + 6)} ${r(y + 6)}M${r(x + 6)} ${r(y - 6)}L${r(x - 6)} ${r(y + 6)}"/>`;
}

const MESSAGE_LEGEND: Record<MessageKind, string> = {
  sync: 'Llamada síncrona',
  async: 'Mensaje asíncrono',
  reply: 'Respuesta',
  create: 'Creación',
  destroy: 'Destrucción',
};

export const LINE_CLASS: Record<MessageKind, string> = {
  sync: 'sq-line',
  async: 'sq-line',
  reply: 'sq-line sq-dash',
  create: 'sq-line sq-dash',
  destroy: 'sq-line',
};

/** The classes of the line of a message that is a connection for the actions: those of the connections of the other diagrams, which bring its colour and its head. */
export function connectionClass(kind: MessageKind, status: Status | undefined): string {
  if (status === 'prop') return 'sq-line e-prop';
  if (status === 'risk') return kind === 'reply' || kind === 'create' ? 'sq-line e-risk el-dashed' : 'sq-line e-risk';
  if (kind === 'reply') return 'sq-line sq-dash e-ret';
  if (kind === 'create') return 'sq-line e-async el-dashed';
  return kind === 'async' ? 'sq-line e-async' : 'sq-line e-sync';
}

/** The kind of connection of a message whose head is open. */
export const openKind = (kind: MessageKind, status: Status | undefined): 'async' | 'ret' | undefined =>
  HEAD_OF[kind] !== 'open' || status === 'prop' || status === 'risk' ? undefined : kind === 'reply' ? 'ret' : 'async';

export function messageLegend(kind: MessageKind): LegendItem {
  const end = kind === 'destroy' ? 26 : 33;
  const glyph = `<path class="${LINE_CLASS[kind]}" d="M1 6H${end - 1}"/>${arrowHead(HEAD_OF[kind], end, 6, 1)}${kind === 'destroy' ? destroyMark(30, 6) : ''}`;
  return { html: `<svg viewBox="0 0 36 12"><g class="sq-msg">${glyph}</g></svg>`, label: MESSAGE_LEGEND[kind] };
}

export function statusLegend(status: 'prop' | 'risk'): LegendItem {
  const glyph = `<path class="sq-line" d="M1 6H32"/>${arrowHead('filled', 33, 6, 1)}`;
  return { html: `<svg viewBox="0 0 36 12"><g class="sq-msg sq-${status}">${glyph}</g></svg>`, label: status === 'prop' ? 'Mensaje propuesto' : 'Mensaje en riesgo' };
}

export const NOTE_TEXT = { size: 9.5 } as const;
export const NOTE_LINE = 13;
export const NOTE_FOLD = 8;

export function foldedNote(b: Box, lines: string[]): string {
  const x2 = b.x + b.width;
  const y2 = b.y + b.height;
  const top = b.y + b.height / 2 - ((lines.length - 1) * NOTE_LINE) / 2 + 3.5;
  return (
    `<path class="note-box" d="M${r(b.x)} ${r(b.y)}H${r(x2 - NOTE_FOLD)}L${r(x2)} ${r(b.y + NOTE_FOLD)}V${r(y2)}H${r(b.x)}Z"/>` +
    `<path class="sq-fold" d="M${r(x2 - NOTE_FOLD)} ${r(b.y)}V${r(b.y + NOTE_FOLD)}H${r(x2)}"/>` +
    lines.map((l, i) => text(b.x + 12, top + i * NOTE_LINE, l, 't-note')).join('')
  );
}

export interface NoteMetrics {
  lines: string[];
  width: number;
  height: number;
}

export function measureNote(content: string, max: number): NoteMetrics {
  const lines = wrap(content, max, NOTE_TEXT);
  return { lines, width: Math.ceil(Math.max(...lines.map((l) => measure(l, NOTE_TEXT)))) + 24, height: lines.length * NOTE_LINE + 14 };
}
