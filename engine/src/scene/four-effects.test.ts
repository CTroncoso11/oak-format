import { describe, expect, it } from 'vitest';
import { parseOak, toOak } from '../dsl/index.js';
import type { TransitionDefinition } from '../model/four/types.js';
import type { Action, MotionDefinition } from '../model/scene/data.js';
import { BLURS_MAX } from '../model/four/limits.js';
import { applyMotion } from '../motion/apply.js';
import { motionOptionsOf } from '../motion/options.js';
import { inspect } from '../read-diagram.js';
import { parseDiagram, renderDiagram } from '../render/index.js';
import type { AnimateSpec, AnimateStep } from '../motion/types.js';
import { compileScene } from './compile.js';
import { valueAt, type Curve } from './curve.js';
import { actionMs, overMsOf } from './timing.js';
import type { Scene, SceneInput, ScenePiece, SceneProperty, SceneTrack, SceneValue } from './types.js';

/* Effects of format 4: filters, sparkles, own transitions and the transition between pages. */

const BOX_REST = {
  scale: 1, rotate: 0, x: 0, y: 0, opacity: 1, fill: '#ffffff', fillTo: '', stroke: '#000000', textColor: 'var(--ink)', weight: 1.5, radius: 6,
  dash: [], line: 'solid', shadowColor: 'var(--cast)', shadowX: 0, shadowY: 2, shadowBlur: 6, shadowOpacity: 0, blur: 0, glow: 0,
} as const;

const box = (id: string, x: number): Omit<ScenePiece, 'index'> => ({ ref: { in: 'node', id }, role: 'node', look: {}, box: { x, y: 0, width: 100, height: 40 }, rest: { ...BOX_REST } });
const pieces = (...list: Omit<ScenePiece, 'index'>[]): ScenePiece[] => list.map((piece, index) => ({ ...piece, index }));

function sceneOfSteps(steps: AnimateStep[], definitions: SceneInput['definitions'] = {}, piecesList = pieces(box('a', 0), box('b', 200))): Scene {
  const animate: AnimateSpec = { preset: 'scene', loop: false, steps };
  return compileScene({ frame: { x: 0, y: 0, width: 500, height: 100 }, pieces: piecesList, definitions, preset: 'scene', animate });
}

function sceneOf(actions: readonly Action[], definitions: SceneInput['definitions'] = {}, piecesList = pieces(box('a', 0), box('b', 200))): Scene {
  return sceneOfSteps([{ actions: [...actions] }], definitions, piecesList);
}

const trackOf = ({ tracks }: Scene, piece: number, property: SceneProperty): SceneTrack | undefined => tracks.find((track) => track.piece === piece && track.property === property);
function seenAt(scene: Scene, piece: number, property: SceneProperty, at: number): SceneValue | undefined {
  const points = trackOf(scene, piece, property)?.points;
  if (!points) return undefined;
  if (at >= (points.at(-1)?.atMs ?? 0)) return points.at(-1)?.value;
  const curve: Curve = points.slice(1).flatMap(({ atMs, value, ease = 'smooth' }, i) => {
    const last = points[i];
    return last && atMs > last.atMs ? [{ from: last.atMs, to: atMs, start: last.value, ...(ease === 'jump' ? { end: last.value, ease: 'linear' as const } : { end: value, ease }) }] : [];
  });
  return valueAt(curve, at);
}

/** A diagram with the boxes `a`, turned and with a shadow, and `b`, while it plays. */
async function moved(motions: Record<string, MotionDefinition>, actions: Action[]): Promise<string> {
  const nodes = [{ id: 'a', label: 'A', rotate: 20, shadow: 'soft' }, { id: 'b', label: 'B' }];
  const spec = parseDiagram({ type: 'flow', format: 4, nodes, edges: [{ from: 'a', to: 'b' }], motions, animate: { preset: 'scene', steps: [{ actions }] } });
  const { svg } = await renderDiagram(spec);
  return applyMotion(svg, motionOptionsOf(spec, { hover: false }));
}

const MOTION: MotionDefinition = { durationMs: 600, frames: [{ at: 0, blur: 0, glow: 0 }, { at: 50, blur: 12, glow: 24 }, { at: 100, blur: 0, glow: 0 }] };

