import { describe, expect, it } from 'vitest';
import { ACTIONS_MAX, SCENE_MAX_MS } from '../model/limits.js';
import type { Action, MotionDefinition } from '../model/scene/data.js';
import type { AnimateSpec, AnimateStep } from '../motion/types.js';
import { expectBestTime } from '../test-utils/best-time.js';
import { compileScene } from './compile.js';
import { valueAt, type Curve } from './curve.js';
import { compileTap, stateOfRound } from './tap.js';
import type { Scene, SceneInput, ScenePiece, SceneProperty, SceneTrack, SceneValue } from './types.js';

type PieceSpec = Omit<Partial<ScenePiece>, 'rest'> & { rest?: ScenePiece['rest'] };

const BOX_REST = { scale: 1, rotate: 0, x: 0, y: 0, opacity: 1, fill: '#ffffff', fillTo: '', stroke: '#000000', textColor: 'var(--ink)', weight: 1.5, radius: 6, dash: [], line: 'solid', shadowColor: 'var(--cast)', shadowX: 0, shadowY: 2, shadowBlur: 6, shadowOpacity: 0 } as const;
const LINE_REST = { opacity: 1, color: '#0000ff', weight: 1.4, dash: [], line: 'solid' } as const;

const box = (id: string, x: number, { rest, ...more }: PieceSpec = {}): Omit<ScenePiece, 'index'> => ({ ref: { in: 'node', id }, role: 'node', look: {}, box: { x, y: 0, width: 100, height: 40 }, ...more, rest: { ...BOX_REST, ...rest } });
const edge = (index: number, from: string, to: string, x1: number, x2: number, { rest, ...more }: PieceSpec = {}): Omit<ScenePiece, 'index'> => ({
  ref: { in: 'edge', index },
  role: 'edge',
  from,
  to,
  look: {},
  box: { x: 0, y: 0, width: 0, height: 0 },
  line: [{ x: x1, y: 20 }, { x: x2, y: 20 }],
  path: ['edges', index],
  ...more,
  rest: { ...LINE_REST, ...rest },
});

const MOTIONS: Record<string, MotionDefinition> = {
  latido: { durationMs: 600, frames: [{ at: 0, scale: 1 }, { at: 50, scale: 1.1, ease: 'out' }, { at: 100, scale: 1 }] },
  salto: { durationMs: 400, frames: [{ at: 50, scale: 2, ease: 'linear' }] },
  brillo: { durationMs: 1000, frames: [{ at: 0, scale: 1, opacity: 1 }, { at: 50, scale: 3, opacity: 0.5, ease: 'linear' }, { at: 100, scale: 1, opacity: 1, ease: 'linear' }] },
};

const pieces = (...list: Omit<ScenePiece, 'index'>[]): ScenePiece[] => list.map((piece, index) => ({ ...piece, index }));
const TRIO = pieces(box('a', 0), box('b', 200), box('c', 400), edge(0, 'a', 'b', 100, 200), edge(1, 'b', 'c', 300, 400));

interface Extra extends Partial<Omit<SceneInput, 'animate'>> {
  animate?: Omit<AnimateSpec, 'steps'>;
}
function sceneOf(steps: AnimateStep[], { animate, ...more }: Extra = {}): Scene {
  return compileScene({ frame: { x: 0, y: 0, width: 500, height: 100 }, pieces: TRIO, definitions: { motions: MOTIONS, packets: { pedido: { label: 'Pedido' }, recibo: {} } }, preset: 'scene', ...more, animate: { ...animate, steps } });
}
const oneStep = (actions: Action[], more?: Extra): Scene => sceneOf([{ actions }], more);

const trackOf = ({ tracks }: Scene, piece: number, property: SceneProperty): SceneTrack | undefined => tracks.find((track) => track.piece === piece && track.property === property);
/** What the points of a track show at an instant, as the CSS plays them. */
function seenAt(scene: Scene, piece: number, property: SceneProperty, at: number): SceneValue | undefined {
  const points = trackOf(scene, piece, property)?.points;
  if (!points) return undefined;
  // A change in the last instant is what stays.
  if (at >= (points.at(-1)?.atMs ?? 0)) return points.at(-1)?.value;
  const curve: Curve = points.slice(1).flatMap(({ atMs, value, ease = 'smooth' }, i) => {
    const last = points[i];
    return last && atMs > last.atMs ? [{ from: last.atMs, to: atMs, start: last.value, ...(ease === 'jump' ? { end: last.value, ease: 'linear' as const } : { end: value, ease }) }] : [];
  });
  return valueAt(curve, at);
}
const times = (scene: Scene): [string, number, number][] => scene.steps.flatMap(({ actions }) => actions.map(({ path, startMs, endMs }): [string, number, number] => [path.join('.'), startMs, endMs]));

