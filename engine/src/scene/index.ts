import type { MotionPreset } from '../model/kinds.js';
import { compileScene } from './compile.js';
import { readScene } from './read.js';
import type { Scene, SceneSource } from './types.js';

export { applyScene } from './apply.js';
export { viewAt } from './camera.js';
export { caseAnimate, dataIn, type CaseDatum, type DatumChange } from '../model/data/case-data.js';
export { compileScene } from './compile.js';
export { metricAt, rowsAt } from './content/data.js';
export { animateIn, scenariosIn, tapsIn, type DiagramScenario } from './content/given.js';
export { CONTENT_MAKERS, type ContentMaker } from './content/makers.js';
export { contentAt } from './content/moments.js';
export type * from './content/types.js';
export { withSceneFrame } from './frame.js';
export { readScene } from './read.js';
export { compileScenario, type ScenarioRound, type ScenarioSteps } from './scenario.js';
export { animateOf, sceneSourceOf } from './source.js';
export { compileTap, stateOfRound, type TapRound, type TapState } from './tap.js';
export { actionMs, actionsMs, overMsOf, presetIn, stepMs } from './timing.js';
export type { Arrival } from './travel.js';
export type * from './types.js';

/** The scene of a drawing: what the exports, the player of the canvas and the timeline of the panel ask for. */
export const buildScene = (svg: string, source: SceneSource, preset?: MotionPreset): Scene => compileScene(readScene(svg, source, preset));
