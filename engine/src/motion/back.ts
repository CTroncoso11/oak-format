import { type ArrowSpeed, type BackMotion } from '../model/kinds.js';
import type { PageLook } from '../specs/dress.js';
import { attrsOf } from './markup.js';
import { PACE, fitPeriod, freeLoopOf, isSpeed, ms } from './pace.js';

/* The background of a page that moves by itself (`patternMotion`, `auraMotion`, `speed`). */

type Moving = Exclude<BackMotion, 'none'>;
type Layer = 'pattern' | 'aura';

export interface BackMove {
  layer: Layer;
  motion: Moving;
  speed: ArrowSpeed;
}

/** There and back for the lights; a pattern goes always the same way. */
const PERIOD_MS: Record<Layer, Record<Moving, number>> = { pattern: { drift: 4000, pulse: 4000 }, aura: { drift: 12_000, pulse: 6000 } };
const LAYERS: readonly Layer[] = ['pattern', 'aura'];
const BACK_OPEN = /<g class="oak-page-back"[^>]*>/;

const isMoving = (v: string | undefined): v is Moving => v === 'drift' || v === 'pulse';
const periodOf = ({ layer, motion, speed }: BackMove): number => PERIOD_MS[layer][motion] * PACE[speed];

/** What the group of the background says of its movement; nothing when it is still. */
export function backAttributes({ pattern = 'none', patternMotion, aura, auraTo, auraMotion, speed }: PageLook): string {
  const moves = [
    ...(pattern !== 'none' && isMoving(patternMotion) ? [` data-back-pattern="${patternMotion}"`] : []),
    ...((aura ?? auraTo) !== undefined && isMoving(auraMotion) ? [` data-back-aura="${auraMotion}"`] : []),
  ];
  return moves.length === 0 ? '' : `${moves.join('')}${speed === undefined || speed === 'normal' ? '' : ` data-speed="${speed}"`}`;
}

export function backMovesOf(svg: string): BackMove[] {
  const attrs = attrsOf(BACK_OPEN.exec(svg)?.[0] ?? '');
  const speed = attrs.get('data-speed');
  return LAYERS.flatMap((layer) => {
    const motion = attrs.get(`data-back-${layer}`);
    return isMoving(motion) ? [{ layer, motion, speed: isSpeed(speed) ? speed : 'normal' }] : [];
  });
}

/** Length of a loop where the background, and lines that need `otherMs`, end as they started. */
export const backLoopMs = (moves: readonly BackMove[], otherMs = 0): number => freeLoopOf([...moves.map(periodOf), otherMs]);

const FRAMES: Record<Moving, (layer: Layer) => string> = {
  drift: (layer) => (layer === 'pattern' ? 'to{transform:translate(var(--back-x),var(--back-y))}' : '50%{transform:translate(var(--back-x),var(--back-y))}'),
  pulse: () => '50%{opacity:.25}',
};
const STOPPED = '.oak-page-back [data-layer]{animation:none!important}';
/** The choice of the panel, on the root, wins over the one of the system. */
const STILL = `@media (prefers-reduced-motion: reduce){${STOPPED.replaceAll('.oak-page-back', ':root:not(.motion-full) .oak-page-back')}}${STOPPED.replaceAll('.oak-page-back', ':root.motion-reduced .oak-page-back')}@media print{${STOPPED}}`;

/** The rules of a background that moves, each period fitted to a loop of `totalMs`. */
export function backMotionCss(moves: readonly BackMove[], totalMs?: number): string {
  if (moves.length === 0) return '';
  const names = new Set<string>();
  const rules = moves.map((move) => {
    const { layer, motion, speed } = move;
    const name = `oak-back-${layer}-${motion}`;
    const frames = names.has(name) ? '' : `@keyframes ${name}{${FRAMES[motion](layer)}}`;
    names.add(name);
    const pace = speed === 'normal' ? ':not([data-speed])' : `[data-speed="${speed}"]`;
    const period = totalMs === undefined ? periodOf(move) : fitPeriod(periodOf(move), totalMs);
    const curve = layer === 'pattern' && motion === 'drift' ? 'linear' : 'ease-in-out';
    return `${frames}.oak-page-back[data-back-${layer}="${motion}"]${pace} [data-layer="${layer}"]{animation:${name} ${ms(period)} ${curve} infinite}`;
  });
  return rules.join('') + STILL;
}

const SPEEDS: readonly ArrowSpeed[] = ['slow', 'normal', 'fast'];
const MOTIONS: readonly Moving[] = ['drift', 'pulse'];
/** Every rule that a background can need, for the canvas of an editor. */
export const liveBackCss = (): string => backMotionCss(LAYERS.flatMap((layer) => MOTIONS.flatMap((motion) => SPEEDS.map((speed) => ({ layer, motion, speed })))));