describe('blur and glow', () => {
  it('go by steps between filters, as the blur of a shadow does', async () => {
    const spec = parseDiagram({
      type: 'flow',
      format: 4,
      nodes: [{ id: 'a', label: 'A' }],
      edges: [],
      motions: { foco: MOTION },
      animate: { preset: 'scene', steps: [{ actions: [{ do: 'play', motion: 'foco', on: 'a' }] }] },
    });
    const { svg } = await renderDiagram(spec);
    const moving = applyMotion(svg, motionOptionsOf(spec, { hover: false }));
    expect(moving).toMatch(/<filter id="oaks-d\d+"[^>]*><feGaussianBlur stdDeviation="[\d.]+"\/><\/filter>/);
    expect(moving).toMatch(/<feFlood flood-color="var\(--blue\)"\/>/);
    expect(moving).toMatch(/filter:url\(#oaks-d\d+\);animation-timing-function:step-end/);
    expect((moving.match(/<filter id="oaks-d/g) ?? []).length).toBeLessThanOrEqual(50);
  });

  it('goes with its piece: the filter is inside the layer that moves it, with room for all that it blurs', async () => {
    const moving = await moved({ foco: { durationMs: 600, frames: [{ at: 50, x: 300, blur: 12 }] } }, [{ do: 'play', motion: 'foco', on: 'a' }]);
    expect(moving).toMatch(/<g class="oak-own oaks-\d"><g class="oak-fx oak-blur oaks-\d"><rect class="oak-fx-room" fill="none"/);
    expect(moving).toMatch(/<filter id="oaks-d0" x="0" y="0" width="1" height="1"/);
  });

  it('shares its filters between pieces of the same colour', async () => {
    const play = (on: string): Action => ({ do: 'play', motion: 'foco', on });
    const filters = async (actions: Action[]): Promise<number> => ((await moved({ foco: MOTION }, actions)).match(/<filter id="oaks-d/g) ?? []).length;
    expect(await filters([play('a'), play('b')])).toBe(await filters([play('a')]));
  });

  it('counts the pieces that blur at the same time, not those of all the round', () => {
    const many = pieces(...Array.from({ length: BLURS_MAX + 5 }, (_, i) => box(`n${i}`, i * 120)));
    const steps = many.map(({ ref }) => ({ actions: [{ do: 'play' as const, motion: 'foco', on: ref.in === 'node' ? ref.id : '' }] }));
    const scene = sceneOfSteps(steps, { motions: { foco: MOTION } }, many);
    expect(scene.tracks.filter(({ property }) => property === 'blur')).toHaveLength(BLURS_MAX + 5);
    expect(scene.warnings).toEqual([]);
  });

  it('leaves the rest of an animation that never stops to a piece that is too many', () => {
    const many = pieces(...Array.from({ length: BLURS_MAX + 1 }, (_, i) => ({ ...box(`n${i}`, i * 120), motion: 'vivo' })));
    const scene = sceneOfSteps([], { motions: { vivo: { durationMs: 600, frames: [{ at: 50, blur: 6, scale: 1.1 }] } } }, many);
    expect(scene.loops.map(({ pieces: own, frames }) => [own.length, frames.flatMap((frame) => Object.keys(frame)).filter((key) => key === 'blur').length])).toEqual([[BLURS_MAX, 1], [1, 0]]);
    expect(scene.warnings).toHaveLength(1);
  });

  it('does not move a piece that has no blur or glow, and keeps the limit of pieces at a time', () => {
    const many = pieces(...Array.from({ length: BLURS_MAX + 1 }, (_, i) => box(`n${i}`, i * 120)));
    const actions: Action[] = many.map((piece) => ({ do: 'set', on: piece.ref.in === 'node' ? piece.ref.id : '', look: { blur: 6, glow: 3 }, overMs: 200 }));
    const scene = sceneOf(actions, {}, many);
    expect(scene.tracks.filter(({ property }) => property === 'blur' || property === 'glow')).toHaveLength(BLURS_MAX * 2);
    expect(scene.warnings).toHaveLength(1);
    expect(scene.warnings[0]?.message).toContain(String(BLURS_MAX));
  });

  it('changes blur and glow by set, and leaves the end at its value', () => {
    const scene = sceneOf([{ do: 'set', on: 'a', look: { blur: 4, glow: 8 }, overMs: 200, ease: 'linear' }]);
    expect([0, 100, 200].map((at) => seenAt(scene, 0, 'blur', at))).toEqual([0, 2, 4]);
    expect([0, 100, 200].map((at) => seenAt(scene, 0, 'glow', at))).toEqual([0, 4, 8]);
  });

  it('refuses blur and glow outside a box or a shape', () => {
    const edge: Omit<ScenePiece, 'index'> = {
      ref: { in: 'edge', index: 0 }, role: 'edge', from: 'a', to: 'b', look: {}, box: { x: 0, y: 0, width: 0, height: 0 },
      line: [{ x: 100, y: 20 }, { x: 200, y: 20 }], rest: { opacity: 1, color: '#0000ff', weight: 1.4, dash: [], line: 'solid' },
    };
    const scene = sceneOf([{ do: 'set', on: { from: 'a', to: 'b' }, look: { blur: 4 } }], {}, pieces(box('a', 0), box('b', 200), edge));
    expect(scene.tracks).toEqual([]);
    expect(scene.warnings.map(({ path }) => path.join('.'))).toContain('animate.steps.0.actions.0.look.blur');
  });
});

describe('sparks, rings and shine', () => {
  const played = async (motion: MotionDefinition, label?: string): Promise<string> => {
    const spec = parseDiagram({
      type: 'flow',
      format: 4,
      nodes: [{ id: 'a', label: 'A' }],
      edges: [],
      motions: { fiesta: motion },
      animate: { preset: 'scene', steps: [{ actions: [{ do: 'play', motion: 'fiesta', on: 'a' }] }] },
    });
    const { svg } = await renderDiagram(spec);
    return applyMotion(svg, motionOptionsOf(spec, { hover: false }));
  };

  it('keeps the sparks of today when nothing new is said', async () => {
    const svg = await played({ durationMs: 800, frames: [{ at: 50, scale: 1.2 }], burst: 4 });
    const sparks = [...svg.matchAll(/<path class="oak-spark[^"]*" d="([^"]+)" fill="([^"]+)"/g)].map(([, d, fill]) => [d, fill]);
    expect(sparks).toEqual([
      ['M-5 0C-4 -5 4 -5 6 0C4 5 -4 5 -5 0Z', '#ed5119'],
      ['M-5 0C-4 -5 4 -5 6 0C4 5 -4 5 -5 0Z', '#ff883d'],
      ['M-5 0C-4 -5 4 -5 6 0C4 5 -4 5 -5 0Z', '#ffc280'],
      ['M-5 0C-4 -5 4 -5 6 0C4 5 -4 5 -5 0Z', '#3e8a2c'],
    ]);
    expect(svg).not.toContain('oak-ripple');
    expect(svg).not.toContain('oak-shine');
  });

  it('takes the colour and the figure of the sparks', async () => {
    const svg = await played({ durationMs: 800, frames: [{ at: 50, scale: 1.2 }], burst: 4, burstColor: '#112233', burstFigure: 'star' });
    const sparks = [...svg.matchAll(/<path class="oak-spark[^"]*" d="([^"]+)" fill="([^"]+)"/g)].map(([, d, fill]) => [d, fill]);
    expect(sparks).toHaveLength(4);
    expect(sparks.every(([, fill]) => fill === '#112233')).toBe(true);
    expect(sparks.every(([d]) => d?.startsWith('M0 -6'))).toBe(true);
  });

  it('draws a band of light inside a group that its shape cuts, so the shape does not go with the light', async () => {
    const svg = await moved({ luz: { durationMs: 800, frames: [], shine: true } }, [{ do: 'play', motion: 'luz', on: 'a' }]);
    expect(svg).toMatch(/<clipPath id="oaks-d0"><rect x="[\d.]+" y="[\d.]+" width="[\d.]+" height="[\d.]+" rx="[\d.]+"\/><\/clipPath>/);
    expect(svg).toMatch(/<g class="oak-shine" clip-path="url\(#oaks-d0\)"><rect [^>]*opacity="0" class="oaks-\d"\/><\/g><\/g>/);
    const turned = svg.slice(svg.indexOf('class="oak-rot"'));
    expect(turned.slice(0, turned.indexOf('</g></g>'))).toContain('oak-shine');
  });

  it('draws rings with the shape of the piece, under it, that all end in their time', async () => {
    const svg = await moved({ onda: { durationMs: 800, frames: [], ripple: 3 } }, [{ do: 'play', motion: 'onda', on: 'a' }]);
    expect(svg).toMatch(/<g class="oak-rot"[^>]*><g class="oak-ripples">(?:<g class="oak-ripple oaks-\d"[^>]*opacity="0"><rect [^>]*\/><\/g>){3}<\/g>/);
    const ends = [...svg.matchAll(/opacity:0\.8[^}]*\}([\d.]+)%\{opacity:0[;}]/g)].map(([, end]) => Number(end));
    expect(ends).toHaveLength(3);
    expect(Math.max(...ends)).toBeLessThanOrEqual(100);
  });

  it('leaves the rings out of the blur of their box, and they turn with it', async () => {
    const svg = await moved({ onda: { durationMs: 800, frames: [{ at: 50, blur: 8, rotate: 30 }], ripple: 1 } }, [{ do: 'play', motion: 'onda', on: 'a' }]);
    expect(svg).toMatch(/<g class="oak-spin oaks-\d"[^>]*><g class="oak-rot"[^>]*><g class="oak-ripples">/);
    expect(svg.indexOf('<g class="oak-ripples"')).toBeLessThan(svg.indexOf('<g class="oak-fx'));
  });

  it('starts the rings of a line in its middle, and throws no light on it', async () => {
    const svg = await moved({ onda: { durationMs: 800, frames: [], ripple: 2, shine: true } }, [{ do: 'play', motion: 'onda', on: { from: 'a', to: 'b' } }]);
    expect(svg.match(/<ellipse cx="[\d.]+" cy="[\d.]+" rx="4" ry="4"/g)).toHaveLength(2);
    expect(svg).not.toContain('<g class="oak-shine"');
  });

  it('makes room for the rings of a piece that also moves', () => {
    const boundsOf = (motion: MotionDefinition): number => sceneOf([{ do: 'play', motion: 'onda', on: 'a' }], { motions: { onda: motion } }).bounds.x;
    expect(boundsOf({ durationMs: 600, frames: [], ripple: 1 })).toBe(-28);
    expect(boundsOf({ durationMs: 600, frames: [{ at: 50, x: -40 }], ripple: 1 })).toBeLessThanOrEqual(-68);
  });

  it('shows none of it to who asks for less motion', async () => {
    const svg = await moved({ todo: { durationMs: 800, frames: [], ripple: 2, shine: true, burst: 4 } }, [{ do: 'play', motion: 'todo', on: 'b' }]);
    const still = svg.replace(/@media \(prefers-reduced-motion: no-preference\)\{.*?\}\}(?=<\/style>)/, '');
    expect(still).not.toMatch(/@keyframes oaks/);
    expect(still.match(/<(?:g|rect|path) class="?[^>]*opacity="0"/g)).toHaveLength(6);
  });
});

describe('transitions of the file', () => {
  const DROP: TransitionDefinition = { durationMs: 500, frames: [{ at: 0, y: -60, opacity: 0 }] };
  const defs = { transitions: { drop: DROP } };

  it('uses the time of the transition, unless over says another one', () => {
    expect(overMsOf({ do: 'show', on: ['a'], with: 'drop' }, {}, defs.transitions)).toBe(500);
    expect(actionMs({ do: 'hide', on: ['a'], with: 'drop', overMs: 250 }, {}, defs.transitions)).toBe(250);
    expect(overMsOf({ do: 'show', on: ['a'], with: 'fade' }, {}, defs.transitions)).toBe(400);
  });

  it('goes from the point to the look at 100%, and hide goes backwards', () => {
    const withHold = (action: Action): Scene => sceneOfSteps([{ actions: [action] }, { holdMs: 1000, label: 'after' }], defs);
    const show = withHold({ do: 'show', on: ['a'], with: 'drop', ease: 'linear' });
    expect(seenAt(show, 0, 'y', 0)).toBe(-60);
    expect(seenAt(show, 0, 'y', 250)).toBeCloseTo(-30, 5);
    expect(seenAt(show, 0, 'y', 500)).toBe(0);
    expect(seenAt(show, 0, 'opacity', 0)).toBe(0);
    expect(seenAt(show, 0, 'opacity', 250)).toBeCloseTo(0.5, 5);
    expect(seenAt(show, 0, 'opacity', 500)).toBe(1);
    const hide = withHold({ do: 'hide', on: ['a'], with: 'drop', ease: 'linear' });
    expect(seenAt(hide, 0, 'y', 0)).toBe(0);
    expect(seenAt(hide, 0, 'y', 250)).toBeCloseTo(-30, 5);
    expect(seenAt(hide, 0, 'y', 499)).toBeCloseTo(-59.88, 2);
    expect(seenAt(hide, 0, 'y', 1000)).toBe(0);
    expect(seenAt(hide, 0, 'opacity', 250)).toBeCloseTo(0.5, 5);
    expect(seenAt(hide, 0, 'opacity', 500)).toBe(0);
  });

  it('hides with each stretch and its curve backwards', () => {
    const transitions = { salto: { durationMs: 1000, frames: [{ at: 0, y: -100, ease: 'linear' }, { at: 60, y: 20, ease: 'in' }] } } satisfies Record<string, TransitionDefinition>;
    const y = (action: Action, at: number): number => Number(seenAt(sceneOfSteps([{ actions: [action] }, { holdMs: 1000, label: 'after' }], { transitions }), 0, 'y', at));
    for (const at of [100, 300, 450, 590]) expect(y({ do: 'hide', on: ['a'], with: 'salto', ease: 'linear' }, 1000 - at)).toBeCloseTo(y({ do: 'show', on: ['a'], with: 'salto', ease: 'linear' }, at), 2);
  });

  it('says once that a transition does not exist, and shows the piece with a fade', () => {
    const scene = sceneOf([{ do: 'show', on: ['a', 'b'], with: 'dorp' }], defs);
    expect(scene.warnings.map(({ path }) => path.join('.'))).toEqual(['animate.steps.0.actions.0.with']);
    expect(seenAt(scene, 0, 'opacity', 400)).toBe(1);
    const { notices } = inspect({ type: 'flow', format: 4, nodes: [{ id: 'a', label: 'A' }], edges: [], animate: { preset: 'scene', steps: [{ actions: [{ do: 'show', on: ['a'], with: 'dorp' }] }] } });
    expect(notices).toHaveLength(1);
  });

  it('plays a transition of a format 4 file in show and hide', async () => {
    const spec = parseDiagram({
      type: 'flow',
      format: 4,
      nodes: [{ id: 'a', label: 'A' }],
      edges: [],
      transitions: { drop: DROP },
      animate: { preset: 'scene', steps: [{ actions: [{ do: 'show', on: ['a'], with: 'drop' }, { do: 'hide', on: ['a'], with: 'drop' }] }] },
    });
    const { svg } = await renderDiagram(spec);
    const moving = applyMotion(svg, motionOptionsOf(spec, { hover: false }));
    expect(moving).toContain('-60px');
    expect(moving).toContain('500ms');
    expect(moving).toContain('opacity:0');
  });

  it('leaves the same final state as fade', () => {
    const final = (transition: string): (SceneValue | undefined)[] => {
      const scene = sceneOfSteps([{ actions: [{ do: 'show', on: ['a'], with: transition, overMs: 100 }, { do: 'set', on: 'a', look: { x: 10 }, overMs: 0, delayMs: 100 }] }, { holdMs: 200 }], defs);
      return [seenAt(scene, 0, 'opacity', 400), seenAt(scene, 0, 'x', 400), seenAt(scene, 0, 'y', 400) ?? 0, seenAt(scene, 0, 'scale', 400) ?? 1];
    };
    expect(final('drop')).toEqual(final('fade'));
    const hidden = (transition: string): (SceneValue | undefined)[] => {
      const scene = sceneOfSteps([{ actions: [{ do: 'hide', on: ['a'], with: transition, overMs: 200 }] }, { holdMs: 200 }], defs);
      return [seenAt(scene, 0, 'opacity', 400), seenAt(scene, 0, 'y', 400) ?? 0, seenAt(scene, 0, 'scale', 400) ?? 1];
    };
    expect(hidden('drop')).toEqual(hidden('fade'));
  });
});

describe('the transition between pages', () => {
  it('reads and writes the line of a pages file', () => {
    const text = 'pages "P" [format: 4]\ntransition pages fade\n\npage a "A"\n  flow\n  n "N"\n';
    const read = parseOak(text);
    expect(read.errors).toEqual([]);
    expect(read.data).toMatchObject({ type: 'pages', format: 4, pageTransition: 'fade' });
    expect(toOak(read.data)).toBe('pages "P" [format: 4]\ntransition pages fade\n\npage a "A"\n  flow\n\n  n "N"\n');
    const custom = parseOak('pages "P" [format: 4]\ntransition pages caida\npage a "A"\n  flow\n  n "N"\n');
    expect(custom.errors).toEqual([]);
    expect(custom.data).toMatchObject({ pageTransition: 'caida' });
    const ofPackage = text.replace('fade', 'brand.drop');
    expect(parseOak(ofPackage).data).toMatchObject({ pageTransition: 'brand.drop' });
    expect(toOak(parseOak(ofPackage).data)).toContain('\ntransition pages brand.drop\n');
  });

  it('asks for format 4', () => {
    const read = parseOak('pages "P" [format: 2]\ntransition pages fade\npage a "A"\n  flow\n  n "N"\n');
    expect(read.errors.map(({ line }) => line)).toEqual([2]);
  });
});


