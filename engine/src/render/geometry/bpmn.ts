import type { BpmnGeometry, GeometryParams } from '../../model/kinds.js';
import { r, type Point } from '../geometry.js';
import { cornerOf, cornerRoom, dims, ellipseD, ellipsePart, pathPart, polygonD, rectD, rectPart } from './paths.js';
import type { GeometryFamily, GeometryRecipe, Insets, ShapePart } from './types.js';

const paramStr = (params: GeometryParams, key: string): string | undefined => {
  const value = params[key];
  return typeof value === 'string' ? value : undefined;
};

const paramFlag = (params: GeometryParams, key: string): boolean => params[key] === true;

function annulusD(cx: number, cy: number, outer: number, inner: number): string {
  const ring = ellipseD(cx, cy, outer, outer);
  if (inner <= 0.001) return ring;
  const hole = [
    `M${r(cx + inner)} ${r(cy)}`,
    `A${r(inner)} ${r(inner)} 0 1 0 ${r(cx - inner)} ${r(cy)}`,
    `A${r(inner)} ${r(inner)} 0 1 0 ${r(cx + inner)} ${r(cy)}`,
    'Z',
  ].join('');
  return ring + hole;
}

function filledEnvelopeD(x: number, y: number, w: number, h: number): string {
  const outer = rectD(x, y, w, h, 0);
  const t = Math.max(0.8, h * 0.14);
  const left = x + w * 0.06;
  const right = x + w * 0.94;
  const top = y + h * 0.12;
  const tip = y + h * 0.58;
  const hole = polygonD([
    { x: left, y: top + t },
    { x: x + w / 2, y: tip + t },
    { x: right, y: top + t },
    { x: right, y: top },
    { x: x + w / 2, y: tip },
    { x: left, y: top },
  ]);
  return outer + hole;
}

function envelopeParts(x: number, y: number, w: number, h: number, filled: boolean): ShapePart[] {
  if (filled) return [pathPart(filledEnvelopeD(x, y, w, h), 'solid')];
  const V = `M${r(x + w * 0.06)} ${r(y + h * 0.12)}L${r(x + w / 2)} ${r(y + h * 0.58)}L${r(x + w * 0.94)} ${r(y + h * 0.12)}`;
  return [rectPart(x, y, w, h, Math.min(1, w / 2, h / 2), 'detail'), pathPart(V, 'detail')];
}

function waveD(x: number, y: number, len: number): string {
  const step = len / 3;
  return `M${r(x)} ${r(y)}q${r(step / 2)} -0.9 ${r(step)} 0t${r(step)} 0t${r(step)} 0`;
}

function manualHandD(ix: number, iy: number): string {
  const p = (x: number, y: number): string => `${r(ix + x)} ${r(iy + y)}`;
  return [
    `M${p(4.5, 14.6)}`,
    `Q${p(4.5, 15.2)} ${p(5.1, 15.2)}`,
    `H${r(ix + 12.5)}`,
    `Q${p(13.1, 15.2)} ${p(13.1, 14.6)}`,
    `V${r(iy + 4.9)}`,
    `Q${p(13.1, 4)} ${p(12.1, 4)}`,
    `Q${p(11.1, 4)} ${p(11.1, 4.9)}`,
    `V${r(iy + 6.9)}`,
    `H${r(ix + 10.95)}`,
    `V${r(iy + 3.4)}`,
    `Q${p(10.95, 2.5)} ${p(9.95, 2.5)}`,
    `Q${p(8.95, 2.5)} ${p(8.95, 3.4)}`,
    `V${r(iy + 6.9)}`,
    `H${r(ix + 8.8)}`,
    `V${r(iy + 2.8)}`,
    `Q${p(8.8, 1.9)} ${p(7.8, 1.9)}`,
    `Q${p(6.8, 1.9)} ${p(6.8, 2.8)}`,
    `V${r(iy + 6.9)}`,
    `H${r(ix + 6.65)}`,
    `V${r(iy + 4.2)}`,
    `Q${p(6.65, 3.3)} ${p(5.65, 3.3)}`,
    `Q${p(4.65, 3.3)} ${p(4.65, 4.2)}`,
    `V${r(iy + 7.6)}`,
    `Q${p(3.2, 7.4)} ${p(2.3, 8.1)}`,
    `Q${p(1.4, 8.8)} ${p(1.9, 9.7)}`,
    `Q${p(2.5, 10.7)} ${p(4.5, 10.5)}`,
    'Z',
  ].join('');
}