describe('the times of a scene', () => {
  /** Section 3 of the design. */
  const EXAMPLE: AnimateStep[] = [
    {
      label: 'Sale el pedido',
      actions: [
        {
          do: 'send',
          packet: 'pedido',
          path: ['a', 'b'],
          overMs: 1000,
          then: [
            { do: 'play', motion: 'latido', on: 'b' },
            { do: 'send', packet: 'pedido', path: ['b', 'c'], overMs: 800, then: [{ do: 'set', on: 'c', look: { fill: '#e3f4e1' }, overMs: 300 }] },
          ],
        },
      ],
    },
    { label: 'Vuelve el recibo', holdMs: 2000, actions: [{ do: 'send', packet: 'recibo', path: ['c', 'b', 'a'] }] },
  ];

  it('plays the example of the design with its exact times', () => {
    const scene = sceneOf(EXAMPLE);
    expect(scene.steps.map(({ startMs, holdMs, label }) => [startMs, holdMs, label])).toEqual([[0, 2100, 'Sale el pedido'], [2100, 2000, 'Vuelve el recibo']]);
    expect(scene.totalMs).toBe(4100);
    expect(times(scene)).toEqual([['0', 0, 1000], ['0.0', 1000, 1600], ['0.1', 1000, 1800], ['0.1.0', 1800, 2100], ['0', 2100, 3900]]);
    expect(scene.trips.map(({ startMs, durationMs, step }) => [startMs, durationMs, step])).toEqual([[0, 1000, 0], [1000, 800, 0], [2100, 1800, 1]]);
    expect(trackOf(scene, 1, 'scale')?.points).toEqual([
      { atMs: 0, value: 1 },
      { atMs: 1000, value: 1, ease: 'linear' },
      { atMs: 1300, value: 1.1, ease: 'out' },
      { atMs: 1600, value: 1, ease: 'smooth' },
      { atMs: 4100, value: 1, ease: 'linear' },
    ]);
    expect(trackOf(scene, 2, 'fill')?.points).toEqual([{ atMs: 0, value: '#ffffff' }, { atMs: 1800, value: '#ffffff', ease: 'linear' }, { atMs: 2100, value: '#e3f4e1', ease: 'smooth' }, { atMs: 4100, value: '#e3f4e1', ease: 'linear' }]);
    expect(scene.warnings).toEqual([]);
  });

  it('counts the delay once, every repetition, and waits for the last packet', () => {
    const scene = oneStep([
      { do: 'send', packet: 'pedido', path: ['a', 'b'], overMs: 500, delayMs: 100, count: 3, everyMs: 150, then: [{ do: 'play', motion: 'salto', on: 'b', times: 2, delayMs: 50, then: [{ do: 'set', on: 'b', look: { opacity: 0.5 } }] }] },
      { do: 'send', packet: 'pedido', path: ['a', 'b', 'c'] },
    ]);
    expect(times(scene)).toEqual([['0', 0, 900], ['0.0', 900, 1750], ['0.0.0', 1750, 2000], ['1', 0, 1800]]);
    expect(scene.trips.map(({ startMs, durationMs }) => [startMs, durationMs])).toEqual([[0, 1800], [100, 500], [250, 500], [400, 500]]);
    expect(trackOf(scene, 1, 'scale')?.points.map(({ atMs, value }) => [atMs, value])).toEqual([[0, 1], [950, 1], [1150, 2], [1350, 1], [1550, 2], [1750, 1], [2000, 1]]);
  });

  it('stretches everything the same with the whole duration, and keeps whole steps', () => {
    const scene = sceneOf([{ actions: [{ do: 'send', packet: 'pedido', path: ['a', 'b'], overMs: 1000, count: 2, everyMs: 200 }] }, { holdMs: 1800, label: 'x' }], { animate: { durationMs: 1500, loop: false } });
    expect(scene.steps.map(({ startMs, holdMs }) => [startMs, holdMs])).toEqual([[0, 600], [600, 900]]);
    expect(scene.trips.map(({ startMs, durationMs }) => [startMs, durationMs])).toEqual([[0, 500], [100, 500]]);
    expect([scene.totalMs, scene.loop]).toEqual([1500, false]);
    const odd = sceneOf([1, 2, 3].map(() => ({ holdMs: 1000, label: 'x' })), { animate: { durationMs: 1000 } });
    expect(odd.steps.map(({ startMs, holdMs }) => [startMs, holdMs])).toEqual([[0, 333], [333, 334], [667, 333]]);
  });

  it('uses the longest of the actions and the hold, and the usual length without actions', () => {
    const scene = sceneOf([{ holdMs: 100, actions: [{ do: 'set', on: 'a', look: { opacity: 0 } }] }, { holdMs: 700, actions: [{ do: 'set', on: 'a', look: { opacity: 1 } }] }, { ids: ['a'] }, { label: 'x' }]);
    expect(scene.steps.map(({ holdMs }) => holdMs)).toEqual([250, 700, 1700, 2600]);
  });

  it('gives the round the length of the slowest animation that never stops', () => {
    const slow = { lento: { durationMs: 5000, frames: [{ at: 50, scale: 2 }] } };
    const own = pieces(box('a', 0, { motion: 'lento' }), box('b', 200));
    const scene = sceneOf([{ holdMs: 1000, label: '1' }, { holdMs: 1000, actions: [{ do: 'set', on: 'b', look: { opacity: 0 } }] }], { pieces: own, definitions: { motions: slow } });
    expect(scene.steps.map(({ startMs, holdMs }) => [startMs, holdMs])).toEqual([[0, 1000], [1000, 4000]]);
    expect([scene.totalMs, scene.loops[0]?.periodMs]).toEqual([5000, 5000]);
  });
});

