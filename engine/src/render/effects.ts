import { z } from 'zod';
import { normalizeAngle } from '../geometry-rotation.js';
import { isArrowMotion } from '../model/kinds.js';
import { EffectsShape, OpacitySchema, type EdgeMotion, type Effects } from '../specs/style.js';
import { usedPaint } from './body-paint.js';
import { center, r, type Box } from './geometry.js';
import type { NodeLook } from './paint.js';
import { dataBox, esc, NO_ICONS, type IconPen } from './pen.js';
import { FILTER_SPAN, bodyCast, ownShadow, shadowName, shadowPaint, shadowReach } from './shadow.js';
import { withParts, type PartedNode } from './nodes/parts.js';
import { footprint, type Turn } from './turn.js';

/** What wraps the drawing of a box. */
export interface Wrapped extends Effects {
  opacity?: number;
}

const EffectsSchema = z.object(EffectsShape);
const FadeSchema = z.object({ opacity: OpacitySchema.optional() });

/** The shadow and turn of a spec object, none when any of them is invalid, and its opacity. */
export function effectsOf(o: unknown): Wrapped {
  const parsed = EffectsSchema.safeParse(o);
  const fade = FadeSchema.safeParse(o);
  return { ...(parsed.success ? parsed.data : {}), ...(fade.success ? fade.data : {}) };
}

/** ` opacity="0.5"`, or '' when it is not set. */
export const opacityAttr = (opacity: number | undefined): string => (opacity === undefined ? '' : ` opacity="${opacity}"`);

/** The layer with the opacity of an element, inside the group that the presets fade. */
export const ownLayer = (opacity: number | undefined, drawing: string): string => (opacity === undefined ? drawing : `<g class="oak-own"${opacityAttr(opacity)}>${drawing}</g>`);

/** Turn of a box in `0 <= a < 360`; 0 when it has none. */
export const angleOf = (e: Effects): number => normalizeAngle(e.rotate ?? 0);

/** ` data-rotate="30"` for the group of a turned box, or ''. `data-x…` stay those of the unrotated box. */
export function rotateAttr(e: Effects): string {
  const angle = angleOf(e);
  return angle === 0 ? '' : ` data-rotate="${angle}"`;
}

/** A frame without paint, for a body too thin for the area of its filter to hold the whole shadow. */
function castRoom(e: Effects, b: Box): string {
  const angle = angleOf(e);
  const { width, height } = footprint(b, angle === 0 ? undefined : { angle });
  const reach = shadowReach(shadowPaint(e));
  if (Math.max(reach.left, reach.right) <= width * FILTER_SPAN && Math.max(reach.top, reach.bottom) <= height * FILTER_SPAN) return '';
  const room = effectsRoom(e, b);
  return `<rect class="oak-cast-room" x="${r(room.x)}" y="${r(room.y)}" width="${r(room.width)}" height="${r(room.height)}"/>`;
}

/**
 * The drawing of a box inside its turn, its shadow and its opacity, in that order, so the shadow always falls the same way. The
 * shadow comes from a copy of the body under the drawing (`oak-cast`), of which only what falls outside it is seen.
 */
export function withEffects(e: Wrapped, b: Box, drawing: string): string {
  const angle = angleOf(e);
  const c = center(b);
  const turn = angle === 0 ? '' : `rotate(${angle} ${r(c.x)} ${r(c.y)})`;
  const turned = turn === '' ? drawing : `<g class="oak-rot" transform="${turn}">${drawing}</g>`;
  const shadow = shadowName(e);
  if (shadow === undefined) return ownLayer(e.opacity, turned);
  const own = ownShadow(e);
  const filter = own ? ` style="filter:url(#${own.id})"` : '';
  const cast = shadow === 'none' ? '' : `<g class="oak-cast"${filter}>${own ? `<defs>${own.def}</defs>` : ''}${castRoom(e, b)}${bodyCast(drawing, turn)}</g>`;
  return ownLayer(e.opacity, `<g class="oak-shadow-${shadow}">${cast}${turned}</g>`);
}

/** The room the drawing of a box takes with its turn and its shadow. */
export function effectsRoom(e: Effects, b: Box): Box {
  const angle = angleOf(e);
  const { x, y, width, height } = footprint(b, angle === 0 ? undefined : { angle });
  const reach = shadowReach(shadowPaint(e));
  return { x: x - reach.left, y: y - reach.top, width: width + reach.left + reach.right, height: height + reach.top + reach.bottom };
}

/** `<g class="oak-node">` of an element. `title`: a `<title>`, left out of the effects. */
export function nodeGroup(n: Wrapped & PartedNode, b: Box, look: NodeLook, drawing: string, title = '', outline?: Turn, pen: IconPen = NO_ICONS): string {
  const { attrs, defs } = usedPaint(look, drawing);
  const inside = n.drawnParts ? withParts({ ...n, drawnParts: n.drawnParts }, b, drawing, outline, pen) : drawing;
  return `<g class="oak-node" data-id="${esc(n.id)}" ${dataBox(b)}${rotateAttr(n)}${attrs}>${title}${withEffects(n, b, inside + defs)}</g>`;
}

/** ` data-motion="dot" data-speed="fast"` of a connection, only what is set; the name of an animation of the file stays out of the drawing. */
export const motionAttrs = (e: EdgeMotion): string =>
  (isArrowMotion(e.motion) ? ` data-motion="${e.motion}"` : '') + (e.speed === undefined ? '' : ` data-speed="${e.speed}"`) + (e.travel === undefined ? '' : ` data-travel="${e.travel}"`);