function taskMarker(marker: string, ix: number, iy: number): ShapePart[] {
  const cx = ix + 8;
  const cy = iy + 8;
  switch (marker) {
    case 'user':
      return [
        ellipsePart(cx, iy + 5, 3, 3, 'detail'),
        pathPart(`M${r(ix + 2.2)} ${r(iy + 14.6)}C${r(ix + 2.2)} ${r(iy + 9.4)} ${r(ix + 13.8)} ${r(iy + 9.4)} ${r(ix + 13.8)} ${r(iy + 14.6)}`, 'detail'),
      ];
    case 'service': {
      const teeth: string[] = [];
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const c = Math.cos(a);
        const s = Math.sin(a);
        teeth.push(`M${r(cx + 4 * c)} ${r(cy + 4 * s)}L${r(cx + 6.9 * c)} ${r(cy + 6.9 * s)}`);
      }
      return [ellipsePart(cx, cy, 4, 4, 'detail'), pathPart(teeth.join(''), 'detail')];
    }
    case 'script':
      return [
        rectPart(ix + 2.5, iy + 1, 11, 14, 1, 'detail'),
        pathPart(
          [5.2, 8.5, 11.8].map((y) => waveD(ix + 4.5, iy + y, 7)).join(''),
          'detail',
        ),
      ];
    case 'manual':
      return [pathPart(manualHandD(ix, iy), 'detail')];
    case 'send':
      return envelopeParts(ix + 1, iy + 3, 14, 10, true);
    case 'receive':
      return envelopeParts(ix + 1, iy + 3, 14, 10, false);
    case 'rule':
      return [
        rectPart(ix + 1.5, iy + 1.5, 13, 13, 1, 'detail'),
        pathPart(
          [5.2, 8.8, 12.4].map((y) => `M${r(ix + 1.5)} ${r(iy + y)}H${r(ix + 14.5)}`).join(''),
          'detail',
        ),
      ];
    default:
      return [];
  }
}

const TASK_RADIUS = 10;
const TASK_MARKER_INSET = 6;
const TASK_MARKER_ROOM = 24;
const TASK_EXPAND = 14;
const TASK_EXPAND_ROOM = 18;

const taskRecipe: GeometryRecipe = {
  build({ box, params }) {
    const { x, y, w, h, cx } = dims(box);
    const rad = cornerOf(params, TASK_RADIUS, w, h);
    const outline = rectD(x, y, w, h, rad);
    const parts: ShapePart[] = [rectPart(x, y, w, h, rad, 'body')];
    if (paramFlag(params, 'thick')) {
      const inset = Math.min(2, w / 4, h / 4);
      parts.push(
        rectPart(x + inset, y + inset, Math.max(0, w - 2 * inset), Math.max(0, h - 2 * inset), Math.max(0, rad - inset), 'detail'),
      );
    }
    const marker = paramStr(params, 'marker');
    const at = cornerRoom(rad, TASK_MARKER_INSET);
    if (marker !== undefined) parts.push(...taskMarker(marker, x + at, y + at));
    const expand = paramFlag(params, 'expand');
    if (expand) {
      const sx = cx - TASK_EXPAND / 2;
      const sy = y + h - TASK_EXPAND_ROOM;
      parts.push(rectPart(sx, sy, TASK_EXPAND, TASK_EXPAND, 0, 'detail'));
      const px = cx;
      const py = sy + TASK_EXPAND / 2;
      parts.push(pathPart(`M${r(px - 3.5)} ${r(py)}H${r(px + 3.5)}M${r(px)} ${r(py - 3.5)}V${r(py + 3.5)}`, 'detail'));
    }
    const inset: Insets = [
      0.3 * rad,
      marker !== undefined ? TASK_MARKER_ROOM : 0,
      0.3 * rad,
      expand ? TASK_EXPAND_ROOM : 0,
    ];
    return { parts, body: 0, outline, inset };
  },
  fit: { mode: 'box' },
  minSize: { w: 80, h: 56 },
  corners: true,
};