describe('the presets', () => {
  const steps: AnimateStep[] = [{ actions: [{ do: 'send', packet: 'pedido', path: ['a', 'b'] }] }, { actions: [{ do: 'send', packet: 'pedido', path: ['b', 'a'] }] }];

  it('build waits for what appears, and only then', () => {
    const scene = sceneOf(steps, { preset: 'build' });
    expect(scene.steps.map(({ startMs, holdMs, nodes, edges }) => [startMs, holdMs, nodes, edges])).toEqual([[0, 1380, ['a', 'b'], [0]], [1380, 900, ['b', 'a'], [0]], [2280, 1700, ['c'], [1]]]);
    expect(scene.trips.map(({ startMs }) => startMs)).toEqual([480, 1380]);
    expect(times(scene)).toEqual([['0', 480, 1380], ['0', 1380, 2280]]);
  });

  it('walkthrough goes to what the actions name', () => {
    const scene = sceneOf(steps, { preset: 'walkthrough' });
    expect(scene.steps.map(({ nodes, edges, holdMs }) => [nodes, edges, holdMs])).toEqual([[['a', 'b'], [0], 900], [['b', 'a'], [0], 900]]);
  });

  it('pulse does not run the actions, and what never stops goes on', () => {
    const own = pieces(box('a', 0, { motion: 'latido' }), box('b', 200), edge(0, 'a', 'b', 100, 200, { carry: 'recibo' }));
    const scene = sceneOf([{ actions: [{ do: 'show', on: ['b'] }] }], { preset: 'pulse', pieces: own });
    expect([scene.trips, scene.tracks, scene.steps.flatMap(({ actions }) => actions)]).toEqual([[], [], []]);
    expect([scene.totalMs, scene.loops.map(({ periodMs }) => periodMs), scene.cargo.map(({ everyMs }) => everyMs)]).toEqual([3600, [600], [1200]]);
  });

  it('without a preset only plays what never stops, each with its time', () => {
    const own = pieces(box('a', 0, { motion: 'latido' }), box('b', 200), edge(0, 'a', 'b', 100, 200, { carry: 'recibo', everyMs: 3000 }));
    const { preset: _preset, ...input } = { frame: { x: 0, y: 0, width: 500, height: 100 }, pieces: own, definitions: { motions: MOTIONS, packets: { recibo: {} } }, preset: 'scene' as const, animate: { steps: [{ actions: [{ do: 'show' as const, on: ['b'] }] }] } };
    const scene = compileScene(input);
    expect([scene.steps, scene.tracks, scene.totalMs]).toEqual([[], [], 3000]);
    expect(scene.loops[0]).toMatchObject({ motion: 'latido', pieces: [0], periodMs: 600, inTracks: [] });
    expect(scene.cargo[0]).toMatchObject({ piece: 2, travelMs: 1800, everyMs: 3000, travel: 'forward' });
  });
});

