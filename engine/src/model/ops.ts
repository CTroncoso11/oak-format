import { endWith } from './data/endpoint-names.js';
import { modelTexts } from '../i18n/model.js';
import { DIAGRAM_TYPES } from './diagram-types.js';
import { GRAPHS, isGraphKind, type GraphDescriptor } from './graph.js';
import { ID_PATTERN, takeId } from './ids.js';
import { applyPatch, put } from './path.js';
import { removeShapes, shapesOf } from './shapes.js';
import type { Definitions } from '../specs/look.js';
import { placedSize } from '../size/node.js';
import { nearSpot, sidesFor, snap, turnedRoom, unionBox } from './edit/placement.js';
import {
  isObject,
  NO_SELECTION,
  type AlignMode,
  type Box,
  type Container,
  type FileKind,
  type Json,
  type JsonObject,
  type PaletteItem,
  type Patch,
  type Point,
  type Selection,
  type VisualKind,
} from './model.js';
import { jsonList } from './read-json.js';

/* Pure, immutable operations over a parsed spec document. Each returns a NEW object; the input is never mutated. */

interface NodeHit {
  node: JsonObject;
  list: Json[];
  zone: JsonObject | undefined;
}

interface ZoneHit {
  zone: JsonObject;
  parent: JsonObject | undefined;
  list: Json[];
}


const FALLBACK_OFFSET = 24;

const isDiagramType = (v: Json | undefined): v is (typeof DIAGRAM_TYPES)[number] => DIAGRAM_TYPES.some((t) => t === v);
const strings = (v: Json | undefined): string[] => jsonList(v).filter((s): s is string => typeof s === 'string');
const objects = (v: Json | undefined): JsonObject[] => jsonList(v).filter(isObject);
const idOf = (o: JsonObject): string | undefined => (typeof o.id === 'string' ? o.id : undefined);
const jsonPoint = (x: number, y: number): JsonObject => ({ x: Math.round(x) + 0, y: Math.round(y) + 0 });
const asPoint = (v: Json | undefined): Point | undefined =>
  isObject(v) && typeof v.x === 'number' && typeof v.y === 'number' ? { x: v.x, y: v.y } : undefined;

/** Documents without a known graph type fall back to the architecture shape (nodes + nested zones + edges). */
function graphOf(doc: JsonObject): GraphDescriptor {
  return GRAPHS[graphKind(doc) ?? 'architecture'];
}

/** When nodes and containers share a key (composite states), an item with children is a container, not a node. */
const isZoneIn = (g: GraphDescriptor, o: JsonObject): boolean => g.zones !== undefined && (g.zones !== g.nodes || jsonList(o[g.zones]).length > 0);
const isNodeIn = (g: GraphDescriptor, o: JsonObject): boolean => g.zones !== g.nodes || !isZoneIn(g, o);
const nodesOf = (g: GraphDescriptor, list: Json | undefined): JsonObject[] => objects(list).filter((o) => isNodeIn(g, o));
const isEmptyZone = (g: GraphDescriptor, z: JsonObject): boolean => jsonList(z[g.nodes]).length === 0 && (g.zones === undefined || jsonList(z[g.zones]).length === 0);

function produce(doc: JsonObject, fn: (draft: JsonObject) => void): JsonObject {
  const draft = structuredClone(doc);
  fn(draft);
  return draft;
}

function walkZones(g: GraphDescriptor, owner: JsonObject, parent: JsonObject | undefined, fn: (zone: JsonObject, parent: JsonObject | undefined) => void): void {
  if (g.zones === undefined) return;
  for (const z of objects(owner[g.zones])) {
    if (!isZoneIn(g, z)) continue;
    fn(z, parent);
    walkZones(g, z, z, fn);
  }
}

function nodeLists(g: GraphDescriptor, obj: JsonObject): { list: Json[]; zone: JsonObject | undefined }[] {
  const out: { list: Json[]; zone: JsonObject | undefined }[] = [{ list: jsonList(obj[g.nodes]), zone: undefined }];
  walkZones(g, obj, undefined, (zone) => out.push({ list: jsonList(zone[g.nodes]), zone }));
  return out;
}

function locateNode(obj: JsonObject, id: string): NodeHit | undefined {
  const g = graphOf(obj);
  for (const { list, zone } of nodeLists(g, obj)) {
    const node = list.find((n): n is JsonObject => isObject(n) && n.id === id && isNodeIn(g, n));
    if (node) return { node, list, zone };
  }
  return undefined;
}

function locateZone(obj: JsonObject, id: string): ZoneHit | undefined {
  const g = graphOf(obj);
  if (g.container === 'group') {
    const zone = groupZones(g, obj).find((z) => z.id === id);
    return zone && g.members ? { zone, parent: undefined, list: jsonList(obj[g.members.key]) } : undefined;
  }
  const key = g.zones;
  if (key === undefined) return undefined;
  let hit: ZoneHit | undefined;
  walkZones(g, obj, undefined, (zone, parent) => {
    if (!hit && zone.id === id) hit = { zone, parent, list: jsonList((parent ?? obj)[key]) };
  });
  return hit;
}

const idsOf = (list: readonly JsonObject[]): string[] => list.flatMap((n) => idOf(n) ?? []);

function zoneIds(obj: JsonObject, onlyEmpty: boolean): string[] {
  const g = graphOf(obj);
  const out: string[] = idsOf(groupZones(g, obj).filter((z) => !onlyEmpty || groupNodes(g, z).length === 0));
  walkZones(g, obj, undefined, (z) => {
    const id = idOf(z);
    if (id !== undefined && (!onlyEmpty || isEmptyZone(g, z))) out.push(id);
  });
  return out;
}

