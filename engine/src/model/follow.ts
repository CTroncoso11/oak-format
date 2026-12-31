import { formatOf } from './look/definitions.js';
import { FORMAT_DATA, FORMAT_SIX } from './look/rules.js';
import { isObject, type Json, type JsonObject } from './model.js';
import { objects, str, strings } from './parts/common.js';
import { produce } from './path.js';
import type { ActionEdge } from './scene/data.js';
import { nextOf, withNext } from './scene/edit.js';
import { pieceIndex } from './scene/targets.js';

/* What names a piece follows it when its name changes. The shared documents of the server use this, so nothing here may load code that draws. */

/** The ends of a free arrow that can be tied to a piece. */
export const TIED_ENDS = ['from', 'to'] as const;

export const stepsOf = (doc: JsonObject): JsonObject[] => (isObject(doc.animate) ? objects(doc.animate.steps) : []);

/** Writes the steps back; without steps the automatic order returns, and an `animate` left empty goes away. */
export function withSteps(doc: JsonObject, steps: readonly JsonObject[]): JsonObject {
  return produce(doc, (d) => {
    const { steps: _old, ...rest } = isObject(d.animate) ? d.animate : {};
    const animate: JsonObject = steps.length > 0 ? { ...rest, steps: [...steps] } : rest;
    if (Object.keys(animate).length > 0) d.animate = animate;
    else delete d.animate;
  });
}

/** What an edit did to what an action names: its name now, or undefined when it is gone. */
export interface Follow {
  piece: (id: string) => string | undefined;
  edge: (ends: ActionEdge) => ActionEdge | undefined;
  path: (ids: readonly string[]) => readonly string[] | undefined;
}

export const same = (a: Json | readonly Json[] | undefined, b: Json | readonly Json[] | undefined): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

/** The same object when its ends did not change. */
export function followEnds(named: JsonObject, edge: Follow['edge']): JsonObject | undefined {
  const ends = { from: str(named.from), to: str(named.to) };
  const now = edge(ends);
  return now === ends ? named : now;
}

function followTarget(target: Json, follow: Follow): Json | undefined {
  return typeof target === 'string' ? follow.piece(target) : isObject(target) ? followEnds(target, follow.edge) : target;
}

/** The field of an action that names pieces. */
const NAMING: Readonly<Record<string, string>> = { send: 'path', camera: 'to' };

/** The action with the names of now, or undefined when nothing that it names is left. */
function followAction(action: JsonObject, follow: Follow): JsonObject | undefined {
  const key = (typeof action.do === 'string' && Object.hasOwn(NAMING, action.do) ? NAMING[action.do] : undefined) ?? 'on';
  const named = action[key];
  if (named === undefined) return action;
  if (key === 'path') {
    const path = follow.path(strings(named));
    return path && (same(path, named) ? action : { ...action, path: [...path] });
  }
  const now = Array.isArray(named) ? named.flatMap((target) => followTarget(target, follow) ?? []) : followTarget(named, follow);
  if (now === undefined || (Array.isArray(now) && now.length === 0)) return undefined;
  return same(now, named) ? action : { ...action, [key]: now };
}

/** An action that goes leaves in its place what was under it. */
export const mapActions = (actions: readonly JsonObject[], change: (action: JsonObject) => JsonObject | undefined): JsonObject[] =>
  actions.flatMap((action) => {
    const under = nextOf(action);
    const then = mapActions(under, change);
    const now = change(action);
    if (!now) return then;
    return [then.length === under.length && then.every((next, i) => next === under[i]) ? now : withNext(now, then)];
  });

export const followActions = (actions: readonly JsonObject[], follow: Follow): JsonObject[] => mapActions(actions, (action) => followAction(action, follow));

/** A call that goes leaves in its place the ones that it made. */
export const followCalls = (calls: readonly JsonObject[], edge: Follow['edge']): JsonObject[] =>
  calls.flatMap((call) => {
    const under = followCalls(objects(call.calls), edge);
    const now = followEnds(call, edge);
    if (!now) return under;
    const { calls, ...rest } = call;
    const ends = { from: str(now.from), to: str(now.to) };
    if (objects(calls).length === 0) return [{ ...call, ...ends }];
    return [under.length > 0 ? { ...call, ...ends, calls: under } : { ...rest, ...ends }];
  });

/** What follows the pieces of a diagram: `steps` changes a list of steps, or gives it back when it has nothing to say of it. */
interface Followers {
  steps: (steps: JsonObject[], owner: 'animate' | 'scenario', id: string) => JsonObject[];
  tap: (tap: JsonObject) => JsonObject | undefined;
  trace: (trace: JsonObject) => JsonObject | undefined;
  /** The name now of the piece where a datum of a scenario is seen; without it, the places stay as they are. */
  piece?: Follow['piece'];
}

/** The places of the data of a scenario. One that lost its piece goes away, and its datum stays without a place. */
function followSeen(scenario: JsonObject, piece: Follow['piece']): JsonObject {
  const { seen, ...rest } = scenario;
  if (!isObject(seen)) return scenario;
  const places = Object.entries(seen).flatMap(([name, place]): [string, Json][] => {
    if (!isObject(place) || typeof place.on !== 'string') return [[name, place]];
    const on = piece(place.on);
    return on === undefined ? [] : [[name, on === place.on ? place : { ...place, on }]];
  });
  if (places.length === 0) return Object.keys(seen).length === 0 ? scenario : rest;
  return { ...scenario, seen: Object.fromEntries(places) };
}

