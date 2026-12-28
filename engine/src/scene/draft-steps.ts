import type { Action, ActionTarget } from '../model/scene/data.js';
import { walkActions } from '../model/scene/walk.js';
import { MOTION_TIMING, buildTimeline } from '../motion/timeline.js';
import type { AnimateStep, MotionGraph, MotionPreset, TimelineStep } from '../motion/types.js';
import { cardsMs, stepMs } from './timing.js';
import type { SceneInput } from './types.js';

/* The steps before their round is stretched. The check of a file counts with this, so nothing here loads what draws. */

/** The numbers of the connections between two boxes; in a sequence, those of all their messages in order. */
type EdgesOf = (from: string, to: string) => readonly number[];

/** The boxes and the connections that an action names, so they are seen when it happens. */
function named(actions: readonly Action[] | undefined, edgesOf: EdgesOf, sent: Map<string, number>): { ids: string[]; edges: number[] } {
  const ids: string[] = [];
  const edges: number[] = [];
  const addEdge = (from: string, to: string, turn = 0): void => {
    ids.push(from, to);
    const found = edgesOf(from, to);
    const index = found[turn % found.length];
    if (index !== undefined) edges.push(index);
  };
  /* Each journey between two ends takes the next message, as the packets do. */
  const travel = (from: string, to: string): void => {
    const key = JSON.stringify([from, to]);
    const before = sent.get(key) ?? 0;
    sent.set(key, before + 1);
    addEdge(from, to, before);
  };
  const add = (target: ActionTarget): void => {
    if (typeof target === 'string') ids.push(target);
    else addEdge(target.from, target.to);
  };
  for (const { action } of walkActions(actions)) {
    if (action.do === 'send') action.path.slice(1).forEach((to, i) => travel(action.path[i] ?? to, to));
    else if (action.do === 'show' || action.do === 'hide') action.on.forEach(add);
    else if (action.do === 'camera') ids.push(...(action.to === undefined ? [] : [action.to]));
    else if (action.do === 'play' || action.do === 'set' || action.do === 'count' || action.do === 'write') add(action.on);
  }
  return { ids, edges };
}

interface Draft extends Pick<TimelineStep, 'nodes' | 'edges' | 'label'> {
  actions: readonly Action[];
  naturalMs: number;
  /** What its actions wait for the pieces that appear with it. */
  waitMs: number;
}

/** What each step shows and how long it lasts by itself. The check of a round and its drawing count with this same function. */
export function draftSteps(
  written: readonly AnimateStep[],
  motions: SceneInput['definitions']['motions'],
  preset: MotionPreset,
  graph: MotionGraph,
  edgesOf: EdgesOf,
  packets?: SceneInput['definitions']['packets'],
  transitions?: SceneInput['definitions']['transitions'],
): Draft[] {
  const sent = new Map<string, number>();
  const used = written.map(({ actions }) => named(actions, edgesOf, sent));
  /* A message of a sequence is drawn as a part of its own, which has to be seen with its line. */
  const messages = new Map(graph.nodes.flatMap(({ key, message }) => (message === undefined ? [] : [[message, key] as const])));
  const steps = written.map((step, i): AnimateStep => ({ ...step, ids: [...(step.ids ?? []), ...(used[i]?.ids ?? []), ...(used[i]?.edges.flatMap((index) => messages.get(index) ?? []) ?? [])] }));
  const shown = new Set<string | number>();
  return buildTimeline(graph, { steps }, preset).steps.map(({ nodes, edges: listed, label, holdMs }, i) => {
    const step = written[i];
    const edges = [...new Set([...listed, ...(used[i]?.edges ?? [])])];
    const things = [...nodes, ...edges];
    const appears = things.some((thing) => !shown.has(thing));
    for (const thing of things) shown.add(thing);
    const actions = step?.actions ?? [];
    const waitMs = preset === 'build' && appears && actions.length > 0 ? MOTION_TIMING.drawMs : 0;
    return { nodes, edges, ...(label === undefined ? {} : { label }), actions, waitMs, naturalMs: step ? Math.max(stepMs(step, motions, transitions), cardsMs(actions, motions, packets, transitions)) + waitMs : holdMs };
  });
}
