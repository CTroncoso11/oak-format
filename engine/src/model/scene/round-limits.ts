import { sceneTexts } from '../../i18n/scene.js';
import type { AnimateStep, MotionGraph } from '../../motion/types.js';
import { draftSteps } from '../../scene/draft-steps.js';
import { actionMs, actionsMs, overMsOf, sendEveryMs, stepMs } from '../../scene/timing.js';
import type { SceneOwnDefinitions } from '../../scene/types.js';
import type { MotionPreset } from '../kinds.js';
import { ACTIONS_MAX, PACKETS_ON_SCREEN_MAX, ROUND_POINTS_MAX, SCENE_MAX_MS, TRIP_POINTS } from '../limits.js';
import { frameKeys, pointsTaken } from '../look/animated.js';
import { lookElements } from '../look/elements.js';
import { issueAt, type LookIssue } from '../look/issues.js';
import { isObject, type JsonObject } from '../model.js';
import type { Action } from './data.js';
import { actionListProblems, countActions } from './rules.js';
import type { PieceIndex } from './targets.js';
import { actionKeys, walkActions } from './walk.js';
import { messagesIn } from './messages.js';

/* How long a round lasts, and how much is on the screen at the same time. */

type Path = LookIssue['path'];

/** A step whose times can be added up; the schema says what is wrong with the others. */
export const isTimed = (v: unknown): v is AnimateStep =>
  isObject(v) && (v.ids === undefined || Array.isArray(v.ids)) && (v.edges === undefined || (Array.isArray(v.edges) && v.edges.every(isObject))) && (v.holdMs === undefined || typeof v.holdMs === 'number') && (v.actions === undefined || actionListProblems(v.actions).length === 0);

interface Trip {
  startMs: number;
  endMs: number;
  at: Path;
}

function tripsOf(actions: readonly Action[], atMs: number, path: Path, motions: SceneOwnDefinitions['motions'], transitions: SceneOwnDefinitions['transitions']): Trip[] {
  return actions.flatMap((action, i) => {
    const at = [...path, i];
    const first = atMs + (action.delayMs ?? 0);
    const every = action.do === 'send' ? sendEveryMs(action) : 0;
    const own = action.do === 'send' ? Array.from({ length: action.count ?? 1 }, (_, n) => ({ startMs: first + n * every, endMs: first + n * every + overMsOf(action, motions, transitions), at })) : [];
    return [...own, ...tripsOf(action.then ?? [], atMs + actionMs(action, motions, transitions), [...at, 'then'], motions, transitions)];
  });
}

/** Where the action is whose packet is one too many at the same time. */
function crowdedAt(trips: readonly Trip[]): Path | undefined {
  const ends = trips.map(({ endMs }) => endMs).sort((a, b) => a - b);
  let gone = 0;
  return [...trips]
    .sort((a, b) => a.startMs - b.startMs)
    .find(({ startMs }, i) => {
      while ((ends[gone] ?? Infinity) <= startMs) gone++;
      return i + 1 - gone > PACKETS_ON_SCREEN_MAX;
    })?.at;
}

/** The points of all the repetitions of an action, as the compiler counts them. */
function pointsIn(action: Action, { motions = {} }: SceneOwnDefinitions, pieces: PieceIndex): number {
  if (action.do === 'send') return (action.count ?? 1) * TRIP_POINTS;
  const role = action.do === 'play' ? pieces.of(action.on)?.role : undefined;
  if (action.do !== 'play' || role === undefined || !Object.hasOwn(motions, action.motion)) return 0;
  const keys = frameKeys(role);
  return (action.times ?? 1) * (motions[action.motion]?.frames ?? []).reduce((sum, frame) => sum + keys.reduce((taken, key) => taken + (frame[key] === undefined ? 0 : pointsTaken(key)), 0), 0);
}

