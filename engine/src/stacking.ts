/**
 * Layer order shared by the editor, the renderer and the MCP `order` tool. Free of Node-only imports on purpose:
 * the web bundle imports it as a value.
 */

export const STACK_COMMANDS = ['front', 'back', 'forward', 'backward'] as const;
export type StackCommand = (typeof STACK_COMMANDS)[number];

/** One box of the shared stack (nodes and free shapes), listed from the back to the front as it is painted. */
export interface StackEntry {
  id: string;
  z: number;
}

const goesBack = (command: StackCommand): boolean => command === 'back' || command === 'backward';
const oneStep = (command: StackCommand): boolean => command === 'forward' || command === 'backward';

/**
 * New paint order after the command, as mxGraph.cellsOrdered does it among siblings: to front and to back move the
 * selection to the end keeping its relative order; forward and backward move each one step, and a selected box never
 * passes another selected one that moved before it.
 */
export function reorder(order: readonly string[], selected: ReadonlySet<string>, command: StackCommand): string[] {
  const list = [...order];
  const picked = order.filter((id) => selected.has(id));
  const back = goesBack(command);
  const step = oneStep(command);
  let bound: number | undefined;
  for (let j = 0; j < picked.length; j++) {
    const id = picked[back ? j : picked.length - 1 - j];
    if (id === undefined) continue;
    const index = list.indexOf(id);
    let at = index;
    if (back) {
      const low = bound ?? 0;
      at = step ? Math.min(index, Math.max(low, index - 1)) : low;
      bound = at + 1;
    } else {
      const high = bound ?? list.length - 1;
      at = step ? Math.max(index, Math.min(high, index + 1)) : high;
      bound = at - 1;
    }
    at = Math.max(0, Math.min(at, list.length - 1));
    if (at !== index) {
      list.splice(index, 1);
      list.splice(at, 0, id);
    }
  }
  return list;
}

/** Compacts the z values (zero stays zero, order and ties stay) once their span is far wider than the stack. */
function compact(z: Map<string, number>, size: number): void {
  const values = [...z.values()];
  if (Math.max(...values) - Math.min(...values) <= 2 * size) return;
  const negatives = [...new Set(values.filter((v) => v < 0))].sort((a, b) => b - a);
  const positives = [...new Set(values.filter((v) => v > 0))].sort((a, b) => a - b);
  const rank = new Map<number, number>([[0, 0]]);
  negatives.forEach((v, i) => rank.set(v, -(i + 1)));
  positives.forEach((v, i) => rank.set(v, i + 1));
  for (const [id, v] of z) z.set(id, rank.get(v) ?? v);
}

/**
 * The z values to write so that painting by (z, old order) gives the order after `command`; empty when nothing moves.
 * Only boxes that would end up on the wrong side get a new value, one step past their neighbour, so ties never decide.
 */
export function stackChanges(entries: readonly StackEntry[], selected: ReadonlySet<string>, command: StackCommand): Map<string, number> {
  const order = entries.map((e) => e.id);
  const next = reorder(order, selected, command);
  if (next.every((id, i) => id === order[i])) return new Map();
  const before = new Map(entries.map((e) => [e.id, e.z]));
  const at = new Map(order.map((id, i) => [id, i]));
  const z = new Map(before);
  const touched = new Set<string>();
  const up = !goesBack(command);
  const sweep = up ? next : [...next].reverse();
  let prev: string | undefined;
  for (const id of sweep) {
    const pz = prev === undefined ? undefined : z.get(prev);
    const cz = z.get(id);
    if (prev !== undefined && pz !== undefined && cz !== undefined) {
      const tied = cz === pz && !touched.has(prev) && !touched.has(id);
      const own = (at.get(id) ?? 0) - (at.get(prev) ?? 0);
      const keeps = up ? cz > pz || (tied && own > 0) : cz < pz || (tied && own < 0);
      if (!keeps) {
        z.set(id, up ? pz + 1 : pz - 1);
        touched.add(id);
      }
    }
    prev = id;
  }
  compact(z, entries.length);
  const changes = new Map<string, number>();
  for (const [id, v] of z) if (v !== before.get(id)) changes.set(id, v);
  return changes;
}

type Plain = Readonly<Record<string, unknown>>;

const isPlain = (v: unknown): v is Plain => typeof v === 'object' && v !== null && !Array.isArray(v);
const listOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const idsOf = (v: unknown): string[] => listOf(v).flatMap((item) => (isPlain(item) && typeof item.id === 'string' ? [item.id] : []));

export const zOf = (obj: { readonly z?: unknown } | undefined): number => (typeof obj?.z === 'number' ? obj.z : 0);

/** `z` of every element that declares one, by id (nodes, entities, classes, states, free shapes). */
export function declaredZ(spec: unknown): Map<string, number> {
  const out = new Map<string, number>();
  const visit = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(visit);
    if (!isPlain(v)) return;
    if (typeof v.id === 'string' && typeof v.z === 'number' && v.z !== 0) out.set(v.id, v.z);
    for (const [key, child] of Object.entries(v)) if (key !== 'comments' && key !== 'positions') visit(child);
  };
  visit(spec);
  return out;
}

const leafStates = (states: unknown): string[] =>
  listOf(states).flatMap((s) => {
    if (!isPlain(s) || typeof s.id !== 'string') return [];
    return listOf(s.states).length > 0 ? leafStates(s.states) : [s.id];
  });

const zoneNodes = (zone: unknown): string[] => (isPlain(zone) ? [...idsOf(zone.nodes), ...listOf(zone.zones).flatMap(zoneNodes)] : []);

const BOX_IDS: Readonly<Record<string, (spec: Plain) => string[]>> = {
  flow: (spec) => idsOf(spec.nodes),
  architecture: (spec) => [...idsOf(spec.nodes), ...listOf(spec.zones).flatMap(zoneNodes)],
  state: (spec) => leafStates(spec.states),
  er: (spec) => idsOf(spec.entities),
  class: (spec) => idsOf(spec.classes),
};

export const hasBoxes = (type: string): boolean => type in BOX_IDS;

/** Stack member before sorting: `z` is its declared value, the order of the list breaks ties. */
export interface Stacked {
  z: number;
}

/** Stable sort by `z`, from the back to the front; the caller lists nodes in spec order and then shapes. */
export const sortByZ = <T extends Stacked>(items: readonly T[]): T[] =>
  items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => a.item.z - b.item.z || a.index - b.index)
    .map((e) => e.item);

/** Ids of the stackable elements (nodes, entities, classes, leaf states and free shapes) from the back to the front, as the renderer paints them. */
export function paintOrder(spec: unknown): string[] {
  if (!isPlain(spec)) return [];
  const z = declaredZ(spec);
  const boxes = typeof spec.type === 'string' ? (BOX_IDS[spec.type]?.(spec) ?? []) : [];
  const ids = [...boxes, ...idsOf(spec.shapes)];
  return sortByZ(ids.map((id) => ({ id, z: z.get(id) ?? 0 }))).map((e) => e.id);
}

/** The entries as painted once `changes` are written: by z, equal z in the previous order. */
export const stackedOrder = (entries: readonly StackEntry[], changes: ReadonlyMap<string, number>): string[] =>
  sortByZ(entries.map((e) => ({ id: e.id, z: changes.get(e.id) ?? e.z }))).map((e) => e.id);

/** Entries of `paintOrder` with their declared z. */
export function stackEntriesOf(spec: unknown): StackEntry[] {
  const z = declaredZ(spec);
  return paintOrder(spec).map((id) => ({ id, z: z.get(id) ?? 0 }));
}