describe('several things that change the same', () => {
  it('shows the look, then what set leaves, until the round ends', () => {
    const scene = sceneOf([{ actions: [{ do: 'set', on: 'a', look: { scale: 2 }, delayMs: 100, overMs: 100, ease: 'linear' }] }, { holdMs: 300, label: 'x' }]);
    expect([0, 100, 150, 200, 500].map((at) => seenAt(scene, 0, 'scale', at))).toEqual([1, 1, 1.5, 2, 2]);
  });

  it('shows a play over a set only while it lasts, and comes back to what is under it', () => {
    const scene = oneStep([
      { do: 'play', motion: 'salto', on: 'a', delayMs: 100 },
      { do: 'set', on: 'a', look: { scale: 3 }, overMs: 1000, ease: 'linear' },
    ]);
    expect(trackOf(scene, 0, 'scale')?.points).toEqual([
      { atMs: 0, value: 1 },
      { atMs: 100, value: 1.2, ease: 'linear' },
      { atMs: 300, value: 2, ease: 'linear' },
      { atMs: 500, value: 2, ease: 'linear' },
      { atMs: 1000, value: 3, ease: 'linear' },
    ]);
  });

  it('starts a set from what is seen, also in the middle of a play', () => {
    const scene = oneStep([
      { do: 'play', motion: 'salto', on: 'a', overMs: 400 },
      { do: 'set', on: 'a', look: { scale: 5 }, delayMs: 200, overMs: 800, ease: 'linear' },
    ]);
    // Seen 2 at 200; under the play it goes from 2 to 5, so at 400 it is at 2.75.
    expect(seenAt(scene, 0, 'scale', 200)).toBe(2);
    expect(seenAt(scene, 0, 'scale', 400)).toBeCloseTo(2.75, 4);
    expect(seenAt(scene, 0, 'scale', 600)).toBeCloseTo(3.5, 4);
    expect(trackOf(scene, 0, 'scale')?.points.some(({ ease }) => ease === 'jump')).toBe(false);
  });

  it('gives the later set the property, from what the first one had reached', () => {
    const scene = oneStep([
      { do: 'set', on: 'a', look: { scale: 3 }, overMs: 1000, ease: 'linear' },
      { do: 'set', on: 'a', look: { scale: 0 }, delayMs: 500, overMs: 200, ease: 'linear' },
    ]);
    expect(trackOf(scene, 0, 'scale')?.points).toEqual([{ atMs: 0, value: 1 }, { atMs: 500, value: 2, ease: 'linear' }, { atMs: 700, value: 0, ease: 'linear' }, { atMs: 1000, value: 0, ease: 'linear' }]);
  });

  it('of two that start together, the one written later wins', () => {
    const set = (scale: number): Action => ({ do: 'set', on: 'a', look: { scale }, overMs: 100 });
    expect(seenAt(oneStep([set(2), set(3)]), 0, 'scale', 100)).toBe(3);
    expect(seenAt(oneStep([set(3), set(2)]), 0, 'scale', 100)).toBe(2);
    const both = oneStep([{ do: 'play', motion: 'salto', on: 'a', overMs: 1000 }, { do: 'play', motion: 'brillo', on: 'a', overMs: 400 }]);
    expect(seenAt(both, 0, 'scale', 200)).toBe(3);
    expect(seenAt(both, 0, 'scale', 500)).toBe(2);
  });

  it('keeps an animation that never stops out of the tracks, except what an action touches in that piece', () => {
    const own = pieces(box('a', 0, { motion: 'brillo' }), box('b', 200, { motion: 'brillo' }), box('c', 400));
    const scene = oneStep([{ do: 'play', motion: 'salto', on: 'a', delayMs: 1000 }, { do: 'set', on: 'b', look: { stroke: '#ff0000' }, overMs: 2000 }], { pieces: own });
    expect(scene.totalMs).toBe(2000);
    expect(scene.tracks.map(({ piece, property }) => [piece, property])).toEqual([[0, 'scale'], [1, 'stroke']]);
    expect(scene.loops).toEqual([
      { motion: 'brillo', periodMs: 1000, inTracks: ['scale'], pieces: [0], frames: [{ at: 0, opacity: 1 }, { at: 50, opacity: 0.5, ease: 'linear' }, { at: 100, opacity: 1, ease: 'linear' }] },
      { motion: 'brillo', periodMs: 1000, inTracks: [], pieces: [1], frames: MOTIONS.brillo?.frames },
    ]);
    // Its own animation, the play over it for 400 ms, and its own animation again where it would be.
    expect([250, 500, 999, 1200, 1400, 1500, 1750].map((at) => seenAt(scene, 0, 'scale', at))).toEqual([2, 3, 1.004, 2, 2.6, 3, 2]);
  });

  it('a set stops the animation that never stops, and starts from it', () => {
    const own = pieces(box('a', 0, { motion: 'brillo' }));
    const scene = oneStep([{ do: 'set', on: 'a', look: { scale: 0 }, delayMs: 250, overMs: 100, ease: 'linear' }], { pieces: own });
    expect([125, 250, 300, 350, 750, 1000].map((at) => seenAt(scene, 0, 'scale', at))).toEqual([1.5, 2, 1, 0, 0, 0]);
  });

  it('a set that starts between two turns starts from the first point of the next one', () => {
    const jump = { sube: { durationMs: 500, frames: [{ at: 0, scale: 3 }, { at: 100, scale: 4, ease: 'linear' as const }] } };
    const scene = oneStep([{ do: 'set', on: 'a', look: { scale: 1 }, delayMs: 500, overMs: 500, ease: 'linear' }], { pieces: pieces(box('a', 0, { motion: 'sube' })), definitions: { motions: jump } });
    expect([0, 250, 500, 750, 1000].map((at) => seenAt(scene, 0, 'scale', at))).toEqual([3, 3.5, 3, 2, 1]);
  });

  it('all four at the same time', () => {
    const own = pieces(box('a', 0, { motion: 'brillo' }));
    const scene = oneStep([
      { do: 'set', on: 'a', look: { scale: 0.5 }, delayMs: 500, overMs: 0 },
      { do: 'play', motion: 'salto', on: 'a', delayMs: 700, overMs: 200 },
    ], { pieces: own });
    expect([250, 499.999, 500, 700, 800, 900, 1000].map((at) => seenAt(scene, 0, 'scale', at))).toEqual([2, 3, 0.5, 0.5, 2, 0.5, 0.5]);
  });

  it('keeps what a piece does not take out of it', () => {
    const scene = oneStep([{ do: 'play', motion: 'brillo', on: { from: 'a', to: 'b' } }, { do: 'set', on: { from: 'a', to: 'b' }, look: { color: '#ff0000', weight: 'thick', fill: '#00ff00' } }]);
    expect(scene.tracks.map(({ piece, property }) => [piece, property]).sort()).toEqual([[3, 'color'], [3, 'opacity'], [3, 'weight']]);
    expect(seenAt(scene, 3, 'weight', 1000)).toBe(2.4);
    expect(scene.warnings.map(({ path }) => path)).toEqual([['animate', 'steps', 0, 'actions', 1, 'look', 'fill']]);
  });

  it('says nothing about a property that never changes', () => {
    expect(oneStep([{ do: 'set', on: 'a', look: { scale: 1, opacity: 0.5 } }]).tracks.map(({ property }) => property)).toEqual(['opacity']);
  });
});

describe('looks that need more than one value', () => {
  it('changes a shadow by name at once, and its details little by little', () => {
    const scene = oneStep([{ do: 'set', on: 'a', look: { shadow: 'hard', shadowBlur: 10 }, delayMs: 100, overMs: 100, ease: 'linear' }]);
    expect([99, 100].map((at) => ['shadowX', 'shadowY', 'shadowOpacity', 'shadowColor'].map((key) => seenAt(scene, 0, key as SceneProperty, at)))).toEqual([[0, 2, 0, 'var(--cast)'], [5, 5, 0.85, 'var(--cast-hard)']]);
    expect([100, 150, 200].map((at) => seenAt(scene, 0, 'shadowBlur', at))).toEqual([6, 8, 10]);
  });

  it('brings the soft shadow with a detail of one, unless the box says that it has none', () => {
    const set: Action[] = [{ do: 'set', on: 'a', look: { shadowY: 20 }, overMs: 100 }];
    expect(seenAt(oneStep(set), 0, 'shadowOpacity', 100)).toBe(0.22);
    expect(trackOf(oneStep(set, { pieces: pieces(box('a', 0, { look: { shadow: 'none' } })) }), 0, 'shadowOpacity')).toBeUndefined();
  });

  it('a new kind of line replaces an own pattern of dashes', () => {
    const dashed = pieces(box('a', 0, { look: { dash: [4, 2] }, rest: { dash: [4, 2] } }));
    const scene = oneStep([{ do: 'set', on: 'a', look: { line: 'dotted' }, delayMs: 50 }], { pieces: dashed });
    expect([49, 50].map((at) => [seenAt(scene, 0, 'line', at), seenAt(scene, 0, 'dash', at)])).toEqual([['solid', [4, 2]], ['dotted', []]]);
  });
});

