import type { Scenario } from '../model/data/scenario-rules.js';
import type { Heat, Trace } from '../model/data/types.js';
import type { Tap } from '../model/scene/data.js';
import type { Out } from './context.js';
import type { DocParser } from './document.js';
import { isWritableHeat, readHeat, writeHeat } from './heat.js';
import type { SourceLine } from './lexer.js';
import { areWritableScenarios, readScenario, writeScenario } from './scenario.js';
import { ON_WORD, areWritableTaps, readTap, writeTap } from './tap.js';
import { areWritableTraces, readTrace, writeTrace } from './trace.js';

/* What a diagram of `format 3` has after its body, and never a pages file: its scenarios, its taps, its traces and its heat map. */

export const BLOCK_WORDS = ['scenario', ON_WORD, 'trace', 'heat'] as const;
export const BLOCK_READERS: Record<(typeof BLOCK_WORDS)[number], (doc: DocParser, line: SourceLine) => void> = { scenario: readScenario, on: readTap, trace: readTrace, heat: readHeat };

export interface SceneBlocks {
  scenarios?: Scenario[];
  taps?: Tap[];
  traces?: Trace[];
  heat?: Heat;
}

/** The ones that lines can hold; the others are written with `set`. */
export const sceneBlocks = ({ scenarios, taps, traces, heat }: Record<string, unknown>, format: number): SceneBlocks => ({
  ...(areWritableScenarios(scenarios, format) ? { scenarios } : {}),
  ...(areWritableTaps(taps, format) ? { taps } : {}),
  ...(areWritableTraces(traces) ? { traces } : {}),
  ...(isWritableHeat(heat) ? { heat } : {}),
});

export function writeSceneBlocks(out: Out, { scenarios = [], taps = [], traces = [], heat }: SceneBlocks): void {
  const apart = (write: () => void): void => {
    out.blank();
    write();
  };
  for (const scenario of scenarios) apart(() => writeScenario(out, scenario));
  for (const tap of taps) apart(() => writeTap(out, tap));
  for (const trace of traces) apart(() => writeTrace(out, trace));
  if (heat) apart(() => writeHeat(out, heat));
}
