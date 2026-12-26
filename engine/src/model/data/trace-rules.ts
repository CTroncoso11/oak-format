import { sceneTexts } from '../../i18n/scene.js';
import { problem, type LookProblem } from '../look/rules.js';
import { fieldProblems, isFields, text, time, within } from '../scene/checks.js';

export const LATENCY_MAX_MS = 3_600_000;
export const TRACE_CALLS_MAX = 200;
export const TRACE_LEVELS_MAX = 20;

/** `[latency: 20ms]` of a connection. */
export const latencyProblem = time('latency', 'latencyMs', 0, LATENCY_MAX_MS);

const listOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const countCalls = (calls: unknown): number => listOf(calls).reduce((sum: number, call) => sum + 1 + (isFields(call) ? countCalls(call.calls) : 0), 0);

function callProblems(calls: unknown, level: number): LookProblem[] {
  if (!Array.isArray(calls)) return problem([], sceneTexts().data.calls);
  if (level > TRACE_LEVELS_MAX) return problem([], sceneTexts().data.traceTooDeep(TRACE_LEVELS_MAX));
  return calls.flatMap((call, i) =>
    within([i], isFields(call) ? [...fieldProblems(call, { from: text('from'), to: text('to'), calls: () => undefined }, ['from', 'to']), ...(call.calls === undefined ? [] : within(['calls'], callProblems(call.calls, level + 1)))] : problem([], sceneTexts().data.calls)),
  );
}

export function traceProblems(trace: unknown): LookProblem[] {
  if (!isFields(trace)) return problem([], sceneTexts().notObject('trace'));
  const { calls } = trace;
  const isList = Array.isArray(calls) && calls.length > 0;
  return [
    ...fieldProblems(trace, { title: text('title'), limitMs: time('limit', 'limitMs', 1, LATENCY_MAX_MS), calls: () => (isList ? undefined : sceneTexts().data.calls) }, ['title', 'calls']),
    ...(isList ? within(['calls'], callProblems(calls, 1)) : []),
    ...(countCalls(calls) > TRACE_CALLS_MAX ? problem(['calls'], sceneTexts().data.tooManyCalls(TRACE_CALLS_MAX)) : []),
  ];
}
