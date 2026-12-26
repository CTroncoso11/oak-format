import type { ArrowSpeed } from '../model/kinds.js';
import { MOTION } from '../motion-encode/loop.js';
import { r } from '../render/geometry.js';
import { esc } from '../render/pen.js';
import { attrsOf } from './markup.js';
import { BASE_MS, FLOW_MS, MARCH_MS, PACE, fitPeriod, periodMs, type Moving, type OwnMotion } from './pace.js';

export { MARCH_MS, fitPeriod, periodMs, type Moving, type OwnMotion };

/* The movement a connection or a free arrow asks for itself (`motion`, `speed`, `travel`), whatever the preset plays. */

const FREE_LOOP_MS = MOTION.seconds * 1000;

const DOT_SPAN = 100;
/** The dash pattern of the dot is longer than the line, so it is away for a moment between two trips. */
const DOT_GAP = DOT_SPAN * 1.08;

const LAYER_PX = 8;
/** How much wider than a line with a width by number its dot and its glow are. */
const LAYER_OVER = 6;

type Attribute = string | null | undefined;
const isMoving = (v: Attribute): v is Moving => typeof v === 'string' && Object.hasOwn(BASE_MS, v);
const isTurned = (v: Attribute): v is NonNullable<OwnMotion['travel']> => v === 'back' || v === 'both';
export const isSpeed = (v: Attribute): v is ArrowSpeed => typeof v === 'string' && Object.hasOwn(PACE, v);

/** Length of the loop when no preset plays: whole turns of the dash loop, long enough for the slowest movement. */
export const freeLoopMs = (moving: readonly OwnMotion[]): number => FREE_LOOP_MS * Math.max(1, ...moving.map((own) => Math.ceil(periodMs(own) / FREE_LOOP_MS)));

/** The movement written on a group (`data-motion`, `data-speed`, `data-travel`), read from its markup or its DOM element; none for `none` and for a group that follows the preset. */
export function ownMotionOf(attribute: (name: string) => Attribute): OwnMotion | undefined {
  const motion = attribute('data-motion');
  const speed = attribute('data-speed');
  const travel = attribute('data-travel');
  return isMoving(motion) ? { motion, speed: isSpeed(speed) ? speed : 'normal', ...(motion !== 'glow' && isTurned(travel) ? { travel } : {}) } : undefined;
}

const OWN_WIDTH = /stroke-width:([\d.]+)/;
/** The style of a line in its layer; a dot and a glow stand out from a width by number, which is always in the style. */
const layerStyle = (style: string, motion: Moving): string =>
  motion === 'dashes' ? style : style.replace(OWN_WIDTH, (_, width: string) => `stroke-width:${r(Math.max(LAYER_PX, Number(width) + LAYER_OVER))}px!important`);

/** The layer that moves over a drawn line, given the markup of its `<path>`: it takes the exact line, its colour and its opacity, the last one apart from the `opacity` that the presets animate. Goes inside the group with `data-motion`, after the line. */
export function movingLayer(path: string, motion: Moving): string {
  const attrs = attrsOf(path);
  const look = ['class', 'style', 'd'].flatMap((name) => {
    const value = attrs.get(name);
    return value === undefined ? [] : [` ${name}="${esc(name === 'style' ? layerStyle(value, motion) : value)}"`];
  });
  const opacity = attrs.get('opacity');
  if (opacity !== undefined) look.push(` stroke-opacity="${esc(opacity)}"`);
  return `<g class="oak-mv"><path${motion === 'dot' ? ` pathLength="${DOT_SPAN}"` : ''}${look.join('')}/></g>`;
}

const LOOK: Record<Moving, string> = {
  dashes: '{stroke:var(--march,var(--ink))!important;stroke-width:2.4px!important;stroke-dasharray:8 10!important;animation:oak-march linear infinite}',
  dot: `{stroke-width:${LAYER_PX}px!important;stroke-dasharray:0 ${DOT_GAP}!important;animation:oak-mv-dot linear infinite}`,
  glow: `{stroke-width:${LAYER_PX}px!important;stroke-dasharray:none!important;animation:oak-mv-glow ease-in-out infinite}`,
};
const KEYFRAMES: Partial<Record<Moving, string>> = {
  dot: `@keyframes oak-mv-dot{to{stroke-dashoffset:-${DOT_GAP}}}`,
  glow: '@keyframes oak-mv-glow{0%,100%{opacity:0}50%{opacity:.5}}',
};
const SHARED = '.oak-mv{pointer-events:none}.oak-mv>path{fill:none!important;marker:none!important;stroke-linecap:round!important}';
/** A line drawn from its target to its origin, as an inheritance: the movement still goes to the target. */
const BACK = '[data-motion-way="back"]>.oak-mv>path{animation-direction:reverse}';
const TRAVELS_BACK = '[data-travel="back"]:not([data-motion="glow"])>.oak-mv>path{animation-direction:reverse}[data-motion-way="back"][data-travel="back"]:not([data-motion="glow"])>.oak-mv>path{animation-direction:normal}';
/** The dot turns before it leaves the line, and the dashes go far enough to see which way. */
const TURNS: Partial<Record<Moving, string>> = {
  dashes: '[data-motion="dashes"][data-travel="both"]>.oak-mv>path{animation-name:oak-march-both;animation-direction:alternate}',
  dot: `@keyframes oak-mv-dot-both{to{stroke-dashoffset:-${DOT_SPAN}}}[data-motion="dot"][data-travel="both"]>.oak-mv>path{animation-name:oak-mv-dot-both;animation-direction:alternate}`,
};
const TURNS_BACKWARDS = '[data-motion-way="back"][data-travel="both"]:not([data-motion="glow"])>.oak-mv>path{animation-direction:alternate-reverse}';
/** `motion-full` and `motion-reduced` are the panel's choice on the root; it wins over the system's. */
const STILL = '@media (prefers-reduced-motion: reduce){:root:not(.motion-full) .oak-mv{display:none}}:root.motion-reduced .oak-mv{display:none}@media print{.oak-mv{display:none}}';

