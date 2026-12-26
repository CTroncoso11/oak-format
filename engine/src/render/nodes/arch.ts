import type { Dataset } from '../../model/data/types.js';
import type { GeometryParams } from '../../model/kinds.js';
import { BODY_GAP, BOX_CORNER, C4_CLASS, DEPTH, LINE, PAD, SMALL, TILE, TITLE, archLook, c4Look, isC4Kind, type ArchMetrics, type C4Kind } from '../../size/arch.js';
import { CONTENT_GAP } from '../../size/arch-content.js';
import { tagWidth } from '../../size/tag.js';
import type { ArchNode, ArchVariant } from '../../types.js';
import { bodyPaint } from '../body-paint.js';
import { r, type Box } from '../geometry.js';
import type { NodeLook } from '../paint.js';
import { statusTag, type IconPen } from '../pen.js';
import { drawGeometry, geometryMarkup, type ShapeRole } from '../shape-geometry.js';
import { drawLabelLines } from '../shape-label.js';
import { drawFittedLabel } from '../text-fit.js';
import { drawContent } from './content.js';

const ICON = 18;

const NODE_CLASS: Record<ArchVariant, string> = {
  default: 'n',
  soft: 'n-soft',
  dark: 'n-dark',
  ext: 'n-ext',
  prop: 'n-prop',
  risk: 'n-risk',
};

const TILE_CLASS: Record<ArchVariant, string> = {
  default: 'ic-tile',
  soft: 'ic-tile',
  dark: 'ic-tile-dark',
  ext: 'ic-tile-ext',
  prop: 'ic-tile-prop',
  risk: 'ic-tile-risk',
};

const ICON_CLASS: Record<ArchVariant, string> = {
  default: 'ic',
  soft: 'ic',
  dark: 'ic-w',
  ext: 'ic-muted',
  prop: 'ic-prop',
  risk: 'ic-risk',
};

export const archPaint = (n: ArchNode): NodeLook => bodyPaint(n, isC4Kind(n.kind) ? C4_CLASS[n.kind] : NODE_CLASS[n.variant]);

function drawC4(n: ArchNode, m: ArchMetrics, b: Box, kind: C4Kind): string {
  const fit = m.fit;
  const blocks = m.blocks;
  const geom = m.geom;
  if (!fit || !blocks || !geom) return '';
  const params = m.params ?? {};
  const figure: Box = { x: b.x + fit.figure.x, y: b.y + fit.figure.y, width: fit.figure.width, height: fit.figure.height };
  const arc = typeof params.arc === 'number' ? params.arc : undefined;
  const drawParams: GeometryParams =
    geom === 'rounded' && arc !== undefined && n.radius === undefined ? { ...params, radius: arc * Math.min(figure.width, figure.height) } : params;
  const drawing = drawGeometry(geom, figure, { params: drawParams });
  const paint = archPaint(n);
  const c4Class = C4_CLASS[kind];
  const cls = (role: ShapeRole): string => {
    if (role === 'body' || role === 'solid') return paint.body(c4Class);
    if (role === 'detail') return paint.body(`${c4Class} oak-detail c4-detail`, 'stroke');
    if (role === 'light') return paint.body(`${c4Class} c4-light`, 'stroke');
    return 'oak-shade';
  };
  const tl = c4Look(n);
  return geometryMarkup(drawing, cls) + drawFittedLabel(fit, blocks, { x: b.x, y: b.y }, tl);
}

/** `datasets`: those of the diagram, for the table of the box. */
export function drawArchNode(n: ArchNode, m: ArchMetrics, b: Box, icons: IconPen, brand: boolean, datasets?: Readonly<Record<string, Dataset>>): string {
  const box = m.c4 ? drawC4(n, m, b, m.c4) : drawBox(n, m, b, icons, brand);
  return m.content ? box + drawContent(n, m.content, b, datasets) : box;
}