const memberGroups = (g: GraphDescriptor, obj: JsonObject): JsonObject[] => (g.members ? objects(obj[g.members.key]) : []);
/** Member groups drawn as zones (class namespaces); they hold node ids, never node objects. */
const groupZones = (g: GraphDescriptor, obj: JsonObject): JsonObject[] => (g.container === 'group' ? memberGroups(g, obj) : []);
const groupNodes = (g: GraphDescriptor, z: JsonObject): string[] => (g.members ? strings(z[g.members.ids]) : []);

function allIds(obj: JsonObject): Set<string> {
  return new Set([...nodeIds(obj), ...zoneIds(obj, false), ...idsOf(memberGroups(graphOf(obj), obj)), ...idsOf(shapesOf(obj))]);
}

/** Node ids inside a container (recursively) plus the ids of its nested containers. */
function zoneContents(g: GraphDescriptor, z: JsonObject): { nodes: string[]; zones: string[]; empty: string[] } {
  const own = idOf(z);
  if (g.container === 'group') {
    const nodes = groupNodes(g, z);
    return { nodes, zones: [], empty: own !== undefined && nodes.length === 0 ? [own] : [] };
  }
  const nodes = idsOf(nodesOf(g, z[g.nodes]));
  const zones: string[] = [];
  const empty: string[] = [];
  if (own !== undefined && isEmptyZone(g, z)) empty.push(own);
  walkZones(g, z, z, (c) => {
    nodes.push(...idsOf(nodesOf(g, c[g.nodes])));
    const id = idOf(c);
    if (id === undefined) return;
    zones.push(id);
    if (isEmptyZone(g, c)) empty.push(id);
  });
  return { nodes, zones, empty };
}

function memberGroupOf(obj: JsonObject, id: string): JsonObject | undefined {
  const g = graphOf(obj);
  const ids = g.members?.ids;
  return ids === undefined ? undefined : memberGroups(g, obj).find((l) => jsonList(l[ids]).includes(id));
}

const laneOf = (obj: JsonObject, id: string): JsonObject | undefined => (graphOf(obj).container === 'lane' ? memberGroupOf(obj, id) : undefined);

/** Canvas ids of attached boxes (state notes) that exist in this document. */
function attachedIds(obj: JsonObject): string[] {
  const g = graphOf(obj);
  const a = g.attached;
  if (!a) return [];
  return nodeLists(g, obj).flatMap(({ list }) =>
    objects(list).flatMap((o) => {
      const id = idOf(o);
      return id !== undefined && typeof o[a.field] === 'string' && o[a.field] !== '' ? [`${id}${a.suffix}`] : [];
    }),
  );
}

const withAttached = (obj: JsonObject, ids: readonly string[]): string[] => {
  const suffix = graphOf(obj).attached?.suffix;
  return suffix === undefined ? [...ids] : ids.flatMap((id) => [id, `${id}${suffix}`]);
};

function pinInto(obj: JsonObject, boxes: Record<string, Box>): JsonObject {
  const pos: JsonObject = isObject(obj.positions) ? obj.positions : {};
  obj.positions = pos;
  for (const id of placedIds(obj)) {
    const b = Object.hasOwn(boxes, id) ? boxes[id] : undefined;
    if (b && !(Object.hasOwn(pos, id) && isObject(pos[id]))) put(pos, id, jsonPoint(b.x, b.y));
  }
  return pos;
}

/** Layout boxes (and, defensively, node objects) with `locked: true` keep their place: no drag, nudge, align or auto-layout. */
export function isLocked(doc: JsonObject, id: string): boolean {
  const pos = isObject(doc.positions) ? doc.positions[id] : undefined;
  return (isObject(pos) && pos.locked === true) || findNode(doc, id)?.locked === true;
}

export const unlocked = (doc: JsonObject, ids: readonly string[]): string[] => ids.filter((id) => !isLocked(doc, id));

/** Writes a rounded position, keeping the entry's `locked` flag (schema: `{ x, y, locked?: boolean }`). */
function setPos(pos: JsonObject, id: string, x: number, y: number): void {
  const old = pos[id];
  const next = jsonPoint(x, y);
  if (isObject(old) && typeof old.locked === 'boolean') next.locked = old.locked;
  put(pos, id, next);
}

function tidyPositions(obj: JsonObject): void {
  if (isObject(obj.positions) && Object.keys(obj.positions).length === 0) delete obj.positions;
}

function withPins(doc: JsonObject, boxes: Record<string, Box>, fn: (draft: JsonObject, pos: JsonObject) => void): JsonObject {
  return produce(doc, (d) => {
    fn(d, pinInto(d, boxes));
    tidyPositions(d);
  });
}

function dropIds(obj: JsonObject, ids: string[]): void {
  const pos = obj.positions;
  if (!isObject(pos)) return;
  for (const id of ids) delete pos[id];
  tidyPositions(obj);
}

function patchFound(doc: JsonObject, find: (d: JsonObject) => JsonObject | undefined, patch: Patch): JsonObject {
  if (!find(doc)) return doc;
  return produce(doc, (d) => {
    const o = find(d);
    if (o) applyPatch(o, patch);
  });
}

function movePosition(obj: JsonObject, from: string, to: string): void {
  const pos = obj.positions;
  const p = isObject(pos) && Object.hasOwn(pos, from) ? pos[from] : undefined;
  if (isObject(pos) && p !== undefined) {
    put(pos, to, p);
    delete pos[from];
  }
}