/** The diagram with its steps, scenarios, taps and traces changed; the same object when none of them does. */
export function followGroups(doc: JsonObject, { steps, tap, trace, piece = (id) => id }: Followers): JsonObject {
  const old = stepsOf(doc);
  const now = steps(old, 'animate', '');
  const lists = {
    scenarios: (item: JsonObject) => {
      const placed = followSeen(item, piece);
      return Array.isArray(placed.steps) ? { ...placed, steps: steps(objects(placed.steps), 'scenario', str(placed.id)) } : placed;
    },
    taps: tap,
    traces: trace,
  };
  const next = same(now, old) ? { ...doc } : { ...withSteps(doc, now) };
  for (const key of ['scenarios', 'taps', 'traces'] as const) {
    if (!Array.isArray(doc[key])) continue;
    const list = doc[key].flatMap((item) => (isObject(item) ? (lists[key](item) ?? []) : [item]));
    if (same(list, doc[key])) continue;
    if (list.length > 0) next[key] = list;
    else delete next[key];
  }
  return same(next, doc) ? doc : next;
}

export const isEndpoint = (path: readonly (string | number)[] | undefined): boolean => path?.includes('endpoints') ?? false;

/** The new name of what `from` named, and of the rows of a renamed box: `api.crear` goes with `api`. */
function swapper(doc: JsonObject, from: string, to: string): (id: string) => string {
  const pieces = pieceIndex(doc, FORMAT_DATA);
  const hasPorts = formatOf(doc) >= FORMAT_SIX;
  return (id) => {
    if (id === from) return to;
    if (!id.startsWith(`${from}.`) || pieces.piece(id)) return id;
    const moved = `${to}${id.slice(from.length)}`;
    return isEndpoint(pieces.piece(moved)?.path) || (hasPorts && pieces.piece(to)) ? moved : id;
  };
}

/** The connections of an architecture that go to a row name it with its box. */
function renameEnds(doc: JsonObject, swap: (id: string) => string): JsonObject {
  if (doc.type !== 'architecture' || !Array.isArray(doc.edges)) return doc;
  const edges = doc.edges.map((e) => (isObject(e) && typeof e.from === 'string' && typeof e.to === 'string' ? { ...e, from: swap(e.from), to: swap(e.to) } : e));
  return same(edges, doc.edges) ? doc : { ...doc, edges };
}

/** The rows of the heat map say which box they paint. A name that would repeat a key stays. */
export function renameHeat(doc: JsonObject, swap: (id: string) => string): JsonObject {
  const { heat, datasets } = doc;
  if (!isObject(heat) || !isObject(datasets) || typeof heat.data !== 'string' || !Object.hasOwn(datasets, heat.data)) return doc;
  const name = heat.data;
  const set = datasets[name];
  if (!isObject(set) || !Array.isArray(set.rows)) return doc;
  const at = objects(set.columns).findIndex((column) => column.name === heat.on);
  if (at < 0) return doc;
  const taken = new Set(at === 0 ? set.rows.map((row) => (Array.isArray(row) ? row[0] : undefined)) : []);
  const cell = (value: Json): Json => (typeof value === 'string' && !taken.has(swap(value)) ? swap(value) : value);
  const rows = set.rows.map((row) => (Array.isArray(row) ? row.map((value, i) => (i === at ? cell(value) : value)) : row));
  if (same(rows, set.rows)) return doc;
  return { ...doc, datasets: Object.fromEntries(Object.entries(datasets).map(([key, value]) => [key, key === name ? { ...set, rows } : value])) };
}

/** Steps, scenarios, taps, traces, the ends in the rows of a box and the heat map follow a renamed element. */
export function renameInSteps(doc: JsonObject, from: string, to: string): JsonObject {
  const swap = swapper(doc, from, to);
  const follow: Follow = { piece: swap, edge: (ends) => ({ from: swap(ends.from), to: swap(ends.to) }), path: (ids) => ids.map(swap) };
  const actionsNow = (s: JsonObject): JsonObject => (s.actions === undefined ? {} : { actions: followActions(objects(s.actions), follow) });
  return followGroups(renameHeat(renameEnds(doc, swap), swap), {
    piece: swap,
    steps: (steps) =>
      steps.map((s): JsonObject => ({
        ...s,
        ...(s.ids === undefined ? {} : { ids: strings(s.ids).map(swap) }),
        ...(Array.isArray(s.edges) ? { edges: objects(s.edges).map((e) => followEnds(e, follow.edge) ?? e) } : {}),
        ...actionsNow(s),
      })),
    tap: (tap) => ({ ...tap, ...(typeof tap.on === 'string' ? { on: swap(tap.on) } : {}), ...actionsNow(tap) }),
    trace: (trace) => (Array.isArray(trace.calls) ? { ...trace, calls: followCalls(objects(trace.calls), follow.edge) } : trace),
  });
}

/** Ties follow a renamed element. */
function retargetTies(doc: JsonObject, from: string, to: string): JsonObject {
  if (!objects(doc.shapes).some((s) => TIED_ENDS.some((end) => s[end] === from))) return doc;
  return produce(doc, (d) => {
    for (const s of objects(d.shapes)) for (const end of TIED_ENDS) if (s[end] === from) s[end] = to;
  });
}

/** Comments, tied arrows and animation steps follow a renamed element. */
export function retargetRefs(source: JsonObject, from: string, to: string): JsonObject {
  if (from === to) return source;
  const doc = renameInSteps(retargetTies(source, from, to), from, to);
  if (!objects(doc.comments).some((c) => c.on === from)) return doc;
  return produce(doc, (d) => {
    for (const c of objects(d.comments)) if (c.on === from) c.on = to;
  });
}