describe('show and hide', () => {
  const show = (more: Partial<Action> = {}): Action => ({ do: 'show', on: ['a'], delayMs: 100, overMs: 100, ease: 'linear', ...more }) as Action;
  const seen = (scene: Scene, property: SceneProperty, at: readonly number[], piece = 0) => at.map((ms) => seenAt(scene, piece, property, ms));

  it('starts hidden what the first action shows', () => {
    const scene = oneStep([show(), { do: 'set', on: 'b', look: { scale: 2 } }, { do: 'show', on: ['b'], delayMs: 100 }]);
    expect(seen(scene, 'opacity', [0, 100, 150, 200, 250])).toEqual([0, 0, 0.5, 1, 1]);
    expect(trackOf(scene, 1, 'opacity')).toBeUndefined();
  });

  it('a send does not count as an action of the box', () => {
    const scene = oneStep([{ do: 'send', packet: 'pedido', path: ['a', 'b'], then: [{ do: 'show', on: ['b'] }] }]);
    expect(seenAt(scene, 1, 'opacity', 500)).toBe(0);
    expect(seenAt(scene, 1, 'opacity', 1300)).toBe(1);
  });

  it('shows with the opacity that it had, and hides from there', () => {
    const half = pieces(box('a', 0, { rest: { opacity: 0.6 } }));
    const scene = sceneOf([{ actions: [show({ delayMs: 0 })] }, { actions: [{ do: 'hide', on: ['a'], overMs: 100, ease: 'linear' }] }, { actions: [show({ delayMs: 0 })] }], { pieces: half });
    expect(seen(scene, 'opacity', [0, 50, 100, 150, 200, 250, 300])).toEqual([0, 0.3, 0.6, 0.3, 0, 0.3, 0.6]);
  });

  it('grows from its centre, seen from the first moment, and shrinks before it goes', () => {
    const scene = sceneOf([{ actions: [show({ with: 'grow' })] }, { actions: [{ do: 'hide', on: ['a'], with: 'grow', overMs: 100, ease: 'linear' }] }]);
    expect(seen(scene, 'scale', [100, 150, 200, 250])).toEqual([0, 0.5, 1, 0.5]);
    expect(seen(scene, 'opacity', [99, 100, 250, 299, 300])).toEqual([0, 1, 1, 1, 0]);
  });

  it('what ends with the round stays as its actions leave it', () => {
    const hidden = oneStep([{ do: 'hide', on: ['a'], with: 'grow', overMs: 200 }]);
    expect(trackOf(hidden, 0, 'opacity')?.points).toEqual([{ atMs: 0, value: 1 }, { atMs: 200, value: 0, ease: 'jump' }]);
    const once = { uno: { durationMs: 200, frames: [{ at: 100, scale: 2, ease: 'linear' as const }] } };
    const played = oneStep([{ do: 'play', motion: 'uno', on: 'a' }], { definitions: { motions: once } });
    expect(trackOf(played, 0, 'scale')?.points).toEqual([{ atMs: 0, value: 1 }, { atMs: 200, value: 2, ease: 'linear' }, { atMs: 200, value: 1, ease: 'jump' }]);
  });

  it('slides 24 pixels towards the side of its name, with a fade', () => {
    const at = (kind: 'show' | 'hide', side: 'slide-left' | 'slide-right' | 'slide-up' | 'slide-down', property: 'x' | 'y') =>
      seen(oneStep([{ do: kind, on: ['a'], with: side, overMs: 100, ease: 'linear' }, { do: 'set', on: 'a', look: { x: 10 }, overMs: 0 }], { pieces: pieces(box('a', 0)) }), property, [0, 50]);
    expect(at('show', 'slide-left', 'x')).toEqual([34, 22]);
    expect(at('show', 'slide-right', 'x')).toEqual([-14, -2]);
    expect(at('show', 'slide-up', 'y')).toEqual([24, 12]);
    expect(at('show', 'slide-down', 'y')).toEqual([-24, -12]);
    expect(at('hide', 'slide-left', 'x')).toEqual([10, -2]);
    expect(at('hide', 'slide-down', 'y')).toEqual([0, 12]);
    expect(seen(oneStep([{ do: 'hide', on: ['a'], with: 'slide-left', overMs: 100, ease: 'linear' }]), 'opacity', [0, 50, 100])).toEqual([1, 0.5, 0]);
  });

  describe('a connection that no action names', () => {
    const [AB, BC] = [3, 4];
    const bring = (on: string, more: Partial<Action> = {}): Action => show({ on: [on], delayMs: 0, ...more } as Partial<Action>);
    const leave = (on: string): Action => ({ do: 'hide', on: [on], overMs: 100, ease: 'linear' });

    it('waits for its two boxes and is drawn with the last one', () => {
      const scene = sceneOf([{ actions: [bring('a')] }, { actions: [bring('b')] }, { actions: [bring('c')] }]);
      expect(seen(scene, 'opacity', [0, 99, 100, 300], AB)).toEqual([0, 0, 1, 1]);
      expect(seen(scene, 'drawn', [100, 150, 200], AB)).toEqual([0, 0.5, 1]);
      expect(seen(scene, 'opacity', [0, 199, 200], BC)).toEqual([0, 0, 1]);
      expect(seen(scene, 'drawn', [200, 250, 300], BC)).toEqual([0, 0.5, 1]);
    });

    it('goes out with the first box that leaves, and comes back with it', () => {
      const scene = sceneOf([{ actions: [leave('b')] }, { actions: [leave('a')] }, { actions: [bring('b')] }, { actions: [bring('a')] }]);
      expect(seen(scene, 'opacity', [0, 50, 100, 250, 299, 300], AB)).toEqual([1, 0.5, 0, 0, 0, 1]);
      expect(seen(scene, 'opacity', [0, 100, 199, 200], BC)).toEqual([1, 0, 0, 1]);
    });

    it('stays as it is when its boxes do, and when the diagram shows it or sets its opacity', () => {
      expect(trackOf(oneStep([bring('a')]), BC, 'opacity')).toBeUndefined();
      const named = sceneOf([{ actions: [show({ on: [{ from: 'a', to: 'b' }], delayMs: 0 } as Partial<Action>)] }, { actions: [bring('b')] }]);
      expect(seen(named, 'opacity', [0, 50, 100], AB)).toEqual([0, 0.5, 1]);
      const dim = oneStep([{ do: 'set', on: { from: 'a', to: 'b' }, look: { opacity: 0.4 }, overMs: 0 }, bring('b', { delayMs: 100 })]);
      expect(seen(dim, 'opacity', [50, 150, 200], AB)).toEqual([0.4, 0.4, 0.4]);
      const red = oneStep([{ do: 'set', on: { from: 'a', to: 'b' }, look: { color: '#ff0000' }, overMs: 0 }, bring('b', { delayMs: 100 })]);
      expect(seen(red, 'opacity', [0, 99, 100], AB)).toEqual([0, 0, 1]);
    });

    it('comes with the packet that goes to a box not seen yet, and stays', () => {
      const scene = oneStep([{ do: 'send', packet: 'pedido', path: ['a', 'b'], delayMs: 100, then: [{ do: 'show', on: ['b'] }] }]);
      expect(seen(scene, 'opacity', [0, 99, 100, 1000, 1400], AB)).toEqual([0, 0, 1, 1, 1]);
      expect(trackOf(scene, AB, 'drawn')?.points.at(-1)?.value).toBe(1);
      expect(seenAt(scene, AB, 'drawn', 500)).toBe(1);
    });

    it('waits for the box of the row where it ends', () => {
      const rows = pieces(box('a', 0), box('b', 200), box('b.list', 200, { path: ['nodes', 1, 'endpoints', 0] }), edge(0, 'a', 'b.list', 100, 200));
      expect(seen(oneStep([bring('b', { delayMs: 100 })], { pieces: rows }), 'opacity', [0, 99, 100], 3)).toEqual([0, 0, 1]);
    });

    it('comes back in a tap over a round that left its box hidden', () => {
      const input: SceneInput = { frame: { x: 0, y: 0, width: 500, height: 100 }, pieces: TRIO, definitions: {}, preset: 'scene', animate: { steps: [{ actions: [leave('b')] }] } };
      const start = stateOfRound(input, 100);
      const tap = compileTap({ on: 'a', actions: [bring('b')] }, { input, start });
      expect(seen(tap, 'opacity', [0, 100], 1)).toEqual([0, 1]);
      expect(seen(tap, 'drawn', [0, 50, 100], AB)).toEqual([0, 0.5, 1]);
    });
  });

  it('draws a line, and what is not a line fades', () => {
    const scene = oneStep([{ do: 'show', on: [{ from: 'a', to: 'b' }, 'a'], with: 'draw', overMs: 100, ease: 'linear' }]);
    expect(seen(scene, 'drawn', [0, 50, 100], 3)).toEqual([0, 0.5, 1]);
    expect(trackOf(scene, 3, 'opacity')).toBeUndefined();
    expect(trackOf(scene, 0, 'drawn')).toBeUndefined();
    expect(seen(scene, 'opacity', [0, 50, 100])).toEqual([0, 0.5, 1]);
    const back = oneStep([{ do: 'hide', on: [{ from: 'a', to: 'b' }], with: 'draw', overMs: 100, ease: 'linear', then: [{ do: 'set', on: 'a', look: { scale: 2 } }] }]);
    expect(seen(back, 'drawn', [0, 50], 3)).toEqual([1, 0.5]);
    expect(seen(back, 'opacity', [99, 100, 300], 3)).toEqual([1, 0, 0]);
  });
});

