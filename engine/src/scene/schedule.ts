import { MOTION, frameLoop } from '../motion-encode/loop.js';
import { SCENE_MAX_MS } from '../model/limits.js';
import type { Action } from '../model/scene/data.js';
import type { ActionPath } from '../model/scene/walk.js';
import { pacesOf } from '../motion/graph.js';
import { freeLoopMs } from '../motion/own.js';
import { FLOW_MS, MARCH_MS, PACE, fitPeriod, periodMs } from '../motion/pace.js';
import { buildTimeline } from '../motion/timeline.js';
import type { MotionEdge, MotionGraph, MotionPreset } from '../motion/types.js';
import { draftSteps } from './draft-steps.js';
import type { PieceFinder } from './find.js';
import { actionMs, overMsOf, sendEveryMs } from './timing.js';
import type { SceneInput, SceneStep } from './types.js';

/* When each step and each action happens. */

/** An action in its place of the round. */
export interface TimedAction {
  action: Action;
  step: number;
  path: ActionPath;
  /** When its `delay` starts, when it does, and when what is under it can start. */
  startMs: number;
  beginMs: number;
  endMs: number;
  /** One repetition of it. */
  overMs: number;
  everyMs: number;
}

export interface Schedule {
  preset: MotionPreset;
  steps: SceneStep[];
  /** In the order of the file. */
  actions: TimedAction[];
  totalMs: number;
  loop: boolean;
}

function graphOf({ pieces, frame }: SceneInput): MotionGraph {
  return {
    nodes: pieces.flatMap(({ ref, role, box }) => (ref.in !== 'edge' && role === 'node' ? [{ key: ref.id, box }] : [])),
    edges: pieces.flatMap(({ ref, from, to }) => (ref.in === 'edge' ? [{ index: ref.index, both: false, ...(from === undefined ? {} : { from }), ...(to === undefined ? {} : { to }) }] : [])),
    width: frame.width,
    height: frame.height,
  };
}

/** The actions of a step with their times from its start, before the round is stretched. */
function placeActions(
  actions: readonly Action[],
  step: number,
  startMs: number,
  motions: SceneInput['definitions']['motions'],
  transitions: SceneInput['definitions']['transitions'],
  at: ActionPath = [],
): TimedAction[] {
  return actions.flatMap((action, i) => {
    const path = [...at, i];
    const endMs = startMs + actionMs(action, motions, transitions);
    const placed: TimedAction = {
      action,
      step,
      path,
      startMs,
      beginMs: startMs + (action.delayMs ?? 0),
      endMs,
      overMs: overMsOf(action, motions, transitions),
      everyMs: action.do === 'send' ? sendEveryMs(action) : 0,
    };
    return [placed, ...placeActions(action.then ?? [], step, endMs, motions, transitions, path)];
  });
}

const FRAME_MS = 1000 / MOTION.fps;
/** Until where the written times are waited for before a longer round is tried: a GIF or a video that lasts more than each of these has fewer frames per second. */
const MEET_MS = [20_000, 40_000, SCENE_MAX_MS] as const;
/** The part of a time that can change and nobody sees it. */
const UNSEEN = 0.02;

/** Whether a round is a whole number of the frames that its files have. */
const isWhole = (totalMs: number): boolean => Number.isInteger((frameLoop(totalMs, { scene: true }).fps * totalMs) / 1000);

/**
 * The first round, from `fromMs` and by whole steps, in which every written time fits a whole number of times as it is, to the
 * millisecond; else the first one where nobody sees the change. When even the longest one has none, the one that changes them the least.
 */
function meetingMs(written: readonly number[], fromMs: number, stepMs: number): number {
  const changeOf = (ms: number, totalMs: number): number => Math.abs(fitPeriod(ms, totalMs) - ms);
  const lastMs = Math.max(SCENE_MAX_MS, ...written);
  const rounds = Array.from({ length: Math.ceil(Math.max(0, lastMs - fromMs) / stepMs) + 1 }, (_, i) => fromMs + i * stepMs)
    .filter(isWhole)
    .map((totalMs) => ({ totalMs, isKept: written.every((ms) => changeOf(ms, totalMs) <= 1), change: Math.max(0, ...written.map((ms) => changeOf(ms, totalMs) / ms)) }));
  const seen = MEET_MS.map((untilMs) => rounds.filter(({ totalMs }) => totalMs <= untilMs)).find((near) => near.some(({ isKept, change }) => isKept || change <= UNSEEN)) ?? rounds;
  const least = Math.max(UNSEEN, Math.min(...seen.map(({ change }) => change)));
  return (seen.find(({ isKept }) => isKept) ?? seen.find(({ change }) => change <= least))?.totalMs ?? fromMs;
}