export const ms = (value: number): string => `${Number(value.toFixed(4))}ms`;

function travelCss(moving: readonly OwnMotion[]): string {
  const turning = [...new Set(moving.flatMap((own) => (own.travel === 'both' ? [own.motion] : [])))];
  return (
    (moving.some((own) => own.travel === 'back') ? TRAVELS_BACK : '') +
    (turning.length > 0 ? turning.map((motion) => TURNS[motion] ?? '').join('') + TURNS_BACKWARDS : '')
  );
}

/** Rules of the layers `moving` needs, each period fitted to a loop of `totalMs`. */
export function ownMotionCss(moving: readonly OwnMotion[], totalMs: number = freeLoopMs(moving)): string {
  if (moving.length === 0) return '';
  const used = [...new Set(moving.map((own) => own.motion))];
  const looks = used.map((motion) => `${KEYFRAMES[motion] ?? ''}[data-motion="${motion}"]>.oak-mv>path${LOOK[motion]}`);
  const paces = moving.map((own) => {
    const speed = own.speed === 'normal' ? ':not([data-speed="slow"],[data-speed="fast"])' : `[data-speed="${own.speed}"]`;
    const period = fitPeriod(periodMs(own), totalMs);
    const [travel, oneWay] = own.travel === 'both' ? ['[data-travel="both"]', period / 2] : ['', period];
    return `[data-motion="${own.motion}"]${travel}${speed}>.oak-mv>path{animation-duration:${ms(oneWay)}}`;
  });
  return SHARED + looks.join('') + BACK + travelCss(moving) + [...new Set(paces)].join('') + STILL;
}

const pacedEdge = (speed: ArrowSpeed): string => `.oak-edge[data-speed="${speed}"]:not([data-motion])`;

/** Connections with `speed` and no `motion` keep the dashes of the pulse at that speed. */
export const pulsePaceCss = (paces: readonly ArrowSpeed[], totalMs: number): string =>
  paces.map((speed) => `.oak-pulse ${pacedEdge(speed)}>.oak-march{animation-duration:${ms(fitPeriod(MARCH_MS * PACE[speed], totalMs))}}`).join('');

/**
 * The same for the dashes of the loop without a preset. In a round with a length by number (`writtenMs`) all of them fit in it.
 * Those under the pointer have a pace of their own; a file without `format` keeps the rule that it had.
 */
export function flowPaceCss(paces: readonly ArrowSpeed[], hasFormat: boolean, writtenMs?: number): string {
  const line = hasFormat ? 'path:not(.oak-march)' : 'path';
  const rule = (lines: string, periodMs: number): string => `.oak-animated ${lines}{animation-duration:${ms(writtenMs === undefined ? periodMs : fitPeriod(periodMs, writtenMs))}!important}`;
  const usual = writtenMs === undefined ? '' : rule(`:is(.oak-edge:not([data-motion])>${line},.sq-line,.g-dep)`, FLOW_MS);
  return usual + paces.map((speed) => rule(`${pacedEdge(speed)}>${line}`, FLOW_MS * PACE[speed])).join('');
}

const MOVING_KINDS: readonly Moving[] = ['dashes', 'dot', 'glow'];
const SPEEDS: readonly ArrowSpeed[] = ['slow', 'normal', 'fast'];

/** Every rule the moving layers can need, for a drawing whose arrows change while it is shown (the editor canvas). */
export const liveMotionCss = (): string =>
  ownMotionCss(
    MOVING_KINDS.flatMap((motion) => SPEEDS.flatMap((speed): OwnMotion[] => [{ motion, speed }, ...(motion === 'glow' ? [] : ([{ motion, speed, travel: 'back' }, { motion, speed, travel: 'both' }] satisfies OwnMotion[]))])),
  );