describe('the packets', () => {
  it('goes through several connections by length, straight through the box in the middle', () => {
    const { trips } = oneStep([{ do: 'send', packet: 'pedido', path: ['a', 'b', 'c'], ease: 'linear' }]);
    expect(trips).toHaveLength(1);
    expect(trips[0]).toMatchObject({ startMs: 0, durationMs: 1800, ease: 'linear', packet: { label: 'Pedido' }, step: 0, action: [0] });
    expect(trips[0]?.way).toEqual([{ x: 100, y: 20, at: 0 }, { x: 200, y: 20, at: 0.333333 }, { x: 300, y: 20, at: 0.666667 }, { x: 400, y: 20, at: 1 }]);
  });

  it('goes back by the same connections', () => {
    const { trips, warnings } = oneStep([{ do: 'send', packet: 'recibo', path: ['c', 'b', 'a'] }]);
    expect(trips[0]?.way.map(({ x }) => x)).toEqual([400, 300, 200, 100]);
    expect(warnings).toEqual([]);
  });

  it('divides and joins', () => {
    const fan = pieces(box('a', 0), box('b', 200), box('c', 400), box('d', 600), edge(0, 'a', 'b', 100, 200), edge(1, 'a', 'c', 100, 400), edge(2, 'b', 'd', 300, 600), edge(3, 'c', 'd', 500, 600));
    const send = (from: string, to: string, overMs: number, then?: Action[]): Action => ({ do: 'send', packet: 'pedido', path: [from, to], overMs, ...(then ? { then } : {}) });
    const scene = sceneOf([{ actions: [send('a', 'b', 300, [send('b', 'd', 200), send('b', 'a', 500)]), send('a', 'c', 400)] }, { actions: [send('c', 'd', 100)] }], { pieces: fan });
    expect(scene.trips.map(({ startMs, durationMs, step, action }) => [startMs, durationMs, step, action.join('.')])).toEqual([[0, 300, 0, '0'], [0, 400, 0, '1'], [300, 200, 0, '0.0'], [300, 500, 0, '0.1'], [800, 100, 1, '0']]);
  });

  it('does not draw more than sixty at the same time, and says it once', () => {
    const { trips, warnings } = oneStep([{ do: 'send', packet: 'recibo', path: ['a', 'b'], count: 100, everyMs: 1, overMs: 1000 }]);
    expect(trips).toHaveLength(60);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]?.path).toEqual(['animate', 'steps', 0, 'actions', 0]);
  });

  it('carries packets from the origin, as often as they say and in whole parts of the round', () => {
    const own = pieces(box('a', 0), box('b', 200), edge(0, 'a', 'b', 100, 200, { carry: 'recibo', everyMs: 700, speed: 'fast', travel: 'both' }));
    const scene = sceneOf([{ holdMs: 2000, label: 'x' }], { pieces: own });
    expect(scene.cargo).toEqual([{ piece: 2, packet: {}, travelMs: 900, everyMs: 2000 / 3, travel: 'both', way: [{ x: 100, y: 20, at: 0 }, { x: 200, y: 20, at: 1 }] }]);
  });
});

