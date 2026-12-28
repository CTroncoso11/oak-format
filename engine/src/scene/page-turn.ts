import type { TransitionDefinition } from '../model/four/types.js';
import { PAGE_TRANSITIONS, type PageTransition } from '../model/kinds.js';
import { definitionsOf, formatOf } from '../model/look/definitions.js';
import { resolveLook } from '../model/look/resolve.js';
import { FORMAT_FOUR } from '../model/look/rules.js';
import { isObject, type JsonObject } from '../model/model.js';
import type { ShowAction } from '../model/scene/data.js';
import { scaleMove } from './boxes.js';
import { compileScene } from './compile.js';
import { pointsBetween } from './join.js';
import { timingOf } from './keyframes.js';
import { movesOf, type Move, type Moves } from './moves.js';
import { sceneSourceOf } from './source.js';
import type { ScenePiece } from './types.js';

/* The change from a page to another one: the new page comes in as a box that `show` brings, with the same points and curves. */

/** One property in time, ready for `Element.animate`; the values are always numbers with their units. */
export interface PageTrack {
  property: 'opacity' | 'translate' | 'scale' | 'rotate' | 'filter';
  frames: { offset: number; value: string; easing: string }[];
}
export interface PageTurn {
  durationMs: number;
  tracks: PageTrack[];
}

const TURN_MS = 400;
const BUILT_IN: Readonly<Record<PageTransition, TransitionDefinition>> = {
  fade: { durationMs: TURN_MS, frames: [{ at: 0, opacity: 0 }] },
  slide: { durationMs: TURN_MS, frames: [{ at: 0, x: 64, opacity: 0, ease: 'out' }] },
  zoom: { durationMs: TURN_MS, frames: [{ at: 0, scale: 0.9, opacity: 0, ease: 'out' }] },
};

const PAGE = 'page';
const TURN = 'turn';
const SHEET: ScenePiece = { index: 0, ref: { in: 'node', id: PAGE }, role: 'node', look: {}, box: { x: 0, y: 0, width: 1, height: 1 }, rest: { opacity: 1, scale: 1, rotate: 0, x: 0, y: 0 } };

const entrance = (name: string): { preset: 'scene'; loop: false; steps: { actions: ShowAction[] }[] } => ({ preset: 'scene', loop: false, steps: [{ actions: [{ do: 'show', on: [PAGE], with: name }] }] });

/** The transition with this name in the file or in one of its packages, as a box of the file would find it. */
function transitionIn(file: JsonObject, name: string): TransitionDefinition | undefined {
  const { animate, definitions: { transitions = {} } = {} } = sceneSourceOf(resolveLook({ type: 'flow', format: FORMAT_FOUR, nodes: [], edges: [], animate: entrance(name) }, definitionsOf(file))) ?? {};
  const action = animate?.steps?.[0]?.actions?.[0];
  const known = action?.do === 'show' ? action.with : undefined;
  return known !== undefined && Object.hasOwn(transitions, known) ? transitions[known] : undefined;
}

/** Under a page that is blurred too, a shadow of no size would still be seen. */
const glowOf = (light: number): string => `drop-shadow(0 0 ${light}px ${light > 0 ? 'var(--accent)' : 'transparent'})`;

function trackOf(property: PageTrack['property'], move: Move | undefined): PageTrack[] {
  if (!move) return [];
  const { points, totalMs } = move;
  return [{ property, frames: points.map(({ atMs, value }, i) => ({ offset: Math.min(1, atMs / totalMs), value: String(value), easing: timingOf(points[i + 1]?.ease ?? 'linear') })) }];
}

/** How the viewer brings another page of this file; undefined for a file that does not ask for it, or that names a transition that it does not have. */
export function pageTurnOf(file: unknown): PageTurn | undefined {
  if (!isObject(file)) return undefined;
  const { pageTransition: name } = file;
  if (typeof name !== 'string' || formatOf(file) < FORMAT_FOUR) return undefined;
  const usual = PAGE_TRANSITIONS.find((known) => known === name);
  const transition = usual ? BUILT_IN[usual] : transitionIn(file, name);
  if (!transition) return undefined;
  const scene = compileScene({ frame: SHEET.box, pieces: [SHEET], preset: 'scene', animate: entrance(TURN), definitions: { transitions: { [TURN]: transition } } });
  const moves: Moves = movesOf(scene).get(SHEET.index) ?? new Map();
  const [x, y, blur, glow, rotate] = [moves.get('x'), moves.get('y'), moves.get('blur'), moves.get('glow'), moves.get('rotate')];
  return {
    durationMs: scene.totalMs,
    tracks: [
      ...trackOf('opacity', moves.get('opacity')),
      ...trackOf('translate', pointsBetween([x, y], [0, 0], ([across, down]) => `${across}px ${down}px`)),
      ...trackOf('scale', scaleMove(moves)),
      ...trackOf('rotate', pointsBetween([rotate], [0], ([turn]) => `${turn}deg`)),
      ...trackOf('filter', pointsBetween([blur, glow], [0, 0], ([soft, light]) => [...(blur ? [`blur(${soft}px)`] : []), ...(glow ? [glowOf(Number(light))] : [])].join(' '))),
    ],
  };
}
