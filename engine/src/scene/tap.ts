import type { Tap } from '../model/scene/data.js';
import { compileRound, type Compiled } from './compile.js';
import { startAt } from './content/start.js';
import type { SceneStart } from './content/types.js';
import type { Scene, SceneInput } from './types.js';

/* What happens when a person touches a piece: a round of its own, once, over what is seen at that moment. */

export interface TapState {
  /** What `readScene` gives for the drawing. */
  input: SceneInput;
  /** What is seen when the person touches; without it, the still drawing. */
  start?: SceneStart;
}

export interface TapRound extends Scene {
  /** What it leaves, for the next one. */
  end: SceneStart;
}

const alone = ({ input, start }: TapState, actions: Tap['actions']): SceneInput => {
  const { preset: _preset, start: _start, ...rest } = input;
  return { ...rest, preset: 'scene', animate: { loop: false, steps: [{ actions }] }, ...(start ? { start } : {}) };
};

const endOf = (round: Compiled, input: SceneInput): SceneStart => startAt(round, input.definitions, round.scene.totalMs);

/** The drawing with `applyScene(svg, compileTap(…))` starts as `start` and ends as `end`. */
export function compileTap({ actions }: Tap, state: TapState): TapRound {
  const input = alone(state, actions);
  const round = compileRound(input);
  return { ...round.scene, end: endOf(round, input) };
}

/** What is seen at an instant of the round of a diagram, to touch something there. */
export const stateOfRound = (input: SceneInput, atMs: number): SceneStart => startAt(compileRound(input), input.definitions, atMs);