describe('what is not there', () => {
  it('leaves it out, says it, and keeps the times', () => {
    const scene = sceneOf(
      [
        { actions: [{ do: 'send', packet: 'pedidos', path: ['a', 'b'], overMs: 100, then: [{ do: 'play', motion: 'latidos', on: 'b', then: [{ do: 'play', motion: 'nada', on: 'b', overMs: 300, then: [{ do: 'set', on: 'z', look: { opacity: 0 }, overMs: 200 }] }] }] }] },
        { actions: [{ do: 'send', packet: 'pedido', path: ['a', 'c'], overMs: 100 }, { do: 'send', packet: 'pedido', path: ['a', 'q'], overMs: 100 }, { do: 'hide', on: ['a', { from: 'c', to: 'a' }], overMs: 100 }] },
      ],
      { pieces: TRIO.map((piece) => (piece.index === 0 ? { ...piece, motion: 'latidoo', path: ['nodes', 0] } : piece.index === 3 ? { ...piece, carry: 'x' } : piece)) },
    );
    expect(times(scene)).toEqual([['0', 0, 100], ['0.0', 100, 100], ['0.0.0', 100, 400], ['0.0.0.0', 400, 600], ['0', 600, 700], ['1', 600, 700], ['2', 600, 700]]);
    expect(scene.trips.map(({ packet, startMs }) => [packet, startMs])).toEqual([[{}, 0]]);
    expect(scene.cargo.map(({ packet }) => packet)).toEqual([{}]);
    expect(scene.warnings.map(({ path }) => path.join('.')).sort()).toEqual(
      ['nodes.0.motion', 'edges.0.carry', 'animate.steps.0.actions.0.packet', 'animate.steps.0.actions.0.then.0.motion', 'animate.steps.0.actions.0.then.0.then.0.motion', 'animate.steps.0.actions.0.then.0.then.0.then.0.on', 'animate.steps.1.actions.0.path.1', 'animate.steps.1.actions.1.path.1', 'animate.steps.1.actions.2.on.1'].sort(),
    );
    expect(scene.warnings.find(({ path }) => path.join('.') === 'nodes.0.motion')?.message).toContain('latido');
  });

  it('is not confused by the names that every object has', () => {
    const scene = oneStep([{ do: 'play', motion: 'constructor', on: 'a' }, { do: 'send', packet: 'toString', path: ['a', 'b'] }, { do: 'set', on: '__proto__', look: { opacity: 0 } }]);
    expect(scene.warnings).toHaveLength(3);
    expect(scene.tracks).toEqual([]);
  });

  it('does not draw more repetitions than a file can hold, says it once and keeps the times', () => {
    const busy = { mucho: { durationMs: 100, frames: Array.from({ length: 20 }, (_, i) => ({ at: i * 5, scale: 1 + i / 20, x: i, y: i, opacity: i / 20 })) } };
    const scene = oneStep([1, 2, 3, 4, 5, 6].map((): Action => ({ do: 'play', motion: 'mucho', on: 'a', times: 600 })), { definitions: { motions: busy } });
    expect(scene.totalMs).toBe(60_000);
    expect(scene.tracks.reduce((sum, { points }) => sum + points.length, 0)).toBeLessThan(100_000);
    expect(scene.warnings.map(({ path }) => path)).toEqual([['animate', 'steps', 0, 'actions', 4, 'times']]);
  });

  it('counts the packets in the same limit', () => {
    const fan: Action[] = Array.from({ length: 20 }, () => ({ do: 'send', packet: 'recibo', path: ['a', 'b'], count: 600, everyMs: 100, overMs: 50 }));
    const { trips, warnings } = oneStep(fan);
    expect(trips).toHaveLength(8000);
    expect(warnings.map(({ path }) => path)).toEqual([['animate', 'steps', 0, 'actions', 13, 'count']]);
  });

  it('says that a round is too long', () => {
    const scene = oneStep([{ do: 'set', on: 'a', look: { opacity: 0 }, delayMs: SCENE_MAX_MS }]);
    expect(scene.warnings.map(({ path }) => path)).toEqual([['animate']]);
  });
});

