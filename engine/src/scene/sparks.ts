import { groupOf, isElement, readMarkup, setAttribute, type MarkupElement } from '../motion/markup.js';
import { center, type Point } from '../render/geometry.js';
import { easeAt } from './easing.js';
import type { Channel } from './keyframes.js';
import type { Sheet } from './sheet.js';
import type { SceneBurst } from './types.js';

/* The sparks that a piece throws from its centre. Nothing here is by chance: the same scene throws the same ones. */

const COLORS = ['#ed5119', '#ff883d', '#ffc280', '#3e8a2c', '#0b4f59'] as const;
const FIGURE = 'M-5 0C-4 -5 4 -5 6 0C4 5 -4 5 -5 0Z';
/** They leave when the piece has gone down to jump. */
const WAIT = 0.2;
const MOMENTS = 10;
const FALL = 26;
const FIRST_TURN = 0.2;

const hundredths = (v: number): number => Math.round(v * 100) / 100 || 0;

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
  const [el] = readMarkup(`<path class="oak-spark" d="${FIGURE}" fill="${COLORS[i % COLORS.length] ?? COLORS[0]}"/>`).children.filter(isElement);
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
  if (bursts.length === 0) return;
  drawing.children.push(groupOf('oak-sparks', bursts.flatMap((burst) => Array.from({ length: burst.sparks }, (_, i) => throwSpark(sheet, burst, i, roundMs) ?? []).flat())));
}
