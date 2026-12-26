import type { MotionPreset } from '../model/kinds.js';
import { compileScene } from './compile.js';
import { readScene } from './read.js';
import type { Scene, SceneSource } from './types.js';

export { applyScene } from './apply.js';
export { compileScene } from './compile.js';
export { withSceneFrame } from './frame.js';
export { readScene } from './read.js';
export { sceneSourceOf } from './source.js';
export { actionMs, actionsMs, overMsOf, presetIn, stepMs } from './timing.js';
export type * from './types.js';

/** The scene of a drawing: what the exports, the player of the canvas and the timeline of the panel ask for. */
export const buildScene = (svg: string, source: SceneSource, preset?: MotionPreset): Scene => compileScene(readScene(svg, source, preset));