function eventSymbol(symbol: string | undefined, outline: string, cx: number, cy: number, s: number, radius: number): ShapePart[] {
  switch (symbol) {
    case 'message':
      return envelopeParts(cx - (s * 0.92) / 2, cy - (s * 0.68) / 2, s * 0.92, s * 0.68, outline === 'throw' || outline === 'end');
    case 'timer': {
      const rs = s / 2;
      const ticks: string[] = [];
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        const c = Math.cos(a);
        const sn = Math.sin(a);
        ticks.push(`M${r(cx + rs * 0.78 * c)} ${r(cy + rs * 0.78 * sn)}L${r(cx + rs * 0.94 * c)} ${r(cy + rs * 0.94 * sn)}`);
      }
      const hands = `M${r(cx)} ${r(cy)}V${r(cy - rs * 0.58)}M${r(cx)} ${r(cy)}L${r(cx + rs * 0.42)} ${r(cy + rs * 0.12)}`;
      return [ellipsePart(cx, cy, rs, rs, 'detail'), pathPart(ticks.join(''), 'detail'), pathPart(hands, 'detail')];
    }
    case 'signal': {
      const filled = outline === 'throw' || outline === 'end';
      const triangle = polygonD([
        { x: cx, y: cy - s * 0.46 },
        { x: cx - s * 0.48, y: cy + s * 0.4 },
        { x: cx + s * 0.48, y: cy + s * 0.4 },
      ]);
      return [pathPart(triangle, filled ? 'solid' : 'detail')];
    }
    case 'conditional': {
      const w = s * 0.78;
      const h = s * 0.94;
      const x = cx - w / 2;
      const y = cy - h / 2;
      const lines: string[] = [];
      for (let i = 0; i < 4; i++) {
        const ly = y + h * (0.24 + i * 0.18);
        lines.push(`M${r(x + w * 0.18)} ${r(ly)}H${r(x + w * 0.82)}`);
      }
      return [rectPart(x, y, w, h, Math.min(1, w / 2, h / 2), 'detail'), pathPart(lines.join(''), 'detail')];
    }
    case 'error': {
      const filled = outline === 'end';
      const bolt = polygonD([
        { x: cx + 0.12 * s, y: cy - 0.5 * s },
        { x: cx - 0.3 * s, y: cy + 0.04 * s },
        { x: cx - 0.02 * s, y: cy + 0.04 * s },
        { x: cx - 0.14 * s, y: cy + 0.5 * s },
        { x: cx + 0.3 * s, y: cy - 0.04 * s },
        { x: cx + 0.02 * s, y: cy - 0.04 * s },
      ]);
      return [pathPart(bolt, filled ? 'solid' : 'detail')];
    }
    case 'terminate':
      return [ellipsePart(cx, cy, 0.6 * radius, 0.6 * radius, 'solid')];
    case 'link': {
      const filled = outline === 'throw';
      const l = cx - s * 0.46;
      const m = cx + s * 0.08;
      const right = cx + s * 0.46;
      const shaft = s * 0.17;
      const head = s * 0.36;
      const arrow = polygonD([
        { x: l, y: cy - shaft },
        { x: m, y: cy - shaft },
        { x: m, y: cy - head },
        { x: right, y: cy },
        { x: m, y: cy + head },
        { x: m, y: cy + shaft },
        { x: l, y: cy + shaft },
      ]);
      return [pathPart(arrow, filled ? 'solid' : 'detail')];
    }
    default:
      return [];
  }
}

const eventRecipe: GeometryRecipe = {
  build({ box, params }) {
    const { w, h, cx, cy } = dims(box);
    const d = Math.min(w, h);
    const radius = d / 2;
    const outline = paramStr(params, 'outline') ?? 'start';
    const symbol = paramStr(params, 'symbol');
    const parts: ShapePart[] = [];
    if (outline === 'end') {
      parts.push(pathPart(annulusD(cx, cy, radius, Math.max(0, radius - 3)), 'solid'));
    } else {
      parts.push(ellipsePart(cx, cy, radius, radius, 'body'));
      if (outline === 'catch' || outline === 'throw') {
        const inner = Math.max(0, radius - 3);
        parts.push(ellipsePart(cx, cy, inner, inner, 'detail'));
      }
    }
    parts.push(...eventSymbol(symbol, outline, cx, cy, 0.55 * d, radius));
    return { parts, body: 0, outline: ellipseD(cx, cy, radius, radius), inset: [0, 0, 0, 0] };
  },
  fit: { mode: 'caption' },
  minSize: { w: 40, h: 40 },
};

function barD(cx: number, cy: number, angle: number, halfLen: number, halfThick: number): string {
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const vx = -uy;
  const vy = ux;
  const at = (a: number, b: number): Point => ({ x: cx + ux * a + vx * b, y: cy + uy * a + vy * b });
  return polygonD([at(-halfLen, -halfThick), at(halfLen, -halfThick), at(halfLen, halfThick), at(-halfLen, halfThick)]);
}

function starParts(cx: number, cy: number, radius: number, angles: readonly number[]): ShapePart[] {
  const halfLen = radius * 0.42;
  const halfThick = Math.max(0.75, radius * 0.055);
  return angles.map((angle) => pathPart(barD(cx, cy, angle, halfLen, halfThick), 'solid'));
}

function pentagonD(cx: number, cy: number, radius: number): string {
  const points: Point[] = [];
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    points.push({ x: cx + radius * Math.cos(a), y: cy + radius * Math.sin(a) });
  }
  return polygonD(points);
}

