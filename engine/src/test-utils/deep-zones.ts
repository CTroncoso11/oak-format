import type { LayoutItem } from '../render/graph.js';

/** Zones enough, one inside the other, to end the stack of the module. */
export const DEEP_ZONES = 3_000;

export function deepZones(levels: number): LayoutItem[] {
  let item: LayoutItem = { kind: 'leaf', id: 'leaf', width: 10, height: 10 };
  for (let n = 0; n < levels; n++) item = { kind: 'group', id: `z${n}`, padTop: 1, children: [item] };
  return [item];
}
