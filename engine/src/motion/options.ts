import { animateOf, sceneSourceOf } from '../scene/index.js';
import type { ScenePlay } from '../motion-encode/loop.js';
import type { DiagramSpec } from '../types.js';
import { presetOf, type MotionOptions } from './apply.js';
import type { AnimateSpec, MotionPreset } from './types.js';

/** What a file plays when it is exported as something that moves; `motion` is the preset that the person asks for. */
export function motionOptionsOf(spec: DiagramSpec, { motion, hover }: { motion?: MotionPreset | undefined; hover: boolean }): MotionOptions {
  const scene = sceneSourceOf(spec);
  const animate = animateOf(spec, scene);
  const preset = motion ?? presetOf(animate ? { spec: animate } : {});
  return { ...(preset ? { preset } : {}), ...(animate ? { spec: animate } : {}), ...(scene ? { scene } : {}), hover };
}

/** How its GIF or its WebP plays. A drawing with nothing of its own keeps the file of always, which never stops. */
export const scenePlayOf = ({ spec, scene }: Pick<MotionOptions, 'spec' | 'scene'>): ScenePlay => (scene ? { scene: true, ...(spec?.loop === false ? { once: true } : {}) } : {});

const hasActions = (animate: AnimateSpec | undefined): boolean => (animate?.steps ?? []).some(({ actions = [] }) => actions.length > 0);

/** What a file plays in a page by itself: its steps only when they have actions, else only what always moves. */
export function pageMotionOf(spec: DiagramSpec): MotionOptions {
  const { scene, ...rest } = motionOptionsOf(spec, { hover: false });
  if (!scene) return { hover: false };
  return hasActions(rest.spec) ? { ...rest, scene } : { scene, hover: false };
}
