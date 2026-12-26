import type { Way } from './line.js';
import type { ScenePoint } from './types.js';

/** Where a packet is when it has done `part` of its way. A curve that goes past the end goes on straight, under the box. */
export function placeAt(way: Way, part: number): ScenePoint {
  const found = way.findIndex(({ at }) => at >= part);
  const next = found < 0 ? way.length - 1 : Math.max(1, found);
  const [a, b] = [way[next - 1], way[next]];
  if (!a || !b) return way[0] ?? { x: 0, y: 0 };
  const share = b.at > a.at ? (part - a.at) / (b.at - a.at) : 1;
  return { x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share };
}
