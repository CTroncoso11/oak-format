import { lookTexts } from '../../i18n/look.js';
import { sceneTexts } from '../../i18n/scene.js';
import type { AnimateStep } from '../../motion/types.js';
import { isLookName, problem, type LookProblem } from '../look/rules.js';
import { words } from '../look/table.js';
import { fieldProblems, isFields, isText, repeated, text, within } from '../scene/checks.js';
import { isCells } from './cells.js';
import { DATA_LIMITS, TAP_HINTS, type Cells } from './types.js';

/** Where a datum is seen in the drawing: as a tag of a piece, or with the packets. */
export type DataPlace = { on: string; travels?: undefined } | { travels: true; on?: undefined };
/** What a case knows. A datum without a place is only in the note of the case. */
export type CaseData = { data?: Cells; seen?: Record<string, DataPlace> };
/** A case of a diagram: its own steps, what goes in and what must come out. */
export type Scenario = { id: string; title?: string; expect?: string | number; steps: AnimateStep[] } & CaseData;

function placeProblems(place: unknown): LookProblem[] {
  if (!isFields(place)) return problem([], sceneTexts().data.place);
  const { on, travels } = place;
  if (on !== undefined && travels !== undefined) return problem(['travels'], sceneTexts().data.placeOne);
  if (on === undefined && travels === undefined && Object.keys(place).length === 0) return problem([], sceneTexts().data.place);
  return fieldProblems(place, { on: text('on'), travels: (v) => (v === true ? undefined : sceneTexts().data.place) }, []);
}

/** What is wrong with where the data are seen. That a name does not exist is not a problem: it does not stop the drawing. */
export function seenProblems(seen: unknown): LookProblem[] {
  if (seen === undefined) return [];
  if (!isFields(seen) || Object.keys(seen).length === 0) return problem([], sceneTexts().data.seen);
  return Object.entries(seen).flatMap(([name, place]) => within([name], placeProblems(place)));
}

/** What is wrong with a scenario, without what is inside its steps. */
export const scenarioProblems = (scenario: unknown): LookProblem[] =>
  isFields(scenario)
    ? [
        ...fieldProblems(
          scenario,
          {
            id: (v) => (typeof v === 'string' && isLookName(v) ? undefined : lookTexts().badName(typeof v === 'string' ? v : '')),
            title: text('title'),
            expect: (v) => (isText(v) || (typeof v === 'number' && Number.isFinite(v)) ? undefined : sceneTexts().data.expect),
            data: (v) => (isCells(v) && Object.keys(v).length > 0 ? undefined : sceneTexts().data.values('data')),
            seen: () => undefined,
            steps: (v) => (Array.isArray(v) ? undefined : sceneTexts().data.scenarioSteps),
          },
          ['id', 'steps'],
        ),
        ...within(['seen'], seenProblems(scenario.seen)),
      ]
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