describe('the frame', () => {
  const FRAME = { x: 0, y: 0, width: 500, height: 100 };
  const alone = pieces(box('a', 200, { box: { x: 200, y: 30, width: 100, height: 40 } }));
  const boundsOf = (look: Record<string, number>, from = alone) => oneStep([{ do: 'set', on: 'a', look, ease: 'linear' }], { pieces: from, frame: FRAME }).bounds;

  it('is the same one while nothing goes out of it', () => {
    expect(boundsOf({ x: 50, scale: 1.2 })).toBe(FRAME);
  });

  it('holds what moves, grows and turns', () => {
    expect(boundsOf({ x: 400 })).toEqual({ x: 0, y: 0, width: 701, height: 100 });
    expect(boundsOf({ y: -100 })).toEqual({ x: 0, y: -71, width: 500, height: 171 });
    // 101.5 by 41.5 with its border, twice as big around its centre.
    expect(boundsOf({ scale: 3 })).toEqual({ x: 0, y: -13, width: 500, height: 126 });
    // The diagonal of the box, 107.7, is the most that it takes in a whole turn.
    expect(boundsOf({ rotate: 360 })).toEqual({ x: 0, y: -5, width: 500, height: 110 });
    expect(boundsOf({ rotate: 90 }).height).toBe(110);
  });

  it('holds the part of a curve that goes past its end, and a shadow', () => {
    const back = oneStep([{ do: 'set', on: 'a', look: { x: 199 }, ease: 'back' }], { pieces: alone, frame: FRAME }).bounds;
    expect(back.width).toBeGreaterThan(515);
    expect(boundsOf({ shadowY: 60, shadowBlur: 0 }).height).toBeGreaterThan(130);
  });

  it('holds the packets with their text', () => {
    const high = pieces(box('a', 0), box('b', 200), edge(0, 'a', 'b', 100, 200, { line: [{ x: 100, y: 2 }, { x: 200, y: 2 }] }));
    const { bounds } = oneStep([{ do: 'send', packet: 'pedido', path: ['a', 'b'] }], { pieces: high, frame: FRAME });
    expect(bounds.y).toBeLessThan(-10);
  });
});

describe('a big scene', () => {
  const COUNT = 200;
  const many = pieces(
    ...Array.from({ length: COUNT }, (_, i) => box(`n${i}`, i * 150, { motion: i % 2 === 0 ? 'brillo' : 'latido' })),
    ...Array.from({ length: COUNT - 1 }, (_, i) => edge(i, `n${i}`, `n${i + 1}`, i * 150 + 100, i * 150 + 150)),
  );
  const actionAt = (i: number): Action => {
    const [on, next] = [`n${i % COUNT}`, `n${(i % (COUNT - 1)) + 1}`];
    const list: Action[] = [
      { do: 'send', packet: 'pedido', path: [`n${i % (COUNT - 1)}`, next], count: 3 },
      { do: 'play', motion: 'latido', on, times: 5 },
      { do: 'set', on, look: { fill: '#102040', scale: 1.2, shadow: 'soft' }, delayMs: i },
      { do: 'show', on: [on], with: 'grow' },
    ];
    return list[i % list.length] ?? { do: 'hide', on: [on] };
  };
  const steps: AnimateStep[] = Array.from({ length: 20 }, (_, s) => ({ actions: Array.from({ length: ACTIONS_MAX / 20 }, (_a, i) => actionAt(s * 10 + i)) }));

  it('gives the same scene each time', () => {
    expect(JSON.stringify(sceneOf(steps, { pieces: many }))).toBe(JSON.stringify(sceneOf(steps, { pieces: many })));
  });

  it('compiles 200 pieces with 200 actions in less than 50 ms', () => {
    expectBestTime(50, () => {
      const before = performance.now();
      sceneOf(steps, { pieces: many });
      return performance.now() - before;
    });
  });

  it('and with all the actions in the same box', () => {
    const same: AnimateStep[] = steps.map(({ actions = [] }) => ({ actions: actions.map((action) => (action.do === 'play' || action.do === 'set' ? { ...action, on: 'n0' } : action)) }));
    expectBestTime(50, () => {
      const before = performance.now();
      sceneOf(same, { pieces: many });
      return performance.now() - before;
    });
  });
});
