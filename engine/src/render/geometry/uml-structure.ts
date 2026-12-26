import type { UmlStructureGeometry } from '../../model/kinds.js';
import { r } from '../geometry.js';
import { TEXT_PAD } from '../text-style.js';
import {
  cornerInset,
  cornerOf,
  cornerRoom,
  dims,
  ellipseD,
  ellipsePart,
  MIN_SIZE,
  pathPart,
  polygonD,
  rectD,
  rectPart,
  rowsCorner,
} from './paths.js';
import type { GeometryFamily, ShapePart } from './types.js';

const ICON_W = 14;
const ICON_H = 12;
const ICON_INSET = 6;
const PORT_ROOM = 18;
const PORT_STEM = 8;
const PORT_R = 5;
const LOLLIPOP_RATIO = 0.6;
const ARTIFACT_FOLD = 12;

function componentIcon(ix: number, iy: number): string {
  const x0 = ix + 4;
  const x1 = ix + ICON_W;
  const y1 = iy + ICON_H;
  return [
    `M${r(x0)} ${r(iy)}`,
    `H${r(x1)}`,
    `V${r(y1)}`,
    `H${r(x0)}`,
    `V${r(iy + 10)}`,
    `H${r(ix)}`,
    `V${r(iy + 7)}`,
    `H${r(x0)}`,
    `V${r(iy + 5)}`,
    `H${r(ix)}`,
    `V${r(iy + 2)}`,
    `H${r(x0)}`,
    'Z',
  ].join('');
}