/** The first action whose repetitions do not all fit in what a round can hold. */
function repeatIssues({ steps, pathOf }: Round, definitions: SceneOwnDefinitions, pieces: PieceIndex): LookIssue[] {
  let sum = 0;
  const over = steps
    .flatMap(({ actions }, i) => walkActions(actions).map(({ action, path }) => ({ action, at: [...pathOf(i), ...actionKeys(path)] })))
    .find(({ action }) => (sum += pointsIn(action, definitions, pieces)) > ROUND_POINTS_MAX);
  return over ? issueAt([...over.at, over.action.do === 'send' ? 'count' : 'times'], sceneTexts().tooManyRepeats) : [];
}

/** The boxes and the connections of a diagram without their places: what its steps show does not depend on them. */
function graphIn(diagram: JsonObject): MotionGraph {
  const nodes: MotionGraph['nodes'] = [];
  const edges: MotionGraph['edges'] = [];
  for (const { role, element, path } of lookElements(diagram)) {
    const index = path.at(-1);
    if (role === 'node' && typeof element.id === 'string') nodes.push({ key: element.id, box: { x: 0, y: 0, width: 0, height: 0 } });
    else if ((role === 'edge' || role === 'relation') && typeof index === 'number') edges.push({ index, both: false, ...(typeof element.from === 'string' ? { from: element.from } : {}), ...(typeof element.to === 'string' ? { to: element.to } : {}) });
  }
  return { nodes, edges, width: 0, height: 0 };
}

function edgeIndexes(diagram: JsonObject, pieces: PieceIndex, from: string, to: string): number[] {
  const found = pieces.edge(from, to);
  if (!found) return [];
  if (found.message !== undefined) return messagesIn(diagram).flatMap(({ element }, i) => (element.from === found.element.from && element.to === found.element.to ? [i] : []));
  const index = found.path.at(-1);
  return typeof index === 'number' ? [index] : [];
}

export interface Round {
  preset: MotionPreset;
  durationMs?: number;
  steps: readonly AnimateStep[];
  /** Where each step is in the diagram. */
  pathOf: (step: number) => Path;
  /** Those of a tap show nothing by themselves, so the boxes do not count. */
  isTap?: boolean;
}

export function roundIssues(round: Round, diagram: JsonObject, definitions: SceneOwnDefinitions, pieces: PieceIndex): LookIssue[] {
  const { preset, durationMs, steps, pathOf } = round;
  const { motions, transitions } = definitions;
  const count = steps.reduce((sum, { actions }) => sum + countActions(actions), 0);
  if (count === 0 || count > ACTIONS_MAX || preset === 'pulse') return [];
  const crowded = steps
    .flatMap(({ actions = [] }, i) => (actionsMs(actions, motions, transitions) === 0 ? [] : [crowdedAt(tripsOf(actions, 0, [...pathOf(i), 'actions'], motions, transitions))]))
    .find((path) => path !== undefined);
  const screen = [...(crowded ? issueAt(crowded, sceneTexts().tooManyOnScreen(PACKETS_ON_SCREEN_MAX)) : []), ...repeatIssues(round, definitions, pieces)];
  const tooLong = sceneTexts().roundTooLong(SCENE_MAX_MS / 1000);
  if (durationMs !== undefined) return [...screen, ...(durationMs > SCENE_MAX_MS ? issueAt(['animate', 'durationMs'], tooLong) : [])];
  let total = 0;
  const lengths = round.isTap
    ? steps.map((step) => stepMs(step, motions, transitions))
    : draftSteps(steps, motions, preset, graphIn(diagram), (from, to) => edgeIndexes(diagram, pieces, from, to), undefined, transitions).map(({ naturalMs }) => naturalMs);
  const over = lengths.findIndex((ms) => (total += ms) > SCENE_MAX_MS);
  // After the steps of the file, `build` shows by itself what none of them names.
  return [...screen, ...(over < 0 ? [] : issueAt(pathOf(Math.min(over, steps.length - 1)), tooLong))];
}
