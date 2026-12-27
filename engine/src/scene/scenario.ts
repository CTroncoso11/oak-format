import { caseAnimate } from '../model/data/case-data.js';
import type { CaseData } from '../model/data/scenario-rules.js';
import type { AnimateStep } from '../motion/types.js';
import { compileRound } from './compile.js';
import { lastWhere } from './last.js';
import { arrivalsOf, type Arrival } from './travel.js';
import type { Scene, SceneInput } from './types.js';

/* A case of a diagram: the steps of an animation that go once, and what they must answer. */

export interface ScenarioSteps extends CaseData {
  steps: readonly AnimateStep[];
  expect?: string | number;
}

export interface ScenarioRound extends Scene {
  /** The packets in the order in which they arrive. */
  arrivals: readonly Arrival[];
  /** What is written on the last packet that gets to the piece that sent the first one. */
  answer?: string;
  /** Missing when the case expects nothing. */
  isAsExpected?: boolean;
}

export function answerOf(arrivals: readonly Arrival[]): Arrival | undefined {
  const [first] = [...arrivals].sort((a, b) => a.startMs - b.startMs);
  return first && lastWhere(arrivals, ({ piece }) => piece === first.from);
}

/** A number is looked for as a whole word: `503 Sin servicio` answers 503. */
export const meets = (label: string, expected: string | number): boolean => label.trim() === String(expected).trim() || (typeof expected === 'number' && label.split(/[^\d.-]+/).includes(String(expected)));

export function compileScenario({ expect, ...own }: ScenarioSteps, input: SceneInput): ScenarioRound {
  const { scene, actions } = compileRound({ ...input, preset: 'scene', animate: caseAnimate({ ...own, steps: [...own.steps] }) });
  const arrivals = arrivalsOf(scene.trips, actions);
  const answer = answerOf(arrivals)?.label;
  return { ...scene, arrivals, ...(answer === undefined ? {} : { answer }), ...(expect === undefined ? {} : { isAsExpected: answer !== undefined && meets(answer, expect) }) };
}
