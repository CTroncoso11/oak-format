import { lookTexts } from '../../i18n/look.js';
import { sceneTexts } from '../../i18n/scene.js';
import type { AnimateStep } from '../../motion/types.js';
import { isLookName, problem, type LookProblem } from '../look/rules.js';
import { words } from '../look/table.js';
import { fieldProblems, isFields, isText, repeated, text } from '../scene/checks.js';
import { isCells } from './cells.js';
import { DATA_LIMITS, TAP_HINTS, type Cells } from './types.js';

/** A case of a diagram: its own steps, what goes in and what must come out. */
export type Scenario = { id: string; title?: string; expect?: string | number; data?: Cells; steps: AnimateStep[] };

/** What is wrong with a scenario, without what is inside its steps. */
export const scenarioProblems = (scenario: unknown): LookProblem[] =>
  isFields(scenario)
    ? fieldProblems(
        scenario,
        {
          id: (v) => (typeof v === 'string' && isLookName(v) ? undefined : lookTexts().badName(typeof v === 'string' ? v : '')),
          title: text('title'),
          expect: (v) => (isText(v) || (typeof v === 'number' && Number.isFinite(v)) ? undefined : sceneTexts().data.expect),
          data: (v) => (isCells(v) && Object.keys(v).length > 0 ? undefined : sceneTexts().data.values('data')),
          steps: (v) => (Array.isArray(v) ? undefined : sceneTexts().data.scenarioSteps),
        },
        ['id', 'steps'],
      )
    : problem([], sceneTexts().notObject('scenario'));

const idsOf = (list: readonly unknown[], key: string): unknown[] => list.map((item) => (isFields(item) ? item[key] : undefined));

/** What the list has too many of, or twice. */
export const scenarioListProblems = (scenarios: readonly unknown[]): LookProblem[] => [
  ...(scenarios.length > DATA_LIMITS.scenarios ? problem([DATA_LIMITS.scenarios], sceneTexts().data.tooManyScenarios(DATA_LIMITS.scenarios)) : []),
  ...repeated(idsOf(scenarios, 'id'), (i) => [i, 'id'], sceneTexts().data.repeatedScenario),
];

/** What is wrong with a tap, without what is inside its actions. */
export const tapProblems = (tap: unknown): LookProblem[] =>
  isFields(tap)
    ? fieldProblems(tap, { on: text('on'), hint: words('hint', TAP_HINTS), actions: (v) => (Array.isArray(v) && v.length > 0 ? undefined : sceneTexts().data.tapActions) }, ['on', 'actions'])
    : problem([], sceneTexts().notObject('on tap'));

export const tapListProblems = (taps: readonly unknown[]): LookProblem[] => repeated(idsOf(taps, 'on'), (i) => [i, 'on'], sceneTexts().data.repeatedTap);