/** `endWith`, but the id of a box can have a dot: such an end is that box, and not a row or a port of another one. */
function ownEnds(obj: JsonObject, nameOf: (box: string) => string | undefined): (end: Json | undefined) => string | undefined {
  const ids = allIds(obj);
  return (end) => (typeof end === 'string' && ids.has(end) ? nameOf(end) : endWith(end, nameOf));
}

function renameRefs(obj: JsonObject, from: string, to: string): void {
  const g = graphOf(obj);
  const nameOf = ownEnds(obj, (id) => (id === from ? to : undefined));
  for (const e of objects(obj[g.edges])) {
    for (const end of ['from', 'to'] as const) {
      const name = nameOf(e[end]);
      if (name !== undefined) e[end] = name;
    }
  }
  const ids = g.members?.ids;
  if (ids !== undefined) for (const l of memberGroups(g, obj)) if (Array.isArray(l[ids])) l[ids] = jsonList(l[ids]).map((n) => (n === from ? to : n));
  movePosition(obj, from, to);
  if (g.attached) movePosition(obj, `${from}${g.attached.suffix}`, `${to}${g.attached.suffix}`);
}

/** Drops edges and group memberships that reference any of `ids`, and their positions. */
function forgetIds(obj: JsonObject, ids: string[]): void {
  const g = graphOf(obj);
  const gone = new Set(ids);
  const hits = (v: Json | undefined): boolean => typeof v === 'string' && gone.has(v);
  const goneEnd = ownEnds(obj, (id) => (gone.has(id) ? id : undefined));
  if (Array.isArray(obj[g.edges])) obj[g.edges] = jsonList(obj[g.edges]).filter((e) => !isObject(e) || (goneEnd(e.from) === undefined && goneEnd(e.to) === undefined));
  const key = g.members?.ids;
  if (key !== undefined) for (const l of memberGroups(g, obj)) if (Array.isArray(l[key])) l[key] = jsonList(l[key]).filter((n) => !hits(n));
  dropIds(obj, withAttached(obj, ids));
}

/** Deleting an attached box (a state note) clears its owner's field; deleting a node removes it with its references. */
function removeNodes(obj: JsonObject, ids: string[]): void {
  const field = graphOf(obj).attached?.field;
  for (const id of ids) {
    const owner = attachedOwner(obj, id);
    const node = owner === undefined ? undefined : (findNode(obj, owner) ?? findZone(obj, owner));
    if (node && field !== undefined) delete node[field];
    const f = locateNode(obj, id);
    if (f) f.list.splice(f.list.indexOf(f.node), 1);
  }
  forgetIds(obj, ids);
}

function removeZone(obj: JsonObject, id: string): void {
  const g = graphOf(obj);
  const f = locateZone(obj, id);
  if (!f) return;
  if (g.zoneRemoval === 'hoist') return hoistZone(obj, id);
  f.list.splice(f.list.indexOf(f.zone), 1);
  const { nodes, zones } = zoneContents(g, f.zone);
  forgetIds(obj, [id, ...nodes, ...zones]);
}

/** Takes the zone away and hands what it holds to the one around it. */
function hoistZone(obj: JsonObject, id: string): void {
  const g = graphOf(obj);
  const f = locateZone(obj, id);
  if (!f) return;
  f.list.splice(f.list.indexOf(f.zone), 1);
  if (g.container === 'group') {
    if (f.list.length === 0 && g.members) delete obj[g.members.key];
    dropIds(obj, [id]);
    return;
  }
  const owner = f.parent ?? obj;
  const nodes = jsonList(f.zone[g.nodes]);
  if (nodes.length > 0) owner[g.nodes] = [...jsonList(owner[g.nodes]), ...nodes];
  if (g.zones !== undefined && g.zones !== g.nodes) {
    const zones = jsonList(f.zone[g.zones]);
    if (zones.length > 0) owner[g.zones] = [...jsonList(owner[g.zones]), ...zones];
  }
  dropIds(obj, [id]);
}

function removeLane(obj: JsonObject, id: string): void {
  const lane = findLane(obj, id);
  if (!lane) return;
  const rest = jsonList(obj.lanes).filter((l) => l !== lane);
  const first = rest.find(isObject);
  if (first) {
    obj.lanes = rest;
    first.nodes = [...jsonList(first.nodes), ...jsonList(lane.nodes)];
  } else delete obj.lanes;
}

function zoneOwner(obj: JsonObject, target: Container): JsonObject {
  return target.kind === 'zone' ? (locateZone(obj, target.id)?.zone ?? obj) : obj;
}

function alignTarget(mode: AlignMode, ref: number, b: Box): number {
  switch (mode) {
    case 'left':
    case 'top':
      return snap(ref);
    case 'center':
      return snap(ref - b.w / 2);
    case 'middle':
      return snap(ref - b.h / 2);
    case 'right':
      return Math.round(snap(ref) - b.w);
    case 'bottom':
      return Math.round(snap(ref) - b.h);
  }
}

function alignRef(mode: AlignMode, boxes: Box[]): number {
  const mean = (vals: number[]): number => vals.reduce((s, v) => s + v, 0) / vals.length;
  switch (mode) {
    case 'left':
      return Math.min(...boxes.map((b) => b.x));
    case 'top':
      return Math.min(...boxes.map((b) => b.y));
    case 'right':
      return Math.max(...boxes.map((b) => b.x + b.w));
    case 'bottom':
      return Math.max(...boxes.map((b) => b.y + b.h));
    case 'center':
      return mean(boxes.map((b) => b.x + b.w / 2));
    case 'middle':
      return mean(boxes.map((b) => b.y + b.h / 2));
  }
}

