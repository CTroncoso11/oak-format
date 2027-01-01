import type { Edge } from '../types.js';

/** The most lines that enter each piece, or that leave it: they usually share one side. */
export function fansOf(edges: readonly Pick<Edge, 'from' | 'to'>[]): (id: string) => number {
  const entering = new Map<string, number>();
  const leaving = new Map<string, number>();
  for (const { from, to } of edges) {
    leaving.set(from, (leaving.get(from) ?? 0) + 1);
    entering.set(to, (entering.get(to) ?? 0) + 1);
  }
  return (id) => Math.max(entering.get(id) ?? 0, leaving.get(id) ?? 0);
}

/** What the corners take, what an arrowhead and its gap take, and the most that a circle grows. */
const CORNERS = 6;
const APIECE = 11;
const MOST = 72;

/** The side of a start or an end where `fan` arrowheads fit apart. */
export const circleRoom = (fan: number): number => (fan < 2 ? 0 : Math.min(MOST, CORNERS + fan * APIECE));
