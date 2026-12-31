import { elementsOf, groupOf, setAttribute, type MarkupElement } from '../motion/markup.js';
import type { BurstFigure } from '../model/four/limits.js';
import { esc } from '../render/pen.js';
import { center, type Point } from '../render/geometry.js';
import { easeAt } from './easing.js';
import type { Channel } from './keyframes.js';
import type { Sheet } from './sheet.js';
import type { SceneBurst } from './types.js';
import { hundredths } from '../round.js';

/* The sparks that a piece throws from its centre. Nothing here is by chance: the same scene throws the same ones. */

const COLORS = ['#ed5119', '#ff883d', '#ffc280', '#3e8a2c', '#0b4f59'] as const;
const FIGURES: Readonly<Record<BurstFigure, string>> = {
  drop: 'M-5 0C-4 -5 4 -5 6 0C4 5 -4 5 -5 0Z',
  circle: 'M-5 0A5 5 0 1 0 5 0A5 5 0 1 0 -5 0Z',
  square: 'M-5 -5H5V5H-5Z',
  star: 'M0 -6L1.8 -1.8L6 -1.8L2.6 0.8L3.8 5.2L0 2.6L-3.8 5.2L-2.6 0.8L-6 -1.8L-1.8 -1.8Z',
  heart: 'M0 5C-6 0 -5 -6 0 -2C5 -6 6 0 0 5Z',
};
/** They leave when the piece has gone down to jump. */
const WAIT = 0.2;
const MOMENTS = 10;
const FALL = 26;
const FIRST_TURN = 0.2;

function sparkPoints({ box, sparks }: SceneBurst, i: number): { place: (t: number) => Point; spin: number } {
  const c = center(box);
  const angle = (i / sparks) * Math.PI * 2 + FIRST_TURN;
  const far = 46 + (i % 3) * 20;
  return {
    place: (t) => {
      const k = easeAt('out', t);
      return { x: c.x + Math.cos(angle) * (box.width / 2.4 + far * k), y: c.y + Math.sin(angle) * (box.height / 2.4 + far * k) + FALL * t * t };
    },
    spin: (i % 2 ? 1 : -1) * (180 + i * 14),
  };
}

function throwSpark(sheet: Sheet, burst: SceneBurst, i: number, roundMs: number): MarkupElement | undefined {
  const fill = burst.color ?? COLORS[i % COLORS.length] ?? COLORS[0];
  const [el] = elementsOf(`<path class="oak-spark" d="${FIGURES[burst.figure ?? 'drop']}" fill="${esc(fill)}"/>`);
  if (!el) return undefined;
  setAttribute(el, 'opacity', '0');
  const { place, spin } = sparkPoints(burst, i);
  const always = burst.always === true;
  const totalMs = always ? burst.overMs : roundMs;
  const fromMs = burst.startMs + burst.overMs * WAIT;
  const lastMs = burst.overMs * (1 - WAIT);
  const channel = (value: (t: number) => string): Channel => ({ totalMs, points: Array.from({ length: MOMENTS + 1 }, (_, k) => ({ atMs: Math.min(totalMs, fromMs + (lastMs * k) / MOMENTS), value: value(k / MOMENTS), ease: 'linear' as const })) });
  const seen = channel((t) => `opacity:${hundredths(Math.min(1, 3 - 3 * t))}`);
  const moves: Channel[] = [
    channel((t) => {
      const { x, y } = place(t);
      return `translate:${hundredths(x)}px ${hundredths(y)}px`;
    }),
    channel((t) => `rotate:${hundredths(spin * easeAt('out', t))}deg`),
    channel((t) => `scale:${hundredths(1.5 - t)}`),
    { ...seen, points: [{ atMs: 0, value: 'opacity:0' }, ...seen.points.map((point, k) => (k === 0 ? { ...point, ease: 'jump' as const } : point))] },
  ];
  sheet.rules.add(el, moves, always);
  return el;
}

/** They go over everything. */
export function addSparks(sheet: Sheet, drawing: MarkupElement, bursts: readonly SceneBurst[], roundMs: number): void {
  const sparks = bursts.filter(({ sparks }) => sparks > 0);
  if (sparks.length === 0) return;
  drawing.children.push(groupOf('oak-sparks', sparks.flatMap((burst) => Array.from({ length: burst.sparks }, (_, i) => throwSpark(sheet, burst, i, roundMs) ?? []).flat())));
}