/** `isWritten`: the length of the round is the one of the file, and only the slowest of what never stops makes it longer. */
const roundOf = (endless: readonly number[], fromMs: number, stepMs: number, isWritten: boolean): number =>
  isWritten ? Math.max(fromMs, Math.ceil(Math.max(0, ...endless) / stepMs) * stepMs) : meetingMs(endless, fromMs, stepMs);

/** The connections where the dashes of always can run: the others are still, or have a movement of their own. */
function plainEdges({ edges }: MotionGraph, pieces: SceneInput['pieces']): MotionEdge[] {
  const busy = new Set(pieces.flatMap(({ ref, motion, carry, line }) => (ref.in === 'edge' && (motion !== undefined || (carry !== undefined && line)) ? [ref.index] : [])));
  return edges.filter(({ index, own, still }) => !own && !still && !busy.has(index));
}

/** The round of what moves without steps. The dashes of always keep their pace, so they go in it whole; in a written length they fit as the rest. */
function freeMs(graph: MotionGraph, { preset, animate }: SceneInput, endless: readonly number[], plain: readonly MotionEdge[]): number {
  const moving = graph.moving ?? [];
  if (animate.durationMs !== undefined) return roundOf([...endless, ...moving.map(periodMs)], animate.durationMs, FRAME_MS, true);
  const hasDashes = preset === undefined && (plain.length > 0 || graph.dashes === true);
  return roundOf(endless, freeLoopMs(moving), hasDashes ? FLOW_MS * Math.max(1, ...pacesOf(plain).map((speed) => PACE[speed])) : FRAME_MS, false);
}

/** `endless`: the written times of what never stops. The steps keep theirs, and their round is never shorter than the longest of these. */
export function scheduleOf(input: SceneInput, finder: PieceFinder, endless: readonly number[]): Schedule {
  const { animate, definitions, preset } = input;
  const drawn = input.graph ?? graphOf(input);
  const plain = plainEdges(drawn, input.pieces);
  const graph: MotionGraph = { ...drawn, paces: pacesOf(plain) };
  const loop = animate.loop ?? true;
  const isFree = preset === undefined || (preset === 'scene' && (animate.steps ?? []).length === 0);
  if (isFree) return { preset: 'scene', steps: [], actions: [], totalMs: freeMs(graph, input, endless, plain), loop };
  if (preset === 'pulse') {
    const { steps, totalMs: pulseMs } = buildTimeline(graph, animate, preset);
    const totalMs = roundOf(endless, pulseMs, MARCH_MS, animate.durationMs !== undefined);
    return { preset, steps: steps.map((step) => ({ ...step, holdMs: totalMs, actions: [] })), actions: [], totalMs, loop };
  }
  const edgesOf = (from: string, to: string): number[] => finder.edges(from, to).flatMap(({ piece: { ref } }) => (ref.in === 'edge' ? [ref.index] : []));
  const drafts = draftSteps(animate.steps ?? [], definitions.motions, preset, graph, edgesOf, definitions.packets, definitions.transitions);
  const naturalMs = drafts.reduce((sum, { naturalMs: ms }) => sum + ms, 0);
  const scale = naturalMs > 0 ? (animate.durationMs ?? naturalMs) / naturalMs : 1;
  const steps: SceneStep[] = [];
  const actions: TimedAction[] = [];
  let gone = 0;
  drafts.forEach(({ nodes, edges, label, actions: written, naturalMs: ms, waitMs }, i) => {
    const startMs = Math.round(gone * scale);
    const holdMs = Math.round((gone + ms) * scale) - startMs;
    gone += ms;
    const stretch = ms > 0 ? holdMs / ms : 1;
    const placed = placeActions(written, i, waitMs, definitions.motions, definitions.transitions).map((timed) => ({
      ...timed,
      startMs: startMs + timed.startMs * stretch,
      beginMs: startMs + timed.beginMs * stretch,
      endMs: startMs + timed.endMs * stretch,
      overMs: timed.overMs * stretch,
      everyMs: timed.everyMs * stretch,
    }));
    actions.push(...placed);
    steps.push({ nodes, edges, ...(label === undefined ? {} : { label }), startMs, holdMs, actions: placed.map(({ path, action, startMs: from, endMs }) => ({ path, kind: action.do, startMs: from, endMs })) });
  });
  const last = steps.at(-1);
  const playedMs = last ? last.startMs + last.holdMs : 0;
  const totalMs = Math.max(playedMs, 1, ...endless.map(Math.ceil));
  if (last) last.holdMs += totalMs - playedMs;
  return { preset, steps, actions, totalMs, loop };
}

export const isTooLong = ({ totalMs, actions }: Schedule): boolean => actions.length > 0 && totalMs > SCENE_MAX_MS;