const gatewayRecipe: GeometryRecipe = {
  build({ box, params }) {
    const { w, h, cx, cy } = dims(box);
    const radius = Math.min(w, h) / 2;
    const diamond = polygonD([
      { x: cx, y: cy - radius },
      { x: cx + radius, y: cy },
      { x: cx, y: cy + radius },
      { x: cx - radius, y: cy },
    ]);
    const parts: ShapePart[] = [pathPart(diamond, 'body')];
    const type = paramStr(params, 'type') ?? 'exclusive';
    switch (type) {
      case 'parallel':
        parts.push(...starParts(cx, cy, radius, [0, Math.PI / 2]));
        break;
      case 'inclusive': {
        const outer = radius * 0.45;
        const thickness = Math.max(1, radius * 0.11);
        parts.push(pathPart(annulusD(cx, cy, outer, Math.max(0, outer - thickness)), 'solid'));
        break;
      }
      case 'event-based': {
        const outer = radius * 0.45;
        const inner = radius * 0.35;
        parts.push(ellipsePart(cx, cy, outer, outer, 'detail'));
        parts.push(ellipsePart(cx, cy, inner, inner, 'detail'));
        parts.push(pathPart(pentagonD(cx, cy, radius * 0.2), 'detail'));
        break;
      }
      case 'complex':
        parts.push(...starParts(cx, cy, radius, [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4]));
        break;
      default:
        parts.push(...starParts(cx, cy, radius, [Math.PI / 4, -Math.PI / 4]));
        break;
    }
    return { parts, body: 0, outline: diamond, inset: [0, 0, 0, 0] };
  },
  fit: { mode: 'caption' },
  minSize: { w: 50, h: 50 },
};

function blockArrowD(x: number, y: number, w: number, h: number): string {
  const shaft = y + h * 0.25;
  const neck = x + w * 0.58;
  return polygonD([
    { x, y: shaft },
    { x: neck, y: shaft },
    { x: neck, y },
    { x: x + w, y: y + h / 2 },
    { x: neck, y: y + h },
    { x: neck, y: y + h * 0.75 },
    { x, y: y + h * 0.75 },
  ]);
}

const dataObjectRecipe: GeometryRecipe = {
  build({ box, params }) {
    const { x, y, w, h } = dims(box);
    const fold = Math.min(10, w * 0.4, h * 0.4);
    const outline = `M${r(x)} ${r(y)}H${r(x + w - fold)}L${r(x + w)} ${r(y + fold)}V${r(y + h)}H${r(x)}Z`;
    const parts: ShapePart[] = [
      pathPart(outline, 'body'),
      pathPart(`M${r(x + w - fold)} ${r(y)}V${r(y + fold)}H${r(x + w)}`, 'detail'),
    ];
    const io = paramStr(params, 'io');
    if (io === 'input' || io === 'output') {
      const aw = Math.min(18, Math.max(0, w - 8));
      const ah = Math.min(10, Math.max(0, h - 8));
      parts.push(pathPart(blockArrowD(x + 4, y + 4, aw, ah), io === 'output' ? 'solid' : 'detail'));
    }
    return { parts, body: 0, outline, inset: [0, 0, 0, 0] };
  },
  fit: { mode: 'caption' },
  minSize: { w: 40, h: 60 },
};

const dataStoreRecipe: GeometryRecipe = {
  build({ box }) {
    const { x, y, w, h } = dims(box);
    const rx = w / 2;
    const ry = Math.min(8, h / 6);
    const topY = y + ry;
    const bottomY = y + h - ry;
    const outline = [
      `M${r(x)} ${r(topY)}`,
      `A${r(rx)} ${r(ry)} 0 0 1 ${r(x + w)} ${r(topY)}`,
      `V${r(bottomY)}`,
      `A${r(rx)} ${r(ry)} 0 0 1 ${r(x)} ${r(bottomY)}`,
      'Z',
    ].join('');
    const parts: ShapePart[] = [pathPart(outline, 'body')];
    const step = ry * 0.55;
    for (let i = 0; i < 3; i++) {
      const arcY = topY + i * step;
      parts.push(pathPart(`M${r(x)} ${r(arcY)}A${r(rx)} ${r(ry)} 0 0 0 ${r(x + w)} ${r(arcY)}`, 'detail'));
    }
    return { parts, body: 0, outline, inset: [0, 0, 0, 0] };
  },
  fit: { mode: 'caption' },
  minSize: { w: 60, h: 60 },
};

export const BPMN_GEOMETRY: GeometryFamily<BpmnGeometry> = {
  'bpmn-task': taskRecipe,
  'bpmn-event': eventRecipe,
  'bpmn-gateway': gatewayRecipe,
  'bpmn-data-object': dataObjectRecipe,
  'bpmn-data-store': dataStoreRecipe,
};