export function parseDoc(text: string): JsonObject | undefined {
  try {
    const parsed: unknown = JSON.parse(text);
    return isObject(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

export function serialize(doc: JsonObject): string {
  return JSON.stringify(doc, null, 2) + '\n';
}

export function docKind(doc: JsonObject): FileKind | undefined {
  return isDiagramType(doc.type) ? doc.type : undefined;
}

/** Every id that has a canvas box and may hold a position: nodes, attached boxes (state notes) and empty zones. */
export function placedIds(doc: JsonObject): string[] {
  return [...nodeIds(doc), ...attachedIds(doc), ...zoneIds(doc, true)];
}

/** The node an attached canvas box (e.g. `pagado__note`) belongs to, or undefined for any other id. */
export function attachedOwner(doc: JsonObject, id: string): string | undefined {
  const suffix = graphOf(doc).attached?.suffix;
  if (suffix === undefined || !id.endsWith(suffix) || !attachedIds(doc).includes(id)) return undefined;
  return id.slice(0, -suffix.length);
}

export function graphKind(doc: JsonObject): VisualKind | undefined {
  const kind = docKind(doc);
  return isGraphKind(kind) ? kind : undefined;
}

export function nodeIds(doc: JsonObject): string[] {
  const g = graphOf(doc);
  return nodeLists(g, doc).flatMap(({ list }) => idsOf(nodesOf(g, list)));
}

/** Everything an edge may point at: nodes, plus composite states (which are states too). */
export function edgeEnds(doc: JsonObject): string[] {
  const g = graphOf(doc);
  return g.zones === g.nodes ? [...nodeIds(doc), ...zoneIds(doc, false)] : nodeIds(doc);
}

export function findNode(doc: JsonObject, id: string): JsonObject | undefined {
  return locateNode(doc, id)?.node;
}

export function findZone(doc: JsonObject, id: string): JsonObject | undefined {
  return locateZone(doc, id)?.zone;
}

/** Node ids and nested container ids inside a container, recursively. */
export function zoneMembers(doc: JsonObject, id: string): { nodes: string[]; zones: string[] } | undefined {
  const hit = locateZone(doc, id);
  if (!hit) return undefined;
  const { nodes, zones } = zoneContents(graphOf(doc), hit.zone);
  return { nodes, zones };
}

export function findLane(doc: JsonObject, id: string): JsonObject | undefined {
  return objects(doc.lanes).find((l) => l.id === id);
}

export function edgeAt(doc: JsonObject, index: number): JsonObject | undefined {
  const e = jsonList(doc[graphOf(doc).edges])[index];
  return isObject(e) ? e : undefined;
}

export function containerOf(doc: JsonObject, nodeId: string): Container {
  const lane = laneOf(doc, nodeId);
  const laneId = lane && idOf(lane);
  if (laneId !== undefined) return { kind: 'lane', id: laneId };
  const zone = graphOf(doc).container === 'group' ? memberGroupOf(doc, nodeId) : locateNode(doc, nodeId)?.zone;
  const zoneId = zone && idOf(zone);
  return zoneId !== undefined ? { kind: 'zone', id: zoneId } : { kind: 'root' };
}

/** Every id in use (nodes, containers, groups, shapes): reserve new ones from it with takeId. */
export const takenIds = (doc: JsonObject): Set<string> => allIds(doc);

/** The edge objects of the document (edges, relations or transitions). */
export const edgeObjects = (doc: JsonObject): JsonObject[] => objects(doc[graphOf(doc).edges]);

export function uniqueId(doc: JsonObject, base: string): string {
  return takeId(base, allIds(doc), graphOf(doc).idSep);
}

/** Returns an error message when `next` cannot replace `current`, or undefined when the rename is valid (or a no-op). */
export function idError(doc: JsonObject, current: string, next: string): string | undefined {
  const id = next.trim();
  if (id === current) return undefined;
  if (!ID_PATTERN.test(id)) return modelTexts().ids.invalid;
  return allIds(doc).has(id) ? modelTexts().ids.taken(id) : undefined;
}

/** Writes the current canvas box corner for every node (and empty arch zone) that has no manual position yet. */
export function pinAll(doc: JsonObject, boxes: Record<string, Box>): JsonObject {
  return withPins(doc, boxes, () => undefined);
}

/**
 * Ids whose position `next` sets to something else than `doc` holds, or than the pin of the box the canvas shows when
 * `doc` holds none: the boxes an edit really moves, not the ones it only pins where they already are.
 */
export function movedIds(doc: JsonObject, next: JsonObject, boxes: Record<string, Box>): string[] {
  const pinned = pinAll(doc, boxes).positions;
  const before = isObject(pinned) ? pinned : {};
  const after = isObject(next.positions) ? next.positions : {};
  return Object.keys(after).filter((id) => JSON.stringify(after[id]) !== JSON.stringify(before[id]));
}

/** Auto-layout: forgets every manual position except locked ones. */
export function dropPositions(doc: JsonObject): JsonObject {
  if (!('positions' in doc)) return doc;
  const pos = isObject(doc.positions) ? doc.positions : {};
  const kept = Object.entries(pos).filter(([, p]) => isObject(p) && p.locked === true);
  if (kept.length === Object.keys(pos).length && kept.length > 0) return doc;
  return produce(doc, (d) => {
    if (kept.length > 0) d.positions = Object.fromEntries(kept);
    else delete d.positions;
  });
}

/** Sets absolute (rounded) positions; pin the rest first with pinAll so unmoved nodes keep their place. */
export function moveNodes(doc: JsonObject, to: Record<string, Point>): JsonObject {
  const free = unlocked(doc, Object.keys(to));
  if (free.length === 0) return doc;
  return withPins(doc, {}, (d, pos) => {
    const known = new Set(placedIds(d));
    for (const id of free) {
      const p = to[id];
      if (p && known.has(id)) setPos(pos, id, p.x, p.y);
    }
  });
}

export function moveZone(doc: JsonObject, zoneId: string, delta: Point, boxes: Record<string, Box>): JsonObject {
  if (!locateZone(doc, zoneId)) return doc;
  return withPins(doc, boxes, (d, pos) => {
    const z = locateZone(d, zoneId);
    if (!z) return;
    const { nodes, empty } = zoneContents(graphOf(d), z.zone);
    for (const id of unlocked(d, [...nodes, ...empty])) {
      const q = asPoint(pos[id]);
      if (q) setPos(pos, id, q.x + delta.x, q.y + delta.y);
    }
  });
}

function regroup(doc: JsonObject, nodeId: string, target: Container): JsonObject {
  const key = graphOf(doc).members?.ids;
  if (key === undefined || target.kind === 'lane' || !nodeIds(doc).includes(nodeId)) return doc;
  const from = memberGroupOf(doc, nodeId);
  const to = target.kind === 'zone' ? findZone(doc, target.id) : undefined;
  if ((target.kind === 'zone' && !to) || from === to) return doc;
  return produce(doc, (d) => {
    const src = memberGroupOf(d, nodeId);
    if (src) src[key] = jsonList(src[key]).filter((n) => n !== nodeId);
    const dst = target.kind === 'zone' ? findZone(d, target.id) : undefined;
    if (dst) dst[key] = [...jsonList(dst[key]), nodeId];
  });
}

/**
 * Flow: moves lane membership (target must be a lane; other targets are ignored, as in the vanilla editor).
 * Architecture / state: moves the node object into the target zone (composite) or the root. A zone left empty needs a pinAll afterwards to keep its place.
 * Class: the id moves to the target namespace's list, or leaves its namespace for the root.
 * ER: no containers, nothing moves.
 */
export function reparent(doc: JsonObject, nodeId: string, target: Container): JsonObject {
  const g = graphOf(doc);
  if (g.container === 'none') return doc;
  if (g.container === 'group') return regroup(doc, nodeId, target);
  if (g.container === 'lane') {
    if (target.kind !== 'lane' || !nodeIds(doc).includes(nodeId)) return doc;
    const lane = findLane(doc, target.id);
    if (!lane || laneOf(doc, nodeId) === lane) return doc;
    return produce(doc, (d) => {
      const from = laneOf(d, nodeId);
      if (from) from.nodes = jsonList(from.nodes).filter((n) => n !== nodeId);
      const to = findLane(d, target.id);
      if (to) to.nodes = [...jsonList(to.nodes), nodeId];
    });
  }
  if (target.kind === 'lane') return doc;
  const dest = target.kind === 'zone' ? locateZone(doc, target.id) : undefined;
  const hit = locateNode(doc, nodeId);
  if (!hit || (target.kind === 'zone' && !dest) || hit.zone === dest?.zone) return doc;
  return produce(doc, (d) => {
    const f = locateNode(d, nodeId);
    if (!f) return;
    f.list.splice(f.list.indexOf(f.node), 1);
    const owner = zoneOwner(d, target);
    owner[g.nodes] = [...jsonList(owner[g.nodes]), f.node];
  });
}

/** The containers around a zone, from the outermost to the zone itself; none for the root. */
function chainOf(doc: JsonObject, zone: JsonObject | undefined): string[] {
  const chain: string[] = [];
  for (let id = zone && idOf(zone); id !== undefined; ) {
    chain.unshift(id);
    const parent: JsonObject | undefined = locateZone(doc, id)?.parent;
    id = parent && idOf(parent);
  }
  return chain;
}

/** The zone that holds another one; the root for an outermost zone. */
export function zoneContainer(doc: JsonObject, zoneId: string): Container {
  const parent = locateZone(doc, zoneId)?.parent;
  const id = parent && idOf(parent);
  return id === undefined ? { kind: 'root' } : { kind: 'zone', id };
}

/** Takes a zone, with all that it holds, into another one or out to the root; never into itself. Only where zones nest. */
export function reparentZone(doc: JsonObject, zoneId: string, target: Container): JsonObject {
  const g = graphOf(doc);
  const key = g.zones;
  const hit = locateZone(doc, zoneId);
  if (g.container !== 'zone' || key === undefined || !hit || target.kind === 'lane') return doc;
  const dest = target.kind === 'zone' ? locateZone(doc, target.id) : undefined;
  if ((target.kind === 'zone' && !dest) || hit.parent === dest?.zone || chainOf(doc, dest?.zone).includes(zoneId)) return doc;
  return produce(doc, (d) => {
    const f = locateZone(d, zoneId);
    if (!f) return;
    // The owner first: a composite state with nothing left in it is not found as a container.
    const owner = zoneOwner(d, target);
    f.list.splice(f.list.indexOf(f.zone), 1);
    owner[key] = [...jsonList(owner[key]), f.zone];
  });
}

/** The outermost of some boxes and zones: what is inside a zone that is also there goes with it. */
function outermostOf(doc: JsonObject, { nodes, zones }: { nodes: readonly string[]; zones: readonly string[] }): { nodes: string[]; zones: string[] } {
  const inside = zones.flatMap((id) => zoneMembers(doc, id) ?? []);
  const isFree = (id: string, key: 'nodes' | 'zones'): boolean => !inside.some((held) => held[key].includes(id));
  return {
    nodes: [...new Set(nodes)].filter((id) => isFree(id, 'nodes') && nodeIds(doc).includes(id)),
    zones: [...new Set(zones)].filter((id) => isFree(id, 'zones') && locateZone(doc, id) !== undefined),
  };
}

/**
 * Puts a new container around some boxes and zones, in the innermost one that holds them all: a zone, a composite state, a namespace
 * or a lane. Without `id` nothing changed: nothing to put in it, or a diagram that does not nest that.
 */
export function wrapInZone(doc: JsonObject, chosen: { nodes: readonly string[]; zones: readonly string[] }): { doc: JsonObject; id: string | undefined } {
  const g = graphOf(doc);
  const { nodes, zones } = outermostOf(doc, chosen);
  if (g.container === 'none' || nodes.length + zones.length === 0 || (g.container !== 'zone' && zones.length > 0)) return { doc, id: undefined };
  const { graph, names } = modelTexts();
  const title = g.container === 'lane' ? graph.newLane : g.container === 'group' ? graph.newGroup : g.zones === g.nodes ? names.compositeState : graph.newZone;
  const id = takeId(title, allIds(doc), g.idSep);
  const { members } = g;
  if (members) {
    const next = produce(doc, (d) => {
      for (const group of memberGroups(g, d)) if (Array.isArray(group[members.ids])) group[members.ids] = jsonList(group[members.ids]).filter((n) => typeof n !== 'string' || !nodes.includes(n));
      d[members.key] = [...jsonList(d[members.key]), { id, title, [members.ids]: nodes }];
    });
    return { doc: next, id };
  }
  const key = g.zones;
  if (key === undefined) return { doc, id: undefined };
  const chains = [...nodes.map((n) => chainOf(doc, locateNode(doc, n)?.zone)), ...zones.map((z) => chainOf(doc, locateZone(doc, z)?.parent))];
  const common = (chains[0] ?? []).filter((one, i) => chains.every((chain) => chain[i] === one)).at(-1);
  const next = produce(doc, (d) => {
    // Found before anything goes out: a composite state with nothing left in it is not found as a container.
    const owner = zoneOwner(d, common === undefined ? { kind: 'root' } : { kind: 'zone', id: common });
    const hits = [...nodes.flatMap((n) => { const f = locateNode(d, n); return f ? [{ obj: f.node, list: f.list, isZone: false }] : []; }), ...zones.flatMap((z) => { const f = locateZone(d, z); return f ? [{ obj: f.zone, list: f.list, isZone: true }] : []; })];
    for (const { obj, list } of hits) list.splice(list.indexOf(obj), 1);
    const held = (isZone: boolean): JsonObject[] => hits.flatMap((hit) => (hit.isZone === isZone ? [hit.obj] : []));
    const made: JsonObject = key === g.nodes ? { id, label: title, [key]: [...held(false), ...held(true)] } : { id, title, [g.nodes]: held(false), ...(zones.length > 0 ? { [key]: held(true) } : {}) };
    owner[key] = [...jsonList(owner[key]), made];
  });
  return { doc: next, id };
}

/** Takes a container away and leaves what it holds where it was: in the container around it, in the first lane left, or loose. */
export function unwrapZone(doc: JsonObject, id: string): JsonObject {
  if (findLane(doc, id)) return produce(doc, (d) => removeLane(d, id));
  if (!locateZone(doc, id)) return doc;
  return produce(doc, (d) => {
    const note = withAttached(d, [id]);
    if (graphOf(d).zoneRemoval === 'cascade') forgetIds(d, note);
    hoistZone(d, id);
  });
}

/**
 * `at` is the drop point (node centre). Pin the canvas first with pinAll; in flow pass the lane under (or nearest to) the point.
 * `shared`: the definitions of the file of this page, which change its size.
 */
export function addItem(doc: JsonObject, item: PaletteItem, at: Point, target: Container, shared?: Definitions): { doc: JsonObject; selection: Selection } {
  const kind = graphKind(doc);
  if (!kind) return { doc, selection: NO_SELECTION };
  const g = GRAPHS[kind];
  if (!g.place(item, allIds(doc))) return { doc, selection: NO_SELECTION };
  let selection: Selection = NO_SELECTION;
  const next = withPins(doc, {}, (d, pos) => {
    const made = g.place(item, allIds(d));
    const key = made?.into === 'zone' ? g.zones : g.nodes;
    if (!made || key === undefined) return;
    placeIn(d, g, made.obj, key, made.pin, target);
    const { w, h } = placedSize(doc, made, shared) ?? { w: 0, h: 0 };
    put(pos, made.pin, jsonPoint(snap(at.x - w / 2), snap(at.y - h / 2)));
    selection = made.selection;
  });
  return { doc: next, selection };
}

function placeIn(d: JsonObject, g: GraphDescriptor, obj: JsonObject, key: string, pin: string, target: Container): void {
  const owner = g.container === 'zone' ? zoneOwner(d, target) : d;
  owner[key] = [...jsonList(owner[key]), obj];
  const lane = g.container === 'lane' && target.kind === 'lane' ? findLane(d, target.id) : undefined;
  if (lane) lane.nodes = [...jsonList(lane.nodes), pin];
  const group = g.container === 'group' && target.kind === 'zone' ? findZone(d, target.id) : undefined;
  if (group && g.members) group[g.members.ids] = [...jsonList(group[g.members.ids]), pin];
}

/** Adds ready-made node objects (ids already unique) into `target`, each with its top-left `at` snapped to the grid. */
export function insertNodes(doc: JsonObject, nodes: readonly { obj: JsonObject; at: Point }[], target: Container): JsonObject {
  const g = graphOf(doc);
  const fresh = nodes.filter(({ obj }) => {
    const id = idOf(obj);
    return id !== undefined && ID_PATTERN.test(id) && !allIds(doc).has(id);
  });
  if (fresh.length === 0) return doc;
  return withPins(doc, {}, (d, pos) => {
    for (const { obj, at } of fresh) {
      const id = idOf(obj);
      if (id === undefined) continue;
      placeIn(d, g, structuredClone(obj), g.nodes, id, target);
      put(pos, id, jsonPoint(snap(at.x), snap(at.y)));
    }
  });
}

const edgeKind = (e: JsonObject): string | undefined => (typeof e.kind === 'string' ? e.kind : undefined);

export interface EdgeKey {
  fromColumns?: readonly string[] | undefined;
  toColumns?: readonly string[] | undefined;
}

const keyJson = (value: Json | readonly string[] | undefined): string => (value === undefined ? '' : (JSON.stringify(value) ?? ''));
const sameEdgeKey = (e: JsonObject, key: EdgeKey | undefined): boolean =>
  keyJson(e.fromColumns) === keyJson(key?.fromColumns) && keyJson(e.toColumns) === keyJson(key?.toColumns);

/** Index of the edge `from → to` of the same kind (no kind matches no kind), or -1. ER edges also compare their key. */
export function findEdge(doc: JsonObject, from: string, to: string, kind?: string, key?: EdgeKey): number {
  const dedupeByKey = graphKind(doc) === 'er';
  return jsonList(doc[graphOf(doc).edges]).findIndex(
    (e) => isObject(e) && e.from === from && e.to === to && edgeKind(e) === kind && (!dedupeByKey || sameEdgeKey(e, key)),
  );
}

/** A duplicate connection (same ends and kind; in ER also the same key) is not added: the original doc and the existing edge index are returned. */
export function addEdge(doc: JsonObject, from: string, to: string, kind?: string, key?: EdgeKey): { doc: JsonObject; index: number } {
  const edges = graphOf(doc).edges;
  const existing = findEdge(doc, from, to, kind, key);
  if (existing >= 0) return { doc, index: existing };
  return {
    doc: produce(doc, (d) => {
      d[edges] = [...jsonList(d[edges]), kind === undefined ? { from, to } : { from, to, kind }];
    }),
    index: jsonList(doc[edges]).length,
  };
}

export function patchNode(doc: JsonObject, id: string, patch: Patch): JsonObject {
  return patchFound(doc, (d) => findNode(d, id), patch);
}

export function patchZone(doc: JsonObject, id: string, patch: Patch): JsonObject {
  return patchFound(doc, (d) => findZone(d, id), patch);
}

export function patchLane(doc: JsonObject, id: string, patch: Patch): JsonObject {
  return patchFound(doc, (d) => findLane(d, id), patch);
}

export function patchEdge(doc: JsonObject, index: number, patch: Patch): JsonObject {
  return patchFound(doc, (d) => edgeAt(d, index), patch);
}

export function patchRoot(doc: JsonObject, patch: Patch): JsonObject {
  return patchFound(doc, (d) => d, patch);
}

/** Renames a node, zone or lane id and its edge, lane and position references. Invalid or taken ids (see idError) leave the doc unchanged. */
export function renameId(doc: JsonObject, from: string, to: string): JsonObject {
  const id = to.trim();
  if (id === from || idError(doc, from, id) !== undefined) return doc;
  const target = (d: JsonObject): JsonObject | undefined => findNode(d, from) ?? findZone(d, from) ?? findLane(d, from);
  if (!target(doc)) return doc;
  return produce(doc, (d) => {
    const t = target(d);
    if (!t) return;
    t.id = id;
    renameRefs(d, from, id);
  });
}

/** Swaps the ends, their cardinalities and key columns (ER / class relations) and the manual path, so the line keeps its shape. */
export function reverseEdge(doc: JsonObject, index: number): JsonObject {
  const e = edgeAt(doc, index);
  if (!e) return doc;
  const cards = 'fromCard' in e || 'toCard' in e ? { fromCard: e.toCard, toCard: e.fromCard } : {};
  const columns =
    'fromColumns' in e || 'toColumns' in e
      ? {
          fromColumns: Array.isArray(e.toColumns) ? [...e.toColumns] : e.toColumns,
          toColumns: Array.isArray(e.fromColumns) ? [...e.fromColumns] : e.fromColumns,
        }
      : {};
  const sides = 'exit' in e || 'enter' in e ? { exit: e.enter, enter: e.exit } : {};
  const via = Array.isArray(e.via) ? { via: [...e.via].reverse() } : {};
  const labelAt = typeof e.labelAt === 'number' ? { labelAt: Math.round((1 - e.labelAt) * 100) / 100 } : {};
  return patchEdge(doc, index, { from: e.to, to: e.from, ...cards, ...columns, ...sides, ...via, ...labelAt });
}

/**
 * Nodes take their edges, positions and group membership with them; lanes and architecture zones hand their contents to
 * the first remaining lane / parent; a composite state is deleted with everything nested in it; a class namespace goes
 * away and its classes stay.
 */
export function removeSelection(doc: JsonObject, sel: Selection): JsonObject {
  switch (sel.kind) {
    case 'none':
      return doc;
    case 'node':
      return produce(doc, (d) => removeNodes(d, sel.ids));
    case 'shape':
      return removeShapes(doc, sel.ids);
    case 'mixed':
      return sel.zones.reduce((d, id) => removeSelection(d, { kind: 'zone', id }), removeShapes(produce(doc, (d) => removeNodes(d, sel.nodes)), sel.shapes));
    case 'zone':
      return produce(doc, (d) => removeZone(d, sel.id));
    case 'lane':
      return produce(doc, (d) => removeLane(d, sel.id));
    case 'edge': {
      const key = graphOf(doc).edges;
      if (sel.index < 0 || sel.index >= jsonList(doc[key]).length) return doc;
      return produce(doc, (d) => {
        d[key] = jsonList(d[key]).filter((_, i) => i !== sel.index);
      });
    }
  }
}

/** Shift that puts a copy of `ids` in the first free spot beside them (no overlap with any placed box). */
function besideCopy(doc: JsonObject, ids: readonly string[], boxes: Record<string, Box>): Point {
  const own = unionBox(ids.flatMap((id) => boxes[id] ?? []));
  if (!own) return { x: FALLBACK_OFFSET, y: FALLBACK_OFFSET };
  const obstacles = placedIds(doc).flatMap((id) => boxes[id] ?? []);
  const at = nearSpot(own, own, sidesFor(doc.direction), { boxes: obstacles });
  return { x: at.x - own.x, y: at.y - own.y };
}

/** Copies go next to the originals, in the first free spot (reading direction first), with unique ids. */
export function duplicateNodes(doc: JsonObject, ids: string[], boxes: Record<string, Box>): { doc: JsonObject; ids: string[] } {
  const fresh: string[] = [];
  const shift = besideCopy(doc, ids.filter((id) => locateNode(doc, id)), boxes);
  const next = withPins(doc, boxes, (d, pos) => {
    const taken = allIds(d);
    for (const id of ids) {
      const f = locateNode(d, id);
      if (!f) continue;
      const copyId = takeId(id, taken, graphOf(d).idSep);
      f.list.splice(f.list.indexOf(f.node) + 1, 0, { ...structuredClone(f.node), id: copyId });
      const [, note] = withAttached(d, [id]);
      const [, copyNote] = withAttached(d, [copyId]);
      for (const [src, dst] of [[id, copyId], [note, copyNote]] as const) {
        const q = src === undefined ? undefined : asPoint(pos[src]);
        if (q && dst !== undefined) put(pos, dst, jsonPoint(q.x + shift.x, q.y + shift.y));
      }
      const group = memberGroupOf(d, id);
      const key = graphOf(d).members?.ids;
      if (group && key !== undefined) {
        const members = jsonList(group[key]);
        members.splice(members.indexOf(id) + 1, 0, copyId);
      }
      fresh.push(copyId);
    }
  });
  return fresh.length > 0 ? { doc: next, ids: fresh } : { doc, ids: fresh };
}

/** Locked ids stay where they are. */
export function nudge(doc: JsonObject, ids: string[], delta: Point, boxes: Record<string, Box>): JsonObject {
  const free = unlocked(doc, ids);
  if (free.length === 0) return doc;
  return withPins(doc, boxes, (_, pos) => {
    for (const id of free) {
      const q = asPoint(pos[id]);
      if (q) setPos(pos, id, q.x + delta.x, q.y + delta.y);
    }
  });
}

interface BoxedItem {
  id: string;
  /** The box its position stands for, unrotated. */
  own: Box;
  /** The room it takes on the page. */
  b: Box;
}

const boxedItems = (doc: JsonObject, ids: readonly string[], boxes: Record<string, Box>): BoxedItem[] =>
  unlocked(doc, ids).flatMap((id) => {
    const own = boxes[id];
    if (!own) return [];
    const turn = findNode(doc, id)?.rotate;
    return [{ id, own, b: typeof turn === 'number' ? turnedRoom(own, turn) : own }];
  });

/** Moves the room of the item to `v` along one axis; the position that is written is that of its own box. */
function placeRoom(pos: JsonObject, { id, own, b }: BoxedItem, axis: 'h' | 'v', v: number): void {
  if (axis === 'h') setPos(pos, id, v + own.x - b.x, own.y);
  else setPos(pos, id, own.x, v + own.y - b.y);
}

/** Needs at least two unlocked ids with a canvas box; aligns the room they take (snapped to the 8px grid). */
export function align(doc: JsonObject, ids: string[], mode: AlignMode, boxes: Record<string, Box>): JsonObject {
  const items = boxedItems(doc, ids, boxes);
  if (items.length < 2) return doc;
  const axis = mode === 'left' || mode === 'center' || mode === 'right' ? 'h' : 'v';
  const ref = alignRef(mode, items.map(({ b }) => b));
  return withPins(doc, boxes, (_, pos) => {
    for (const item of items) placeRoom(pos, item, axis, alignTarget(mode, ref, item.b));
  });
}

/**
 * Needs at least three unlocked ids with a canvas box. The first and last boxes along the axis stay; the ones between
 * are spread so the gaps between consecutive boxes are equal (snapped to the 8px grid).
 */
export function distribute(doc: JsonObject, ids: string[], axis: 'h' | 'v', boxes: Record<string, Box>): JsonObject {
  const items = boxedItems(doc, ids, boxes);
  if (items.length < 3) return doc;
  const start = (b: Box): number => (axis === 'h' ? b.x : b.y);
  const size = (b: Box): number => (axis === 'h' ? b.w : b.h);
  items.sort((p, q) => start(p.b) - start(q.b) || p.id.localeCompare(q.id));
  const first = items[0];
  const last = items[items.length - 1];
  if (!first || !last) return doc;
  const span = start(last.b) + size(last.b) - start(first.b);
  const gap = (span - items.reduce((s, { b }) => s + size(b), 0)) / (items.length - 1);
  return withPins(doc, boxes, (_, pos) => {
    let cursor = start(first.b);
    for (const [i, item] of items.entries()) {
      placeRoom(pos, item, axis, i === 0 || i === items.length - 1 ? start(item.b) : snap(cursor));
      cursor += size(item.b) + gap;
    }
  });
}