export const UML_STRUCTURE_GEOMETRY: GeometryFamily<UmlStructureGeometry> = {
  'class-box': {
    build({ box, params }) {
      const { x, y, w, h } = dims(box);
      const head = Math.min(26, h);
      const mid = head + Math.max(0, h - head) / 2;
      const rad = rowsCorner(params, 0, w, h);
      const across = (at: number): string => {
        const inset = cornerInset(rad, Math.min(at, h - at));
        return `M${r(x + inset)} ${r(y + at)}H${r(x + w - inset)}`;
      };
      return {
        parts: [rectPart(x, y, w, h, rad, 'body'), pathPart(across(head) + across(mid), 'detail')],
        body: 0,
        outline: rectD(x, y, w, h, rad),
        inset: [0, head, 0, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
    corners: true,
  },
  package: {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const tw = Math.min(60, w);
      const th = Math.min(18, h);
      const outline = `M${r(x)} ${r(y)}H${r(x + tw)}V${r(y + th)}H${r(x + w)}V${r(y + h)}H${r(x)}Z`;
      return {
        parts: [rectPart(x, y, tw, th, 0, 'body'), rectPart(x, y + th, w, Math.max(0, h - th), 0, 'body')],
        body: undefined,
        outline,
        inset: [0, th, 0, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: { w: 80, h: 60 },
  },
  component: {
    build({ box, params }) {
      const { x, y, w, h, cy } = dims(box);
      const ports = typeof params.ports === 'string' ? params.ports : '';
      const provided = ports === 'provided' || ports === 'both';
      const required = ports === 'required' || ports === 'both';
      const left = required ? PORT_ROOM : 0;
      const right = provided ? PORT_ROOM : 0;
      const bx = x + left;
      const bw = Math.max(0, w - left - right);
      const rad = cornerOf(params, 4, bw, h);
      const at = cornerRoom(rad, ICON_INSET);
      const parts: ShapePart[] = [
        rectPart(bx, y, bw, h, rad, 'body'),
        pathPart(componentIcon(bx + bw - at - ICON_W, y + at), 'detail'),
      ];
      if (provided) {
        const edge = bx + bw;
        const stemEnd = edge + PORT_STEM;
        parts.push(pathPart(`M${r(edge)} ${r(cy)}H${r(stemEnd)}`, 'detail'));
        parts.push(ellipsePart(stemEnd + PORT_R, cy, PORT_R, PORT_R, 'detail'));
      }
      if (required) {
        const edge = bx;
        const apex = edge - PORT_STEM;
        const cx = apex - PORT_R;
        const socket = `M${r(edge)} ${r(cy)}H${r(apex)}M${r(cx)} ${r(cy - PORT_R)}A${r(PORT_R)} ${r(PORT_R)} 0 0 1 ${r(cx)} ${r(cy + PORT_R)}`;
        parts.push(pathPart(socket, 'detail'));
      }
      return {
        parts,
        body: provided || required ? undefined : 0,
        outline: rectD(x, y, w, h, params.radius === undefined && (provided || required) ? 4 : rad),
        inset: [left, 0, right + 26, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: { w: 80, h: 48 },
    corners: true,
  },
  cube: {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const s = Math.min(14, w / 4, h / 4);
      const body = `M${r(x)} ${r(y + s)}L${r(x + s)} ${r(y)}H${r(x + w)}V${r(y + h - s)}L${r(x + w - s)} ${r(y + h)}H${r(x)}Z`;
      const top = `M${r(x)} ${r(y + s)}L${r(x + s)} ${r(y)}H${r(x + w)}L${r(x + w - s)} ${r(y + s)}Z`;
      const side = `M${r(x + w - s)} ${r(y + s)}L${r(x + w)} ${r(y)}V${r(y + h - s)}L${r(x + w - s)} ${r(y + h)}Z`;
      const detail = `M${r(x)} ${r(y + s)}H${r(x + w - s)}V${r(y + h)}M${r(x + w - s)} ${r(y + s)}L${r(x + w)} ${r(y)}`;
      return {
        parts: [
          pathPart(body, 'body'),
          pathPart(top, 'shade'),
          pathPart(side, 'shade'),
          pathPart(detail, 'detail'),
        ],
        body: 0,
        outline: body,
        inset: [0, s, s, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
  },
  actor: {
    build({ box }) {
      const { x, y, w, h, cx } = dims(box);
      const headR = 0.125 * h;
      const headCy = y + headR;
      const hips = y + (2 * h) / 3;
      const armY = y + 0.35 * h;
      const limbs = [
        `M${r(cx)} ${r(y + 2 * headR)}V${r(hips)}`,
        `M${r(cx - 0.4 * w)} ${r(armY)}H${r(cx + 0.4 * w)}`,
        `M${r(cx)} ${r(hips)}L${r(x)} ${r(y + h)}`,
        `M${r(cx)} ${r(hips)}L${r(x + w)} ${r(y + h)}`,
      ].join('');
      const head = ellipseD(cx, headCy, headR, headR);
      return {
        parts: [ellipsePart(cx, headCy, headR, headR, 'detail'), pathPart(limbs, 'detail')],
        body: undefined,
        outline: `${head} ${limbs}`,
        inset: [0, 0, 0, 0],
      };
    },
    fit: { mode: 'caption' },
    minSize: { w: 40, h: 70 },
  },
  artifact: {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const fold = Math.min(ARTIFACT_FOLD, w, h);
      const outline = `M${r(x)} ${r(y)}H${r(x + w - fold)}L${r(x + w)} ${r(y + fold)}V${r(y + h)}H${r(x)}Z`;
      const foldLine = `M${r(x + w - fold)} ${r(y)}V${r(y + fold)}H${r(x + w)}`;
      const foldShade = polygonD([
        { x: x + w - fold, y },
        { x: x + w, y: y + fold },
        { x: x + w - fold, y: y + fold },
      ]);
      const ix = x + w - ICON_INSET - 10;
      const iy = y + ICON_INSET;
      const icon = [
        `M${r(ix)} ${r(iy)}`,
        `H${r(ix + 7)}`,
        `L${r(ix + 10)} ${r(iy + 3)}`,
        `V${r(iy + 12)}`,
        `H${r(ix)}Z`,
        `M${r(ix + 7)} ${r(iy)}V${r(iy + 3)}H${r(ix + 10)}`,
      ].join('');
      return {
        parts: [
          pathPart(outline, 'body'),
          pathPart(foldLine, 'detail'),
          pathPart(foldShade, 'shade'),
          pathPart(icon, 'detail'),
        ],
        body: 0,
        outline,
        inset: [0, 14, 0, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: { w: 80, h: 50 },
  },
  lollipop: {
    build({ box }) {
      const { x, w, h, cy } = dims(box);
      const radius = (LOLLIPOP_RATIO * Math.min(w, h)) / 2;
      const cx = x + w - radius;
      const outline = ellipseD(cx, cy, radius, radius);
      return {
        parts: [ellipsePart(cx, cy, radius, radius, 'body'), pathPart(`M${r(x)} ${r(cy)}H${r(cx - radius)}`, 'detail')],
        body: 0,
        outline,
        inset: [0, 0, 0, 0],
      };
    },
    fit: { mode: 'caption' },
    minSize: MIN_SIZE,
  },
  socket: {
    build({ box }) {
      const { x, w, h, cy } = dims(box);
      const radius = (LOLLIPOP_RATIO * Math.min(w, h)) / 2;
      const cx = x + w - radius;
      const d = [
        `M${r(x)} ${r(cy)}H${r(cx - radius)}`,
        `M${r(cx)} ${r(cy - radius)}A${r(radius)} ${r(radius)} 0 0 0 ${r(cx)} ${r(cy + radius)}`,
      ].join('');
      return {
        parts: [pathPart(d, 'detail')],
        body: undefined,
        outline: d,
        inset: [0, 0, 0, 0],
      };
    },
    fit: { mode: 'caption' },
    minSize: MIN_SIZE,
  },
  subject: {
    build({ box, params, text }) {
      const { x, y, w, h } = dims(box);
      const rad = rowsCorner(params, 0, w, h);
      const bandH = Math.min(h, Math.max(30, (text?.h ?? 0) + 2 * TEXT_PAD.y));
      return {
        parts: [
          rectPart(x, y, w, h, rad, 'body', 'dashed'),
          pathPart(`M${r(x)} ${r(y + bandH)}H${r(x + w)}`, 'detail'),
        ],
        body: 0,
        outline: rectD(x, y, w, h, rad),
        inset: [0, 0, 0, Math.max(0, h - bandH)],
      };
    },
    fit: { mode: 'band' },
    minSize: { w: 80, h: 60 },
    corners: true,
  },
};
