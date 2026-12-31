import type { JsonObject } from '../model/model.js';
import type { ResolvedDoc } from '../model/look/resolve.js';
import { caseAnimate, caseDataIn } from '../model/data/case-data.js';
import { isObject } from '../model/model.js';
import type { Tap } from '../model/scene/data.js';
import { applyMotion, playedMotion } from '../motion/apply.js';
import type { AnimateSpec, MotionPreset, PlayedTimeline, Timeline } from '../motion/types.js';
import { animateIn, applyScene, compileScenario, compileTap, presetIn, readScene, sceneSourceOf, scenariosIn, stateOfRound, tapsIn, type DiagramScenario, type ScenarioSteps, type SceneSource, type SceneStart } from '../scene/index.js';

/* What a drawing can play when a person asks: its animation, one of its cases, or what a tap does. Text in, text out. */

export interface CaseResult {
  answer?: string;
  /** Missing when the case expects nothing. */
  isAsExpected?: boolean;
}

export interface Program {
  /** The drawing that plays it, from its first instant to its last one. */
  svg: string;
  timeline: PlayedTimeline;
  /** What is seen at an instant, for a tap that goes on from there. */
  at: (ms: number) => SceneStart | undefined;
}
export interface CaseProgram extends Program {
  result: CaseResult;
}

export type PlayableCase = DiagramScenario;

/** A case as the only animation of its diagram: what the exports take. The same document when it does not have it. */
export function asCase<T extends { scenarios?: unknown }>(diagram: T, id: string): T {
  const { scenarios } = diagram;
  const found: unknown = Array.isArray(scenarios) ? scenarios.find((scenario) => isObject(scenario) && scenario.id === id) : undefined;
  if (!isObject(found) || !Array.isArray(found.steps)) return diagram;
  return { ...diagram, animate: caseAnimate({ ...caseDataIn(found), steps: found.steps }) };
}

const playedOf = ({ totalMs, loop, steps }: Timeline): PlayedTimeline => ({ totalMs, loop, steps: steps.map(({ startMs, holdMs, label }) => ({ startMs, holdMs, ...(label === undefined ? {} : { label }) })) });

export interface ProgramOptions {
  /** The mark of this drawing in a page that has others. */
  scope?: string;
}

export class Programs {
  readonly taps: readonly Tap[];
  readonly cases: readonly PlayableCase[];
  private readonly source: SceneSource | undefined;
  private readonly animate: AnimateSpec;
  private readonly scope: { scope?: string };

  /** `svg`: the still drawing of `diagram`, which has its final look. */
  constructor(
    private readonly svg: string,
    private readonly diagram: ResolvedDoc,
    { scope }: ProgramOptions = {},
  ) {
    this.taps = tapsIn(diagram);
    this.cases = scenariosIn(diagram);
    this.source = sceneSourceOf(diagram);
    this.animate = (diagram.type === 'topic' ? this.source?.animate : undefined) ?? animateIn(diagram);
    this.scope = scope === undefined ? {} : { scope };
  }

  /** The same drawing with other values in it, as another moment of a heat map. */
  on(svg: string): Programs {
    return new Programs(svg, this.diagram, this.scope);
  }

  /** What the diagram plays when it is opened; undefined when it has no actions of its own. */
  get ownPreset(): MotionPreset | undefined {
    return this.diagram.animate !== undefined && this.animate.steps?.some(({ actions = [] }) => actions.length > 0) ? presetIn(this.animate) : undefined;
  }

  /** The drawing with only what always moves in it. */
  still(): string {
    return applyMotion(this.svg, { ...(this.source ? { scene: this.source } : {}), hover: false, ...this.scope });
  }

  animation(preset: MotionPreset): Program {
    return this.play(this.animate, preset, preset === 'pulse' ? 'scene' : preset);
  }

  scenario(played: ScenarioSteps): CaseProgram {
    const animate: AnimateSpec = caseAnimate({ ...played, steps: [...played.steps] });
    const { answer, isAsExpected } = this.source ? compileScenario(played, readScene(this.svg, this.source)) : {};
    return { ...this.play(animate, 'scene', 'scene'), result: { ...(answer === undefined ? {} : { answer }), ...(isAsExpected === undefined ? {} : { isAsExpected }) } };
  }

  tap(tap: Tap, start: SceneStart | undefined): Program | undefined {
    const { source } = this;
    if (!source) return undefined;
    const round = compileTap(tap, { input: readScene(this.svg, source), ...(start ? { start } : {}) });
    const { icons, palette } = source.definitions;
    // What a connection has of its own goes first, as in the other drawings that move.
    const svg = applyScene(applyMotion(this.svg, { hover: false, ...this.scope }), round, { ...(icons ? { icons } : {}), ...(palette ? { palette } : {}), prefix: `oaks-${this.scope.scope ?? ''}tap` });
    return { svg, timeline: { ...playedOf(round), loop: false }, at: () => round.end };
  }

  private play(animate: AnimateSpec, preset: MotionPreset, seenAs: MotionPreset): Program {
    const source = this.source && { ...this.source, animate };
    const options = { preset, spec: animate, hover: false, ...(source ? { scene: source } : {}) };
    const { svg, timeline } = playedMotion(this.svg, { ...options, ...this.scope });
    let round: ReturnType<typeof readScene> | undefined;
    return {
      svg,
      timeline: timeline ? playedOf(timeline) : { totalMs: 0, loop: false, steps: [] },
      at: (ms) => source && stateOfRound((round ??= readScene(this.svg, source, seenAs)), ms),
    };
  }
}

/** Whether a person can do something in the drawing besides looking at it. */
export const isPlayable = (diagram: JsonObject): boolean => tapsIn(diagram).length > 0 || scenariosIn(diagram).length > 0;
