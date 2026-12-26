import type { Action, ActionTarget } from '../model/scene/data.js';
import { walkActions } from '../model/scene/walk.js';
import { MOTION_TIMING, buildTimeline } from '../motion/timeline.js';
import type { AnimateStep, MotionGraph, MotionPreset, TimelineStep } from '../motion/types.js';
import { stepMs } from './timing.js';
import type { SceneInput } from './types.js';

/* The steps before their round is stretched. The check of a file counts with this, so nothing here loads what draws. */

/** The number of the connection between two boxes. */
type EdgeOf = (from: string, to: string) => number | undefined;

/** The boxes and the connections that an action names, so they are seen when it happens. */
function named(actions: readonly Action[] | undefined, edgeOf: EdgeOf): { ids: string[]; edges: number[] } {
  const ids: string[] = [];
  const edges: number[] = [];
  const addEdge = (from: string, to: string): void => {
    ids.push(from, to);
    const index = edgeOf(from, to);
    if (index !== undefined) edges.push(index);
  };
  const add = (target: ActionTarget): void => {
    if (typeof target === 'string') ids.push(target);
    else addEdge(target.from, target.to);
  };
  for (const { action } of walkActions(actions)) {
    if (action.do === 'send') action.path.slice(1).forEach((to, i) => addEdge(action.path[i] ?? to, to));
    else if (action.do === 'play' || action.do === 'set') add(action.on);
    else action.on.forEach(add);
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
export function draftSteps(written: readonly AnimateStep[], motions: SceneInput['definitions']['motions'], preset: MotionPreset, graph: MotionGraph, edgeOf: EdgeOf): Draft[] {
  const used = written.map(({ actions }) => named(actions, edgeOf));
  const steps = written.map((step, i): AnimateStep => ({ ...step, ids: [...(step.ids ?? []), ...(used[i]?.ids ?? [])] }));
  const shown = new Set<string | number>();
  return buildTimeline(graph, { steps }, preset).steps.map(({ nodes, edges: listed, label, holdMs }, i) => {
    const step = written[i];
    const edges = [...new Set([...listed, ...(used[i]?.edges ?? [])])];
    const things = [...nodes, ...edges];
    const appears = things.some((thing) => !shown.has(thing));
    for (const thing of things) shown.add(thing);
    const actions = step?.actions ?? [];
    const waitMs = preset === 'build' && appears && actions.length > 0 ? MOTION_TIMING.drawMs : 0;
    return { nodes, edges, ...(label === undefined ? {} : { label }), actions, waitMs, naturalMs: step ? stepMs(step, motions) + waitMs : holdMs };
  });
}
