import type { PacketShape } from '../model/kinds.js';
import { drawnIconName } from '../model/icons/own-svg.js';
import { PACKET_SIZE } from '../model/limits.js';
import type { PacketDefinition } from '../model/scene/data.js';
import type { MotionBox } from '../motion/types.js';
import { r } from '../render/geometry.js';
import { esc } from '../render/pen.js';
import { inkOn } from '../render/gradient.js';
import { INK_HEX } from '../render/text-style.js';
import { isHexColor } from '../specs/color.js';
import type { SceneDefinitions } from '../specs/look.js';
import { icon } from '../svg.js';
import { measure, type TextStyle } from '../text.js';

/* A packet as it travels: a small figure with its centre in 0,0, its icon and its text. */

type Icons = SceneDefinitions['icons'];
type Shape = Exclude<PacketShape, 'none'>;

const USUAL_COLOR = 'var(--accent)';
/** How much of a figure its icon takes. */
const ICON_SHARE: Record<Shape, number> = { circle: 0.62, square: 0.68, diamond: 0.5, hexagon: 0.6, pill: 0.68 };
/** How much of a figure a short text may take, and how big its letters are, from the best to the smallest. */
const TEXT_SHARE: Record<Exclude<Shape, 'pill'>, number> = { circle: 0.74, square: 0.8, diamond: 0.5, hexagon: 0.78 };
const TEXT_SIZES = [0.6, 0.5, 0.42] as const;
const SMALLEST_TEXT = 7;
const PILL_RATIO = 1.8;
const RIM = 1.5;
const TAG: TextStyle = { size: 10.5, weight: 600 };
const TAG_GAP = 4;
const TAG_HALO = 3;

const sizeOf = ({ size = PACKET_SIZE }: PacketDefinition): number => size;
const shapeOf = ({ shape }: PacketDefinition): Shape => (shape === undefined || shape === 'none' ? 'circle' : shape);
const pillText = (size: number): TextStyle => ({ size: Math.max(6, Math.round(size * 6) / 10), weight: 600 });

/** The letters of a text that goes inside the figure. A pill takes the size of its text; the others only take one that fits. */
function insideText(packet: PacketDefinition): TextStyle | undefined {
  const { label, icon: name } = packet;
  const [shape, size] = [shapeOf(packet), sizeOf(packet)];
  if (!label) return undefined;
  if (shape === 'pill') return pillText(size);
  if (name !== undefined) return undefined;
  return TEXT_SIZES.map((share): TextStyle => ({ size: Math.round(size * share * 10) / 10, weight: 700 })).find(
    (style) => style.size >= SMALLEST_TEXT && measure(label, style) <= size * TEXT_SHARE[shape],
  );
}

/** The box of the figure alone. */
function figureSize(packet: PacketDefinition): { width: number; height: number } {
  const size = sizeOf(packet);
  if (packet.shape !== 'pill') return { width: size, height: size };
  if (!packet.label) return { width: size * PILL_RATIO, height: size };
  const text = measure(packet.label, pillText(size)) + size * 0.9;
  return { width: Math.max(size * PILL_RATIO, text + (packet.icon ? size * 0.8 : 0)), height: size };
}

const corners = (points: readonly (readonly [number, number])[]): string => `<path d="M${points.map(([x, y]) => `${r(x)} ${r(y)}`).join('L')}Z"/>`;

function figure(shape: Shape, width: number, height: number): string {
  const [x, y] = [width / 2, height / 2];
  switch (shape) {
    case 'circle':
      return `<circle r="${r(y)}"/>`;
    case 'diamond':
      return corners([[0, -y], [x, 0], [0, y], [-x, 0]]);
    case 'hexagon':
      return corners([[-x / 2, -y * 0.87], [x / 2, -y * 0.87], [x, 0], [x / 2, y * 0.87], [-x / 2, y * 0.87], [-x, 0]]);
    default:
      return `<rect x="${r(-x)}" y="${r(-y)}" width="${r(width)}" height="${r(height)}" rx="${r(shape === 'pill' ? y : height * 0.2)}"/>`;
  }
}

const iconMarkup = (name: string, x: number, size: number, icons: Icons): string => icon(drawnIconName(name, icons) ?? '', x - size / 2, -size / 2, r(size));

const textMarkup = (content: string, x: number, y: number, { size, weight }: TextStyle, style: string): string =>
  `<text x="${r(x)}" y="${r(y)}" text-anchor="middle" style="font-size:${size}px;font-weight:${weight};${style}">${esc(content)}</text>`;

export interface PacketDrawing {
  /** The figure alone, which is also what its trail repeats. */
  figure: string;
  /** The figure with its icon and its text. */
  whole: string;
}

/** Its colours are final (`resolveLook`); one without `color` takes the accent of the theme. */
export function drawPacket(packet: PacketDefinition, icons?: Icons): PacketDrawing {
  const color = packet.color ?? USUAL_COLOR;
  const { width, height } = figureSize(packet);
  const inside = insideText(packet);
  const glyph = packet.icon === undefined ? '' : iconMarkup(packet.icon, inside ? -width / 2 + height * 0.62 : 0, packet.shape === 'none' ? height : height * ICON_SHARE[packet.shape ?? 'circle'], icons);
  // Without the background and without an icon there would be nothing to see.
  const bare = packet.shape === 'none' && glyph !== '';
  const shape = shapeOf(packet);
  const ink = INK_HEX[isHexColor(color) ? inkOn(color) : 'light'];
  const body = `<g fill="${esc(color)}" stroke="var(--paper)" stroke-width="${RIM}">${figure(shape, width, height)}</g>`;
  const mark = glyph && `<g style="--blue:${bare ? esc(color) : ink};color:var(--blue)">${glyph}</g>`;
  const textInk = packet.textColor;
  const label = inside && packet.label
    ? textMarkup(packet.label, glyph ? height * 0.4 : 0, inside.size * 0.35, inside, `fill:${esc(textInk ?? ink)}`)
    : packet.label
      ? textMarkup(packet.label, 0, -height / 2 - TAG_GAP, TAG, `fill:${esc(textInk ?? 'var(--ink)')};stroke:var(--paper);stroke-width:${TAG_HALO}px;stroke-linejoin:round;paint-order:stroke`)
      : '';
  return { figure: bare ? mark : body, whole: (bare ? '' : body) + mark + label };
}

/** The room a packet takes around its centre, with its text. */
export function packetBox(packet: PacketDefinition): MotionBox {
  const { width, height } = figureSize(packet);
  const tag = packet.label && !insideText(packet) ? measure(packet.label, TAG) + TAG_HALO : 0;
  const [w, top] = [Math.max(width + RIM, tag), height / 2 + (tag > 0 ? TAG_GAP + TAG.size + TAG_HALO / 2 : RIM / 2)];
  return { x: -w / 2, y: -top, width: w, height: top + height / 2 + RIM / 2 };
}
