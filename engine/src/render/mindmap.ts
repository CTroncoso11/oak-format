import type { PieceLooks } from '../specs/dress.js';
import type { MindmapSpec, RenderedDiagram } from '../types.js';
import { dataBox, esc, icon, iconTileClass, legendBox, legendHtml, r, statusTag, svgDoc, text, type LegendItem, type Point } from '../svg.js';
import { NOTE, NOTE_GAP, NOTE_LINE_H, TAG_GAP, TILE_GAP, hasTag, layoutMindmap, levelStyle, type MindBox, type MindLink } from './mindmap-layout.js';
import { lookAt, placedPoint } from './place.js';

const MARGIN = 14;
const PALETTE_SIZE = 6;
const LINK_W = [6, 3.2, 2, 1.5, 1.2] as const;

interface NodeSkin {
  shape: string;
  text: string;
  tile: string;
  icon: string;
  light: boolean;
}

const linkWidth = (depth: number): number => LINK_W[Math.min(depth, LINK_W.length - 1)] ?? 1.2;
const colorClass = (i: number): string => `mm-c${i % PALETTE_SIZE}`;

function skin(b: MindBox): NodeSkin {
  const strong = b.depth <= 1;
  const textCls = b.depth === 0 ? 'mm-t0' : b.depth === 1 ? 'mm-t1' : b.depth === 2 ? 'mm-t2' : 'mm-t3';
  if (b.node.status === 'prop') return { shape: 'n-prop', text: `${textCls} mm-dark`, tile: 'ic-tile-prop', icon: 'ic-prop', light: true };
  if (b.node.status === 'risk') return { shape: 'n-risk', text: `${textCls} mm-dark`, tile: 'ic-tile-risk', icon: 'ic-risk', light: true };
  if (b.depth === 0) return { shape: 'mm-root', text: textCls, tile: 'ic-tile-dark', icon: 'ic-w', light: false };
  if (strong) return { shape: 'mm-n1', text: textCls, tile: 'ic-tile-dark', icon: 'ic-w', light: false };
  return { shape: b.depth === 2 ? 'mm-n2' : 'mm-n3', text: textCls, tile: 'mm-tile', icon: 'mm-ic', light: true };
}

function drawNode(b: MindBox, brand: boolean): string {
  const st = levelStyle(b.depth);
  const s = skin(b);
  const rx = b.depth === 0 ? Math.min(b.height / 2, 22) : b.depth === 1 ? 8 : 6;
  let out = `<rect class="${s.shape}" x="${r(b.x)}" y="${r(b.y)}" width="${r(b.width)}" height="${r(b.height)}" rx="${rx}" data-body/>`;
  let tx = b.x + st.padX;
  if (b.node.icon) {
    const ty = b.y + (b.height - st.tile) / 2;
    const inset = (st.tile - st.icon) / 2;
    const inBrand = brand && s.light;
    out += `<rect class="${iconTileClass(b.node.icon, inBrand, s.tile)}" x="${r(tx)}" y="${r(ty)}" width="${st.tile}" height="${st.tile}" rx="6"/>`;
    out += icon(b.node.icon, tx + inset, ty + inset, st.icon, s.icon, inBrand);
    tx += st.tile + TILE_GAP;
  }
  const top = b.y + (b.height - b.textH) / 2;
  const lead = (st.lineH - st.font.size) / 2 + st.font.size * 0.8;
  b.lines.forEach((l, i) => {
    out += text(tx, top + i * st.lineH + lead, l, s.text);
  });
  let cy = top + b.lines.length * st.lineH;
  if (b.noteLines.length > 0) {
    cy += NOTE_GAP;
    const noteCls = s.light ? 't-sm' : 't-sm mm-note-w';
    b.noteLines.forEach((l, i) => {
      out += text(tx, cy + i * NOTE_LINE_H + (NOTE_LINE_H - NOTE.size) / 2 + NOTE.size * 0.8, l, noteCls);
    });
    cy += b.noteLines.length * NOTE_LINE_H;
  }
  if (b.node.status && hasTag(b.node)) out += statusTag(b.node.status, tx, cy + TAG_GAP);
  return out;
}

/** JSON path of a node in the spec: layout path `0.1.2` → `root.children.1.children.2`. */
export const specPath = (layoutPath: string): string => ['root', ...layoutPath.split('.').slice(1).map((i) => `children.${i}`)].join('.');

/** The branch with its ends where the look of each idea takes them. */
const placedLink = (l: MindLink, looks: PieceLooks | undefined): MindLink => ({
  ...l,
  from: placedPoint(lookAt(looks, specPath(l.parent.path)), l.parent, l.from),
  to: placedPoint(lookAt(looks, specPath(l.child.path)), l.child, l.to),
});

const RIBBON_STEPS = 32;

/** A filled ribbon along the cubic from parent to child, thick at the parent and thin at the child. */
function drawLink(l: MindLink): string {
  const w0 = linkWidth(l.depth) / 2;
  const w1 = (linkWidth(l.depth + 1) * 0.85) / 2;
  const { from: a, to: b } = l;
  const mx = (b.x - a.x) / 2;
  const c1 = { x: a.x + mx, y: a.y };
  const c2 = { x: b.x - mx, y: b.y };
  const upper: Point[] = [];
  const lower: Point[] = [];
  for (let i = 0; i <= RIBBON_STEPS; i++) {
    const t = i / RIBBON_STEPS;
    const u = 1 - t;
    const x = u * u * u * a.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * b.x;
    const y = u * u * u * a.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * b.y;
    const dx = 3 * u * u * (c1.x - a.x) + 6 * u * t * (c2.x - c1.x) + 3 * t * t * (b.x - c2.x);
    const dy = 3 * u * u * (c1.y - a.y) + 6 * u * t * (c2.y - c1.y) + 3 * t * t * (b.y - c2.y);
    const len = Math.hypot(dx, dy) || 1;
    const w = w0 + (w1 - w0) * t;
    upper.push({ x: x - (dy / len) * w, y: y + (dx / len) * w });
    lower.push({ x: x + (dy / len) * w, y: y - (dx / len) * w });
  }
  const pts = [...upper, ...lower.reverse()];
  return `<path class="mm-link ${colorClass(l.color)}" d="M${pts.map((p) => `${r(p.x)} ${r(p.y)}`).join('L')}Z"/>`;
}

export async function renderMindmap(spec: MindmapSpec): Promise<RenderedDiagram> {
  const { boxes, links, bounds } = layoutMindmap(spec);
  const brand = spec.iconColor === 'brand';
  const nodes = boxes
    .map((b) => {
      const cls = b.depth === 0 ? 'oak-node' : `oak-node ${colorClass(b.color)}`;
      return `<g class="${cls}" data-id="${esc(b.path)}" data-path="${specPath(b.path)}" ${dataBox(b)}>${drawNode(b, brand)}</g>`;
    })
    .join('');
  const width = bounds.width + MARGIN * 2;
  const height = bounds.height + MARGIN * 2;
  const svg = svgDoc(width, height, links.map((l) => drawLink(placedLink(l, spec.pieceLooks))).join('') + nodes, { x: bounds.x - MARGIN, y: bounds.y - MARGIN, kind: 'mindmap' });

  const statuses = new Set(boxes.map((b) => b.node.status));
  const legend: LegendItem[] = [];
  if (statuses.has('prop')) legend.push(legendBox('n-prop', 'Propuesta'));
  if (statuses.has('risk')) legend.push(legendBox('n-risk', 'Riesgo'));
  return { svg, width, height, legend: spec.legend ? legendHtml(legend) : '' };
}
