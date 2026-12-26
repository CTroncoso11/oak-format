import { ACTIONS_MAX, FRAMES_MAX, MOTION_MIN_MS, PACKETS_ON_SCREEN_MAX, REPEAT_MAX, SCENE_MAX_MS } from '../model/limits.js';
import type { JsonObject } from '../model/model.js';

const PIECES = 100;
const ids = Array.from({ length: PIECES }, (_, i) => `n${i}`);
const heavy = (steps: JsonObject[], more: JsonObject = {}, edge: JsonObject = {}): JsonObject => ({
  type: 'flow',
  format: 2,
  motions: {
    todo: {
      durationMs: MOTION_MIN_MS,
      frames: Array.from({ length: FRAMES_MAX }, (_, i) => ({ at: i * 5, scale: 1 + (i % 3) / 10, rotate: i, x: i, y: -i, opacity: 1 - i / 40, fill: i % 2 ? '#112233' : '#ffeedd', stroke: '#c33c00', shadowBlur: i, shadowX: i, radius: i, weight: 1 + (i % 4) })),
    },
  },
  packets: { p: { label: 'Pedido', trail: true, size: 20 } },
  nodes: ids.map((id) => ({ id })),
  edges: ids.slice(1).map((id, i) => ({ from: ids[i] ?? '', to: id, ...edge })),
  animate: { preset: 'scene', steps },
  ...more,
});
const actions = (make: (i: number) => JsonObject, many = ACTIONS_MAX): JsonObject[] => Array.from({ length: many }, (_, i) => make(i));

/** Pieces that swing the whole round while an action changes something that is drawn together with it. */
const swinging = (motion: JsonObject, look: (i: number) => JsonObject, on: (i: number) => JsonObject | string, more: JsonObject = {}, edge: JsonObject = {}): JsonObject =>
  heavy([{ holdMs: SCENE_MAX_MS, actions: actions((i) => ({ do: 'set', on: on(i), look: look(i), delayMs: 59_000 }), PIECES - 1) }], { motions: { swing: { durationMs: MOTION_MIN_MS, frames: Array.from({ length: FRAMES_MAX }, (_, i) => ({ at: i * 5, ...Object.fromEntries(Object.entries(motion).map(([key, values]) => [key, Array.isArray(values) ? (values[i % values.length] ?? null) : values])) })) } }, ...more }, edge);
const line = (i: number): JsonObject => ({ from: ids[i] ?? '', to: ids[i + 1] ?? '' });
const repeated = (frames: JsonObject[], on: (i: number) => JsonObject | string, more: JsonObject = {}, edge: JsonObject = {}): JsonObject =>
  heavy([{ actions: actions((i) => ({ do: 'play', motion: 'swing', on: on(i), times: REPEAT_MAX }), 90) }], { motions: { swing: { durationMs: MOTION_MIN_MS, frames } }, ...more }, edge);

/** Files that keep every limit and ask for the most: what they cost is what the limits promise. */
export const HEAVIEST: readonly [string, JsonObject][] = [
  ['every action repeats the busiest animation the whole round', heavy([{ actions: actions((i) => ({ do: 'play', motion: 'todo', on: ids[i % PIECES] ?? '', times: REPEAT_MAX })) }])],
  ['one packet every 100 ms from 60 places', heavy([{ actions: actions((i) => ({ do: 'send', packet: 'p', path: [ids[i] ?? '', ids[i + 1] ?? ''], count: REPEAT_MAX, everyMs: 100, overMs: 50 }), PACKETS_ON_SCREEN_MAX) }])],
  ['200 changes of everything, one after the other', heavy([{ actions: actions((i) => ({ do: 'set', on: ids[i % PIECES] ?? '', delayMs: i * 200, look: { fill: '#112233', x: i, y: i, scale: 2, rotate: i, opacity: 0.5, shadowBlur: 9, radius: 9 } })) }])],
  ['all the pieces come and go 200 times', heavy([{ actions: actions((i) => ({ do: i % 2 ? 'show' : 'hide', on: [...ids], with: 'grow', delayMs: i * 250, overMs: 200 })) }])],
  ['the busiest animation, always, in every piece, with a long round', heavy([{ label: 'x', holdMs: SCENE_MAX_MS, actions: [{ do: 'set', on: 'n0', look: { x: 3 } }] }], { styles: { node: { order: 1, motion: 'todo' } } })],
  ['a packet always on each connection', heavy([{ holdMs: SCENE_MAX_MS, label: 'x', actions: [{ do: 'set', on: 'n0', look: { x: 3 } }] }], {}, { carry: 'p', every: 200, speed: 'slow' })],
  ['dashed lines whose width swings', repeated([{ at: 0, weight: 1 }, { at: 50, weight: 4 }], line, {}, { line: 'dashed' })],
  ['gradients whose first colour swings', repeated([{ at: 0, fill: '#112233' }, { at: 50, fill: '#ffeedd' }], (i) => ids[i] ?? '', { styles: { node: { order: 1, fill: '#112233', fillTo: '#ffffff' } } })],
  ['shadows whose blur swings', repeated([{ at: 0, shadowBlur: 0 }, { at: 50, shadowBlur: 64 }], (i) => ids[i] ?? '')],
  ['a colour always, under a second colour that an action sets', swinging({ fill: ['#112233', '#ffeedd'] }, (i) => ({ fillTo: `#${String(100_000 + i)}` }), (i) => ids[i] ?? '', { styles: { node: { order: 1, motion: 'swing' } } })],
  ['a width always, under dashes that an action sets', swinging({ weight: [1, 4] }, (i) => ({ dash: [4 + i / 10, 2] }), line, { styles: { edge: { order: 1, motion: 'swing' } } })],
];
