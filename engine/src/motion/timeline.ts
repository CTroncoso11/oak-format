import { LABELLED_STEP_MS, STEP_MS } from '../model/limits.js';
import { addTo } from './lists.js';
import { MARCH_MS, periodMs, slowestPaceMs } from './pace.js';
import { autoSequence, type MotionStep } from './sequence.js';
import type { AnimateSpec, AnimateStep, MotionEdge, MotionGraph, MotionPreset, Timeline, TimelineStep } from './types.js';

export const MOTION_TIMING = {
  stepMs: STEP_MS,
  labelledStepMs: LABELLED_STEP_MS,
  revealMs: 320,
  drawMs: 480,
  glideMs: 400,
  /** One `oak-march` period in theme.css: the pulse loop is a whole number of them. */
  marchMs: MARCH_MS,
  pulseMs: 1800,
  dim: 0.25,
  /** A line is thin: as dim as a node, it could not be seen in a small drawing. */
  dimLine: 0.55,
  ease: 'cubic-bezier(.215,.61,.355,1)',
} as const;

interface DraftStep extends MotionStep {
  label?: string;
  holdMs?: number;
}

const endsKey = (from: string | undefined, to: string | undefined): string => JSON.stringify([from, to]);

/** The edges that a step lists: those of that direction, else the opposite ones. */
function edgeMatcher(edges: readonly MotionEdge[]): (wanted: NonNullable<AnimateStep['edges']>) => number[] {
  const byEnds = new Map<string, number[]>();
  for (const { index, from, to } of edges) addTo(byEnds, endsKey(from, to), index);
  return (wanted) => [...new Set(wanted.flatMap(({ from, to }) => byEnds.get(endsKey(from, to)) ?? byEnds.get(endsKey(to, from)) ?? []))];
}

/** Told which nodes appear, gives the edges whose two ends are now shown, each one once and in the order of the graph. */
function edgeJoiner(edges: readonly MotionEdge[]): { show: (key: string) => void; take: () => number[] } {
  const touching = new Map<string, number[]>();
  edges.forEach(({ from, to }, at) => {
    for (const key of new Set([from, to])) if (key !== undefined) addTo(touching, key, at);
  });
  const shown = new Set<string>();
  const isShown = (key: string | undefined): boolean => key !== undefined && shown.has(key);
  let joined: number[] = [];
  return {
    show(key) {
      if (shown.has(key)) return;
      shown.add(key);
      for (const at of touching.get(key) ?? []) if (isShown(edges[at]?.from) && isShown(edges[at]?.to)) joined.push(at);
    },
    take() {
      const taken = joined.sort((a, b) => a - b).flatMap((at) => edges[at]?.index ?? []);
      joined = [];
      return taken;
    },
  };
}

/** The spec's steps; without listed edges a step takes the unplaced edges whose both ends are shown. `rest` appends what no step named. */
function explicitSteps(graph: MotionGraph, steps: AnimateStep[], rest: boolean): DraftStep[] {
  const known = new Map(graph.nodes.flatMap((n) => [...(n.path === undefined ? [] : [[n.path, n.key] as const]), [n.key, n.key] as const]));
  const listed = edgeMatcher(graph.edges);
  const joiner = edgeJoiner(graph.edges);
  const shown = new Set<string>();
  const placed = new Set<number>();
  const out: DraftStep[] = steps.map((s) => {
    const nodes = [...new Set((s.ids ?? []).flatMap((id) => known.get(id) ?? []))];
    for (const id of nodes) {
      shown.add(id);
      joiner.show(id);
    }
    const edges = s.edges ? listed(s.edges) : joiner.take().filter((i) => !placed.has(i));
    for (const i of edges) placed.add(i);
    return { nodes, edges, ...(s.label ? { label: s.label } : {}), ...(s.holdMs ? { holdMs: s.holdMs } : {}) };
  });
  if (rest) {
    const nodes = graph.nodes.map((n) => n.key).filter((k) => !shown.has(k));
    const edges = graph.edges.map((e) => e.index).filter((i) => !placed.has(i));
    if (nodes.length > 0 || edges.length > 0) out.push({ nodes, edges });
  }
  return out;
}

/** Whole march periods, and enough of them for the slowest movement an edge asks for. */
function pulseTotal(durationMs: number | undefined, graph: MotionGraph): number {
  const period = MOTION_TIMING.marchMs;
  const slowest = Math.max(slowestPaceMs(graph.paces ?? []), ...(graph.moving ?? []).map(periodMs));
  return Math.max(1, Math.round((durationMs ?? MOTION_TIMING.pulseMs) / period), Math.ceil(slowest / period)) * period;
}

/** Edge indexes in step order, then any edge no step holds. */
function edgeOrder(graph: MotionGraph, drafts: MotionStep[]): number[] {
  const order = new Set(drafts.flatMap((d) => d.edges));
  for (const e of graph.edges) order.add(e.index);
  return [...order];
}

/** Lengths with the same proportions that add up to `totalMs`: the last one takes what is left, but none is under 1 ms. */
function scaleHolds(holds: readonly number[], totalMs: number): number[] {
  const sum = holds.reduce((a, b) => a + b, 0);
  let left = totalMs;
  return holds.map((hold, i) => {
    const share = Math.max(1, i === holds.length - 1 ? left : Math.round((hold * totalMs) / sum));
    left -= share;
    return share;
  });
}

/** The one timeline every output plays: explicit steps win, else the automatic order. */
export function buildTimeline(graph: MotionGraph, spec: AnimateSpec | undefined, preset: MotionPreset): Timeline {
  const loop = spec?.loop ?? true;
  if (graph.nodes.length === 0 && graph.edges.length === 0) return { preset, steps: [], totalMs: preset === 'pulse' ? pulseTotal(spec?.durationMs, graph) : 0, loop };
  const drafts: DraftStep[] = spec?.steps?.length ? explicitSteps(graph, spec.steps, preset === 'build') : autoSequence(graph);
  if (preset === 'pulse') {
    const totalMs = pulseTotal(spec?.durationMs, graph);
    const all = { nodes: graph.nodes.map((n) => n.key), edges: edgeOrder(graph, drafts), startMs: 0, holdMs: totalMs };
    return { preset, loop, totalMs, steps: [all] };
  }
  const written = drafts.map((d) => d.holdMs ?? (d.label ? MOTION_TIMING.labelledStepMs : MOTION_TIMING.stepMs));
  const holds = spec?.durationMs === undefined ? written : scaleHolds(written, spec.durationMs);
  let totalMs = 0;
  const steps = drafts.map(({ nodes, edges, label }, i): TimelineStep => {
    const holdMs = holds[i] ?? 0;
    const startMs = totalMs;
    totalMs += holdMs;
    return { nodes, edges, ...(label ? { label } : {}), startMs, holdMs };
  });
  return { preset, steps, totalMs, loop };
}