function drawBox(n: ArchNode, m: ArchMetrics, b: Box, icons: IconPen, brand: boolean): string {
  const depth = n.box3d ? DEPTH : 0;
  const pad = m.pad ?? PAD;
  const fx = b.x;
  const fy = b.y + depth;
  const fw = b.width - depth;
  const fh = b.height - depth;
  const dark = n.variant === 'dark';
  const paint = archPaint(n);
  const cls = paint.body(NODE_CLASS[n.variant]);
  let out: string;
  if (n.box3d) {
    const topFace = `<path class="n-soft" d="M${r(fx)} ${r(fy)}L${r(fx + depth)} ${r(b.y)}H${r(fx + fw + depth)}L${r(fx + fw)} ${r(fy)}Z"/>`;
    const side = `<path class="n-soft" d="M${r(fx + fw)} ${r(fy)}L${r(fx + fw + depth)} ${r(b.y)}V${r(b.y + b.height - depth)}L${r(fx + fw)} ${r(fy + fh)}Z"/>`;
    const outline = `M${r(fx)} ${r(fy)}L${r(fx + depth)} ${r(b.y)}H${r(fx + fw + depth)}V${r(b.y + b.height - depth)}L${r(fx + fw)} ${r(fy + fh)}H${r(fx)}Z`;
    out = topFace + side + `<rect class="${cls}" x="${r(fx)}" y="${r(fy)}" width="${r(fw)}" height="${r(fh)}" rx="${BOX_CORNER}"/>` + `<path class="oak-body" data-body d="${outline}"/>`;
  } else {
    out = `<rect class="${cls}" x="${r(fx)}" y="${r(fy)}" width="${r(fw)}" height="${r(fh)}" rx="${r(m.corner ?? BOX_CORNER)}" data-body/>`;
  }
  const tx = fx + pad + (n.icon ? TILE + 9 : 0);
  if (n.icon) {
    if (icons.whole(n.icon)) {
      out += icons.draw(n.icon, fx + pad, fy + pad, TILE, ICON_CLASS[n.variant], false);
    } else {
      const inBrand = brand && n.variant !== 'dark';
      out += `<rect class="${icons.tile(n.icon, inBrand, TILE_CLASS[n.variant])}" x="${r(fx + pad)}" y="${r(fy + pad)}" width="${TILE}" height="${TILE}" rx="6"/>`;
      out += icons.draw(n.icon, fx + pad + (TILE - ICON) / 2, fy + pad + (TILE - ICON) / 2, ICON, ICON_CLASS[n.variant], inBrand);
    }
  }
  const tl = archLook(n);
  const k = tl.k;
  const titleH = m.titleLines.length * LINE.title * k;
  const stereoH = m.stereoLines.length * LINE.stereo * k + (m.lateRoom ?? 0);
  const bodyH = m.bodyLines.length > 0 ? BODY_GAP + m.bodyLines.length * LINE.body * k : 0;
  const contentH = Math.max(n.icon ? TILE : 0, titleH + stereoH) + bodyH + (m.content ? CONTENT_GAP + m.content.height : 0);
  const top = tl.top(fy + pad, fy + fh - pad, contentH, 'top');
  const tagRoom = n.status ? tagWidth(n.status) + 8 : 0;
  const textW = Math.max(0, fx + fw - pad - tagRoom - tx);
  const titleCls = dark ? 't-title t-white' : 't-title';
  out += drawLabelLines(m.titleLines, { x: tx, y: top, width: textW, height: titleH }, tl, TITLE.size, titleCls, {
    align: 'left',
    valign: 'top',
    lineH: LINE.title,
  });
  let cy = top + titleH;
  if (m.stereoLines.length > 0) {
    out += drawLabelLines(m.stereoLines, { x: tx, y: cy, width: textW, height: stereoH }, tl, SMALL.size, dark ? 't-sm t-white' : 't-sm', {
      align: 'left',
      valign: 'top',
      lineH: LINE.stereo,
    });
    cy += stereoH;
  }
  cy = Math.max(cy, top + (n.icon ? TILE : 0));
  if (m.bodyLines.length > 0) {
    cy += BODY_GAP;
    out += drawLabelLines(m.bodyLines, { x: fx + pad, y: cy, width: Math.max(0, fw - pad * 2), height: m.bodyLines.length * LINE.body * k }, tl, SMALL.size, dark ? 't-sm t-white' : 't-sm', {
      align: 'left',
      valign: 'top',
      lineH: LINE.body,
    });
  }
  if (n.status) out += statusTag(n.status, fx + fw - pad - tagWidth(n.status), fy + pad + 2);
  return out;
}
