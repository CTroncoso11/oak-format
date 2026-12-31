import { MOTION } from '../motion-encode/loop.js';
import type { ArrowMotion, ArrowSpeed, Travel } from '../model/kinds.js';

/* How long the movement of a line takes. Without what draws it, so a check of a file can count with it. */

export type Moving = Exclude<ArrowMotion, 'none'>;
export interface OwnMotion {
  motion: Moving;
  speed: ArrowSpeed;
  /** Only when it does not simply go to the target. */
  travel?: Exclude<Travel, 'forward'>;
}

/** One `oak-march` period in theme.css. */
export const MARCH_MS = 450;
/** One `oak-flow` period in theme.css: the dashes of the connections when no preset plays. */
export const FLOW_MS = 1000;

export const PACE: Record<ArrowSpeed, number> = { slow: 2, normal: 1, fast: 0.5 };
export const BASE_MS: Record<Moving, number> = { dashes: MARCH_MS, dot: 1800, glow: 1800 };
/** One way of a movement that comes back; for the dashes, one `oak-march-both` period in theme.css. */
const ONE_WAY_MS: Record<Moving, number> = { ...BASE_MS, dashes: 1200 };

/** What it takes to be where it started: there and back when it travels both ways. */
export const periodMs = (own: OwnMotion): number => (own.travel === 'both' ? 2 * ONE_WAY_MS[own.motion] : BASE_MS[own.motion]) * PACE[own.speed];

/** The period nearest to `period` that fits a whole number of times in the loop, so its last frame meets the first. */
export const fitPeriod = (period: number, totalMs: number): number => totalMs / Math.max(1, Math.round(totalMs / period));

/** Slowest dashes a preset plays on the connections that only choose a speed. */
export const slowestPaceMs = (paces: readonly ArrowSpeed[]): number => Math.max(0, ...paces.map((speed) => MARCH_MS * PACE[speed]));

export const isSpeed = (v: string | null | undefined): v is ArrowSpeed => typeof v === 'string' && Object.hasOwn(PACE, v);
export const ms = (value: number): string => `${Number(value.toFixed(4))}ms`;

const FREE_LOOP_MS = MOTION.seconds * 1000;
/** Length of the loop when no preset plays: whole turns of the dash loop, long enough for the slowest of these periods. */
export const freeLoopOf = (periods: readonly number[]): number => FREE_LOOP_MS * Math.max(1, ...periods.map((period) => Math.ceil(period / FREE_LOOP_MS)));
