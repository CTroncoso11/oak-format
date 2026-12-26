import type { MotionGraph } from './types.js';

export interface MotionStep {
  nodes: string[];
  edges: number[];
}

/** A binary heap of numbers: `pop` gives the smallest one. */
function minHeap(): { push: (value: number) => void; pop: () => number | undefined } {
  const heap: number[] = [];
  const at = (i: number): number => heap[i] ?? Infinity;
  return {
    push(value) {
      let i = heap.length;
      for (let up = (i - 1) >> 1; i > 0 && at(up) > value; up = (i - 1) >> 1) {
        heap[i] = at(up);
        i = up;
      }
      heap[i] = value;
    },
    pop() {
      const top = heap[0];
      const last = heap.pop();
      if (last === undefined || heap.length === 0) return top;
      let i = 0;
      for (;;) {
        let child = 2 * i + 1;
        if (at(child + 1) < at(child)) child += 1;
        if (at(child) >= last) break;
        heap[i] = at(child);
        i = child;
      }
      heap[i] = last;
      return top;
    },
  };
}

/** Node keys in the order in which the automatic animation shows them. */
export function topoOrder(graph: MotionGraph): string[] {
  // From here a node is its rank, its place in reading order: the smallest rank goes first.
  const ranked = [...graph.nodes].sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x);
  const rankOf = new Map(ranked.map((node, rank) => [node.key, rank]));
  const waits = ranked.map(() => 0);
  const next = ranked.map((): number[] => []);
  for (const { from, to } of graph.edges) {
    const source = from === undefined ? undefined : rankOf.get(from);
    const target = to === undefined ? undefined : rankOf.get(to);
    if (source === undefined || target === undefined || source === target) continue;
    next[source]?.push(target);
    waits[target] = (waits[target] ?? 0) + 1;
  }

  const free = minHeap();
  waits.forEach((count, rank) => {
    if (count === 0) free.push(rank);
  });
  const placed = new Set<number>();
  let first = 0;
  const order: string[] = [];
  while (order.length < ranked.length) {
    let rank = free.pop();
    if (rank === undefined) {
      // A cycle: all that remain wait for others.
      while (placed.has(first)) first += 1;
      rank = first;
    }
    const node = ranked[rank];
    if (!node) break;
    placed.add(rank);
    order.push(node.key);
    for (const target of next[rank] ?? []) {
      const left = (waits[target] ?? 0) - 1;
      waits[target] = left;
      if (left === 0 && !placed.has(target)) free.push(target);
    }
  }
  return order;
}

/** The steps of the automatic animation. */
export function autoSequence(graph: MotionGraph): MotionStep[] {
  const steps: MotionStep[] = topoOrder(graph).map((key) => ({ nodes: [key], edges: [] }));
  if (steps.length === 0 && graph.edges.length > 0) steps.push({ nodes: [], edges: [] });
  const stepOf = new Map(steps.flatMap((step, i) => step.nodes.map((key) => [key, i] as const)));
  const placeOf = (key: string | undefined): number => (key === undefined ? undefined : stepOf.get(key)) ?? -1;
  // -1, an edge with no known end, is the last step for `at`.
  for (const { index, from, to } of graph.edges) steps.at(Math.max(placeOf(from), placeOf(to)))?.edges.push(index);
  return steps;
}
