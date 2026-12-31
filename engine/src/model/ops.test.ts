import { describe, expect, it } from 'vitest';
import { GRAPHS } from './graph.js';
import { slugId, takeId } from './ids.js';
import { isObject, type Box, type Json, type JsonObject } from './model.js';
import {
  addEdge,
  addItem,
  align,
  attachedOwner,
  containerOf,
  docKind,
  dropPositions,
  duplicateNodes,
  edgeAt,
  edgeEnds,
  findLane,
  findNode,
  findZone,
  graphKind,
  idError,
  moveNodes,
  movedIds,
  moveZone,
  moveZones,
  nodeIds,
  nudge,
  parseDoc,
  patchEdge,
  patchElements,
  patchLane,
  patchNode,
  patchRoot,
  patchZone,
  pinAll,
  placedIds,
  removeEdges,
  removeSelection,
  removeZones,
  renameId,
  reparent,
  reparentNodes,
  reparentZone,
  resizeNodes,
  reverseEdge,
  serialize,
  uniqueId,
  unlocked,
  unwrapZone,
  unwrapZones,
  wrapInZone,
  zoneContainer,
  zoneMembers,
} from './ops.js';
import { patchAt } from './path.js';

function deepFreeze(v: Json): void {
  if (Array.isArray(v)) v.forEach(deepFreeze);
  else if (isObject(v)) Object.values(v).forEach(deepFreeze);
  Object.freeze(v);
}

function frozen(doc: JsonObject): JsonObject {
  deepFreeze(doc);
  return doc;
}

const arch = frozen({
  type: 'architecture',
  title: 'Arch',
  nodes: [{ id: 'api', title: 'API' }],
  zones: [
    {
      id: 'gcp',
      title: 'GCP',
      kind: 'gcp',
      nodes: [{ id: 'db', title: 'DB' }],
      zones: [
        { id: 'inner', title: 'Inner', nodes: [{ id: 'cache', title: 'Cache' }] },
        { id: 'empty', title: 'Empty', nodes: [] },
      ],
    },
  ],
  edges: [
    { from: 'api', to: 'db' },
    { from: 'db', to: 'cache', label: 'lee' },
  ],
});

const flow = frozen({
  type: 'flow',
  nodes: [
    { id: 'start', kind: 'start' },
    { id: 'a', kind: 'action', label: 'A' },
    { id: 'b', label: 'B' },
    { id: 'loose', label: 'Loose' },
  ],
  lanes: [
    { id: 'l1', title: 'L1', nodes: ['start', 'a'] },
    { id: 'l2', title: 'L2', nodes: ['b'] },
  ],
  edges: [
    { from: 'start', to: 'a' },
    { from: 'a', to: 'b' },
  ],
});

const archBoxes: Record<string, Box> = {
  api: { x: 10.4, y: 20.6, w: 200, h: 90 },
  db: { x: 300, y: 40, w: 180, h: 80 },
  cache: { x: 320, y: 200, w: 160, h: 60 },
  empty: { x: 600, y: 200, w: 120, h: 80 },
  gcp: { x: 280, y: 0, w: 500, h: 400 },
  inner: { x: 310, y: 180, w: 200, h: 100 },
};

const flowBoxes: Record<string, Box> = {
  start: { x: 0, y: 0, w: 40, h: 40 },
  a: { x: 100, y: 0, w: 160, h: 56 },
  b: { x: 100, y: 120, w: 120, h: 56 },
  loose: { x: 400, y: 300, w: 160, h: 56 },
};

const positions = (doc: JsonObject): JsonObject => {
  const p = doc.positions;
  if (!isObject(p)) throw new Error('positions missing');
  return p;
};
const laneNodes = (doc: JsonObject, id: string): Json | undefined => findLane(doc, id)?.nodes;

describe('ids', () => {
  it('slugs titles without accents and falls back to nodo', () => {
    expect(slugId('Cloud Run · Ñandú API')).toBe('cloud-run-nandu-api');
    expect(slugId('***')).toBe('nodo');
    expect(slugId('x'.repeat(40))).toHaveLength(32);
  });
  it('takes a free id with a counter and strips numeric suffixes', () => {
    const taken = new Set(['api', 'api-2']);
    expect(takeId('api-7', taken)).toBe('api-3');
    expect(taken.has('api-3')).toBe(true);
  });
  it('slugs with _ and counts with _2, _3 when asked', () => {
    expect(slugId('Pedidos Cliente', '_')).toBe('pedidos_cliente');
    expect(slugId('  Cliente—Pedido 2 ', '_')).toBe('cliente_pedido_2');
    const taken = new Set(['api', 'api_2']);
    expect(takeId('api_7', taken, '_')).toBe('api_3');
    expect(taken.has('api_3')).toBe(true);
  });
});

describe('parse / serialize / kind', () => {
  it('parses objects only', () => {
    expect(parseDoc('{"a":1}')).toEqual({ a: 1 });
    expect(parseDoc('[1]')).toBeUndefined();
    expect(parseDoc('null')).toBeUndefined();
    expect(parseDoc('{oops')).toBeUndefined();
  });
  it('serializes with 2 spaces and a trailing newline', () => {
    expect(serialize({ a: [1] })).toBe('{\n  "a": [\n    1\n  ]\n}\n');
    expect(parseDoc(serialize(arch))).toEqual(arch);
  });
  it('detects the doc kind', () => {
    expect(docKind({ title: 'X' })).toBeUndefined();
    expect(docKind(arch)).toBe('architecture');
    expect(docKind(flow)).toBe('flow');
    expect(docKind({ type: 'gantt' })).toBe('gantt');
    expect(docKind({ type: 'other' })).toBeUndefined();
  });
});

describe('lookup', () => {
  it('lists node ids across nested zones', () => {
    expect(nodeIds(arch)).toEqual(['api', 'db', 'cache']);
    expect(nodeIds(flow)).toEqual(['start', 'a', 'b', 'loose']);
  });
  it('finds nodes, zones, lanes and edges', () => {
    expect(findNode(arch, 'cache')).toEqual({ id: 'cache', title: 'Cache' });
    expect(findNode(arch, 'nope')).toBeUndefined();
    expect(findZone(arch, 'inner')?.title).toBe('Inner');
    expect(findZone(arch, 'nope')).toBeUndefined();
    expect(findLane(flow, 'l2')?.title).toBe('L2');
    expect(edgeAt(arch, 1)).toEqual({ from: 'db', to: 'cache', label: 'lee' });
    expect(edgeAt(arch, 5)).toBeUndefined();
    expect(edgeAt(arch, -1)).toBeUndefined();
  });
  it('resolves the innermost container', () => {
    expect(containerOf(arch, 'cache')).toEqual({ kind: 'zone', id: 'inner' });
    expect(containerOf(arch, 'db')).toEqual({ kind: 'zone', id: 'gcp' });
    expect(containerOf(arch, 'api')).toEqual({ kind: 'root' });
    expect(containerOf(flow, 'b')).toEqual({ kind: 'lane', id: 'l2' });
    expect(containerOf(flow, 'loose')).toEqual({ kind: 'root' });
  });
  it('builds unique ids against nodes, zones and lanes', () => {
    expect(uniqueId(arch, 'API')).toBe('api-2');
    expect(uniqueId(arch, 'Inner')).toBe('inner-2');
    expect(uniqueId(flow, 'L1')).toBe('l1-2');
    expect(uniqueId(flow, 'Nuevo')).toBe('nuevo');
  });
  it('validates ids', () => {
    expect(idError(arch, 'api', 'api')).toBeUndefined();
    expect(idError(arch, 'api', 'bad id')).toBe('Solo letras, números, _ . -');
    expect(idError(arch, 'api', 'db')).toBe('Ya existe «db».');
    expect(idError(arch, 'api', 'gateway')).toBeUndefined();
  });
});

describe('positions', () => {
  it('pins every node and empty zone from the canvas boxes, rounded', () => {
    const doc = pinAll(arch, archBoxes);
    expect(positions(doc)).toEqual({
      api: { x: 10, y: 21 },
      db: { x: 300, y: 40 },
      cache: { x: 320, y: 200 },
      empty: { x: 600, y: 200 },
    });
    expect(arch.positions).toBeUndefined();
  });
  it('keeps existing positions when pinning', () => {
    const doc = pinAll({ ...flow, positions: { a: { x: 1, y: 2 } } }, flowBoxes);
    expect(positions(doc).a).toEqual({ x: 1, y: 2 });
    expect(positions(doc).b).toEqual({ x: 100, y: 120 });
  });
  it('does not add an empty positions object', () => {
    expect(pinAll(flow, {}).positions).toBeUndefined();
  });
  it('drops all positions', () => {
    const pinned = pinAll(flow, flowBoxes);
    expect(dropPositions(pinned).positions).toBeUndefined();
    expect(dropPositions(flow)).toBe(flow);
  });
  it('moves pinned nodes to absolute points and ignores unknown ids', () => {
    const doc = moveNodes(pinAll(flow, flowBoxes), { a: { x: 50.6, y: 7.2 }, ghost: { x: 1, y: 1 } });
    expect(positions(doc).a).toEqual({ x: 51, y: 7 });
    expect(positions(doc).b).toEqual({ x: 100, y: 120 });
    expect(positions(doc).ghost).toBeUndefined();
  });
  it('tells the nodes an edit moves from the ones it only pins where they are shown', () => {
    const doc = moveNodes(pinAll(flow, flowBoxes), { a: { x: 50, y: 7 } });
    expect(movedIds(flow, doc, flowBoxes)).toEqual(['a']);
    expect(movedIds(flow, pinAll(flow, flowBoxes), flowBoxes)).toEqual([]);
  });
  it('moves a zone with every nested node and empty zone', () => {
    const doc = moveZone(arch, 'gcp', { x: 10, y: -5 }, archBoxes);
    expect(positions(doc)).toEqual({
      api: { x: 10, y: 21 },
      db: { x: 310, y: 35 },
      cache: { x: 330, y: 195 },
      empty: { x: 610, y: 195 },
    });
    expect(moveZone(arch, 'nope', { x: 1, y: 1 }, archBoxes)).toBe(arch);
  });
  it('nudges selected nodes after pinning all', () => {
    const doc = nudge(flow, ['a', 'b'], { x: 8, y: -1 }, flowBoxes);
    expect(positions(doc).a).toEqual({ x: 108, y: -1 });
    expect(positions(doc).b).toEqual({ x: 108, y: 119 });
    expect(positions(doc).start).toEqual({ x: 0, y: 0 });
    expect(nudge(flow, [], { x: 1, y: 1 }, flowBoxes)).toBe(flow);
  });
});

describe('align', () => {
  const boxes: Record<string, Box> = {
    a: { x: 13, y: 10, w: 100, h: 40 },
    b: { x: 61, y: 90, w: 60, h: 20 },
    loose: { x: 400, y: 300, w: 10, h: 10 },
  };
  const at = (doc: JsonObject, id: string): JsonObject | undefined => {
    const p = positions(doc)[id];
    return isObject(p) ? p : undefined;
  };
  it('aligns left / top to the snapped minimum', () => {
    const left = align(flow, ['a', 'b'], 'left', boxes);
    expect(at(left, 'a')).toEqual({ x: 16, y: 10 });
    expect(at(left, 'b')).toEqual({ x: 16, y: 90 });
    expect(at(left, 'loose')).toEqual({ x: 400, y: 300 });
    const top = align(flow, ['a', 'b'], 'top', boxes);
    expect(at(top, 'b')).toEqual({ x: 61, y: 8 });
  });
  it('aligns right / bottom edges', () => {
    const right = align(flow, ['a', 'b'], 'right', boxes);
    expect(at(right, 'a')).toEqual({ x: 20, y: 10 });
    expect(at(right, 'b')).toEqual({ x: 60, y: 90 });
    const bottom = align(flow, ['a', 'b'], 'bottom', boxes);
    expect(at(bottom, 'a')).toEqual({ x: 13, y: 72 });
    expect(at(bottom, 'b')).toEqual({ x: 61, y: 92 });
  });
  it('aligns centres and middles', () => {
    const center = align(flow, ['a', 'b'], 'center', boxes);
    expect(at(center, 'a')).toEqual({ x: 24, y: 10 });
    expect(at(center, 'b')).toEqual({ x: 48, y: 90 });
    const middle = align(flow, ['a', 'b'], 'middle', boxes);
    expect(at(middle, 'a')).toEqual({ x: 13, y: 48 });
    expect(at(middle, 'b')).toEqual({ x: 61, y: 56 });
  });
  it('needs two boxed nodes', () => {
    expect(align(flow, ['a'], 'left', boxes)).toBe(flow);
    expect(align(flow, ['a', 'ghost'], 'left', boxes)).toBe(flow);
  });
});

describe('reparent', () => {
  it('moves arch nodes between nested zones and the root', () => {
    const toInner = reparent(arch, 'api', { kind: 'zone', id: 'inner' });
    expect(containerOf(toInner, 'api')).toEqual({ kind: 'zone', id: 'inner' });
    expect(nodeIds(toInner)).toEqual(['db', 'cache', 'api']);
    expect(toInner.nodes).toEqual([]);
    const toRoot = reparent(arch, 'cache', { kind: 'root' });
    expect(containerOf(toRoot, 'cache')).toEqual({ kind: 'root' });
    expect(findZone(toRoot, 'inner')?.nodes).toEqual([]);
  });
  it('leaves arch docs unchanged for no-op targets', () => {
    expect(reparent(arch, 'db', { kind: 'zone', id: 'gcp' })).toBe(arch);
    expect(reparent(arch, 'db', { kind: 'zone', id: 'nope' })).toBe(arch);
    expect(reparent(arch, 'db', { kind: 'lane', id: 'l1' })).toBe(arch);
    expect(reparent(arch, 'ghost', { kind: 'root' })).toBe(arch);
  });
  it('lets pinAll pin a zone emptied by reparent', () => {
    const moved = reparent(pinAll(arch, archBoxes), 'cache', { kind: 'root' });
    expect(positions(pinAll(moved, archBoxes)).inner).toEqual({ x: 310, y: 180 });
  });
  it('moves flow lane membership', () => {
    const doc = reparent(flow, 'a', { kind: 'lane', id: 'l2' });
    expect(laneNodes(doc, 'l1')).toEqual(['start']);
    expect(laneNodes(doc, 'l2')).toEqual(['b', 'a']);
    const fromLoose = reparent(flow, 'loose', { kind: 'lane', id: 'l1' });
    expect(laneNodes(fromLoose, 'l1')).toEqual(['start', 'a', 'loose']);
  });
  it('ignores flow targets that are not a different lane', () => {
    expect(reparent(flow, 'a', { kind: 'lane', id: 'l1' })).toBe(flow);
    expect(reparent(flow, 'a', { kind: 'root' })).toBe(flow);
    expect(reparent(flow, 'a', { kind: 'lane', id: 'nope' })).toBe(flow);
    expect(reparent(flow, 'ghost', { kind: 'lane', id: 'l1' })).toBe(flow);
  });
});

describe('addItem', () => {
  it('adds an arch tech node inside the target zone, positioned by its centre', () => {
    const { doc, selection } = addItem(arch, { type: 'tech', key: 'cloud-run', title: 'Cloud Run' }, { x: 400, y: 300 }, { kind: 'zone', id: 'inner' });
    expect(selection).toEqual({ kind: 'node', ids: ['cloud-run'] });
    expect(findNode(doc, 'cloud-run')).toEqual({ id: 'cloud-run', tech: 'cloud-run' });
    expect(containerOf(doc, 'cloud-run')).toEqual({ kind: 'zone', id: 'inner' });
    expect(positions(doc)['cloud-run']).toEqual({ x: 328, y: 280 });
  });
  it('adds arch boxes at the root with unique ids', () => {
    const first = addItem(arch, { type: 'box' }, { x: 0, y: 0 }, { kind: 'root' });
    const second = addItem(first.doc, { type: 'box' }, { x: 0, y: 0 }, { kind: 'root' });
    expect(second.selection).toEqual({ kind: 'node', ids: ['nuevo-nodo-2'] });
    expect(findNode(second.doc, 'nuevo-nodo')).toEqual({ id: 'nuevo-nodo', title: 'Nuevo nodo' });
    expect(second.doc.nodes).toHaveLength(3);
  });
  it('adds a positioned zone inside the target zone', () => {
    const { doc, selection } = addItem(arch, { type: 'zone', zoneKind: 'store' }, { x: 101, y: 203 }, { kind: 'zone', id: 'gcp' });
    expect(selection).toEqual({ kind: 'zone', id: 'zona-store' });
    expect(findZone(doc, 'zona-store')).toEqual({ id: 'zona-store', title: 'Nueva zona', kind: 'store', nodes: [] });
    expect(findZone(doc, 'gcp')?.zones).toHaveLength(3);
    expect(positions(doc)['zona-store']).toEqual({ x: 104, y: 200 });
  });
  it('adds flow shapes to the target lane', () => {
    const { doc, selection } = addItem(flow, { type: 'flow', shape: 'decision' }, { x: 80, y: 28 }, { kind: 'lane', id: 'l2' });
    expect(selection).toEqual({ kind: 'node', ids: ['condicion'] });
    expect(findNode(doc, 'condicion')).toEqual({ id: 'condicion', kind: 'decision', label: '¿Condición?' });
    expect(laneNodes(doc, 'l2')).toEqual(['b', 'condicion']);
    expect(positions(doc).condicion).toEqual({ x: 0, y: -8 });
  });
  it('adds flow end shapes without a label and boxes with an empty label', () => {
    const end = addItem(flow, { type: 'flow', shape: 'end' }, { x: 0, y: 0 }, { kind: 'root' });
    expect(findNode(end.doc, 'fin')).toEqual({ id: 'fin', kind: 'end' });
    expect(laneNodes(end.doc, 'l1')).toEqual(['start', 'a']);
    const box = addItem(flow, { type: 'box' }, { x: 0, y: 0 }, { kind: 'root' });
    expect(findNode(box.doc, 'nodo')).toEqual({ id: 'nodo', label: '' });
  });
  it('refuses zones in flow and non-visual docs', () => {
    expect(addItem(flow, { type: 'zone', zoneKind: 'gcp' }, { x: 0, y: 0 }, { kind: 'root' })).toEqual({ doc: flow, selection: { kind: 'none' } });
    const gantt: JsonObject = { type: 'gantt' };
    expect(addItem(gantt, { type: 'box' }, { x: 0, y: 0 }, { kind: 'root' }).doc).toBe(gantt);
  });
  it('adds catalog shape items centred with the entry size', () => {
    const { doc, selection } = addItem(arch, { type: 'shape', id: 'c4-person' }, { x: 400, y: 300 }, { kind: 'root' });
    expect(selection).toEqual({ kind: 'node', ids: ['persona'] });
    expect(findNode(doc, 'persona')).toEqual({ id: 'persona', kind: 'person', title: 'Persona' });
    expect(positions(doc).persona).toEqual({ x: 304, y: 208 });
    const zone = addItem(arch, { type: 'shape', id: 'c4-boundary' }, { x: 100, y: 120 }, { kind: 'root' });
    expect(zone.selection).toEqual({ kind: 'zone', id: 'limite' });
    expect(findZone(zone.doc, 'limite')).toEqual({ id: 'limite', kind: 'boundary', title: 'Límite', nodes: [] });
    expect(positions(zone.doc).limite).toEqual({ x: 104, y: 120 });
  });
});

describe('edges', () => {
  it('adds an edge and returns its index', () => {
    const { doc, index } = addEdge(arch, 'api', 'cache');
    expect(index).toBe(2);
    expect(edgeAt(doc, 2)).toEqual({ from: 'api', to: 'cache' });
  });
  it('creates the edges array when missing', () => {
    const { doc, index } = addEdge({ type: 'flow', nodes: [] }, 'a', 'b');
    expect(index).toBe(0);
    expect(doc.edges).toEqual([{ from: 'a', to: 'b' }]);
  });
  it('does not duplicate an edge', () => {
    const { doc, index } = addEdge(arch, 'db', 'cache');
    expect(doc).toBe(arch);
    expect(index).toBe(1);
  });
  it('reverses an edge keeping other fields', () => {
    expect(edgeAt(reverseEdge(arch, 1), 1)).toEqual({ from: 'cache', to: 'db', label: 'lee' });
    expect(reverseEdge(arch, 9)).toBe(arch);
  });
});

describe('patches', () => {
  it('sets keys and deletes undefined, empty string and empty array', () => {
    const doc = patchNode(arch, 'cache', { title: 'Redis', status: 'prop', lines: [], missing: undefined });
    expect(findNode(doc, 'cache')).toEqual({ id: 'cache', title: 'Redis', status: 'prop' });
    expect(findNode(patchNode(doc, 'cache', { title: '', lines: ['x'] }), 'cache')).toEqual({ id: 'cache', status: 'prop', lines: ['x'] });
  });
  it('patches zones, lanes, edges and the root', () => {
    expect(findZone(patchZone(arch, 'inner', { note: 'n' }), 'inner')?.note).toBe('n');
    expect(findLane(patchLane(flow, 'l1', { title: 'Uno' }), 'l1')?.title).toBe('Uno');
    expect(edgeAt(patchEdge(arch, 1, { label: undefined, kind: 'async' }), 1)).toEqual({ from: 'db', to: 'cache', kind: 'async' });
    const root = patchRoot(arch, { title: 'Nuevo', legend: false });
    expect(root.title).toBe('Nuevo');
    expect(root.legend).toBe(false);
  });
  it('returns the same doc when the target is missing', () => {
    expect(patchNode(arch, 'ghost', { title: 'x' })).toBe(arch);
    expect(patchZone(arch, 'ghost', { title: 'x' })).toBe(arch);
    expect(patchLane(flow, 'ghost', { title: 'x' })).toBe(flow);
    expect(patchEdge(arch, 7, { label: 'x' })).toBe(arch);
  });
});

describe('renameId', () => {
  it('renames a node and its edges, lanes and positions', () => {
    const doc = renameId(pinAll(flow, flowBoxes), 'a', ' alpha ');
    expect(findNode(doc, 'alpha')).toEqual({ id: 'alpha', kind: 'action', label: 'A' });
    expect(doc.edges).toEqual([
      { from: 'start', to: 'alpha' },
      { from: 'alpha', to: 'b' },
    ]);
    expect(laneNodes(doc, 'l1')).toEqual(['start', 'alpha']);
    expect(positions(doc).alpha).toEqual({ x: 100, y: 0 });
    expect(positions(doc).a).toBeUndefined();
  });
  it('renames zones (with their position) and lanes', () => {
    const zone = renameId(pinAll(arch, archBoxes), 'empty', 'vacia');
    expect(findZone(zone, 'vacia')?.title).toBe('Empty');
    expect(positions(zone).vacia).toEqual({ x: 600, y: 200 });
    expect(findLane(renameId(flow, 'l2', 'lane-2'), 'lane-2')?.nodes).toEqual(['b']);
  });
  it('refuses invalid, taken or unknown ids', () => {
    expect(renameId(arch, 'api', 'db')).toBe(arch);
    expect(renameId(arch, 'api', 'with space')).toBe(arch);
    expect(renameId(arch, 'api', 'api')).toBe(arch);
    expect(renameId(arch, 'ghost', 'fresh')).toBe(arch);
  });
});

describe('zones around what there is', () => {
  const parentOf = (doc: JsonObject, id: string): Json | undefined => {
    const at = zoneContainer(doc, id);
    return at.kind === 'root' ? 'root' : at.id;
  };

  it('takes a zone into another one and out to the root, with all that it holds', () => {
    const out = reparentZone(arch, 'inner', { kind: 'root' });
    expect(parentOf(out, 'inner')).toBe('root');
    expect(zoneMembers(out, 'inner')).toEqual({ nodes: ['cache'], zones: [] });
    const back = reparentZone(out, 'inner', { kind: 'zone', id: 'empty' });
    expect(parentOf(back, 'inner')).toBe('empty');
    expect(zoneMembers(back, 'gcp')).toEqual({ nodes: ['db', 'cache'], zones: ['empty', 'inner'] });
  });

  it('never takes a zone into itself, into what it holds or where it is already', () => {
    for (const id of ['gcp', 'inner', 'nope']) expect(reparentZone(arch, 'gcp', { kind: 'zone', id })).toBe(arch);
    expect(reparentZone(arch, 'inner', { kind: 'zone', id: 'gcp' })).toBe(arch);
    expect(reparentZone(arch, 'gcp', { kind: 'root' })).toBe(arch);
    expect(reparentZone(flow, 'l1', { kind: 'zone', id: 'l2' })).toBe(flow);
  });

  it('puts a new zone in the innermost one that holds all of what it takes', () => {
    const made = wrapInZone(arch, { nodes: ['db', 'cache'], zones: ['inner'] });
    if (made.id === undefined) throw new Error('no zone');
    expect(parentOf(made.doc, made.id)).toBe('gcp');
    expect(zoneMembers(made.doc, made.id)).toEqual({ nodes: ['db', 'cache'], zones: ['inner'] });
    const wide = wrapInZone(arch, { nodes: ['api', 'cache'], zones: [] });
    expect(wide.id && parentOf(wide.doc, wide.id)).toBe('root');
    expect(containerOf(wide.doc, 'cache')).toEqual({ kind: 'zone', id: wide.id });
    expect(wrapInZone(arch, { nodes: ['nope'], zones: [] })).toEqual({ doc: arch, id: undefined });
  });

  it('takes the zone away and leaves its content where it was', () => {
    const made = wrapInZone(arch, { nodes: ['db'], zones: ['inner'] });
    const free = unwrapZone(made.doc, made.id ?? '');
    expect(zoneMembers(free, 'gcp')).toEqual({ nodes: ['db', 'cache'], zones: ['empty', 'inner'] });
    expect(unwrapZone(arch, 'nope')).toBe(arch);
  });

  it('makes a composite state, and takes it away without its states', () => {
    const doc = frozen({ type: 'state', states: [{ id: 'idle', label: 'Idle' }, { id: 'paid', label: 'Paid' }, { id: 'sent', label: 'Sent' }], transitions: [{ from: 'paid', to: 'sent' }] });
    const made = wrapInZone(doc, { nodes: ['paid', 'sent'], zones: [] });
    if (made.id === undefined) throw new Error('no state');
    expect(zoneMembers(made.doc, made.id)).toEqual({ nodes: ['paid', 'sent'], zones: [] });
    const twice = wrapInZone(made.doc, { nodes: ['paid', 'sent'], zones: [] });
    expect(twice.id && parentOf(twice.doc, twice.id)).toBe(made.id);
    const free = unwrapZone(addEdge(made.doc, 'idle', made.id).doc, made.id);
    expect(nodeIds(free)).toEqual(['idle', 'paid', 'sent']);
    expect(free.transitions).toEqual([{ from: 'paid', to: 'sent' }]);
  });

  it('makes a namespace and a lane, which do not nest', () => {
    const classes = frozen({ type: 'class', classes: [{ id: 'User' }, { id: 'Order' }], namespaces: [{ id: 'sales', title: 'Sales', classes: ['Order'] }], relations: [] });
    const made = wrapInZone(classes, { nodes: ['User', 'Order'], zones: [] });
    expect(made.id && zoneMembers(made.doc, made.id)?.nodes).toEqual(['User', 'Order']);
    expect(zoneMembers(made.doc, 'sales')?.nodes).toEqual([]);
    expect(wrapInZone(classes, { nodes: ['User'], zones: ['sales'] }).id).toBeUndefined();
    const lane = wrapInZone(flow, { nodes: ['a', 'loose'], zones: [] });
    expect(laneNodes(lane.doc, lane.id ?? '')).toEqual(['a', 'loose']);
    expect(laneNodes(lane.doc, 'l1')).toEqual(['start']);
    expect(laneNodes(unwrapZone(lane.doc, 'l1'), 'l2')).toEqual(['b', 'start']);
    expect(wrapInZone({ type: 'er', entities: [{ id: 'a' }], relations: [] }, { nodes: ['a'], zones: [] }).id).toBeUndefined();
  });
});

describe('removeSelection', () => {
  it('removes nodes with their edges, positions and lane membership', () => {
    const doc = removeSelection(pinAll(flow, flowBoxes), { kind: 'node', ids: ['a'] });
    expect(nodeIds(doc)).toEqual(['start', 'b', 'loose']);
    expect(doc.edges).toEqual([]);
    expect(laneNodes(doc, 'l1')).toEqual(['start']);
    expect(positions(doc).a).toBeUndefined();
  });
  it('removes nested arch nodes and drops an emptied positions object', () => {
    const pinned = moveNodes(arch, { cache: { x: 1, y: 1 } });
    const doc = removeSelection(pinned, { kind: 'node', ids: ['cache'] });
    expect(findNode(doc, 'cache')).toBeUndefined();
    expect(doc.edges).toEqual([{ from: 'api', to: 'db' }]);
    expect(doc.positions).toBeUndefined();
  });
  it('removes a zone and hands its contents to the parent', () => {
    const doc = removeSelection(pinAll(arch, archBoxes), { kind: 'zone', id: 'gcp' });
    expect(findZone(doc, 'gcp')).toBeUndefined();
    expect(doc.nodes).toEqual([
      { id: 'api', title: 'API' },
      { id: 'db', title: 'DB' },
    ]);
    expect(objectsIds(doc.zones)).toEqual(['inner', 'empty']);
    const nested = removeSelection(arch, { kind: 'zone', id: 'inner' });
    expect(containerOf(nested, 'cache')).toEqual({ kind: 'zone', id: 'gcp' });
    const emptyGone = removeSelection(pinAll(arch, archBoxes), { kind: 'zone', id: 'empty' });
    expect(positions(emptyGone).empty).toBeUndefined();
  });
  it('removes a lane and moves its nodes to the first remaining lane', () => {
    const doc = removeSelection(flow, { kind: 'lane', id: 'l1' });
    expect(objectsIds(doc.lanes)).toEqual(['l2']);
    expect(laneNodes(doc, 'l2')).toEqual(['b', 'start', 'a']);
    const none = removeSelection(doc, { kind: 'lane', id: 'l2' });
    expect(none.lanes).toBeUndefined();
  });
  it('removes an edge by index', () => {
    expect(removeSelection(arch, { kind: 'edge', index: 0 }).edges).toEqual([{ from: 'db', to: 'cache', label: 'lee' }]);
    expect(removeSelection(arch, { kind: 'edge', index: 4 })).toBe(arch);
    expect(removeSelection(arch, { kind: 'none' })).toBe(arch);
  });
});

describe('duplicateNodes', () => {
  it('copies nodes with unique ids, offset positions and lane membership', () => {
    const { doc, ids } = duplicateNodes(flow, ['a', 'b', 'ghost'], flowBoxes);
    expect(ids).toEqual(['a-2', 'b-2']);
    expect(nodeIds(doc)).toEqual(['start', 'a', 'a-2', 'b', 'b-2', 'loose']);
    expect(findNode(doc, 'a-2')).toEqual({ id: 'a-2', kind: 'action', label: 'A' });
    expect(positions(doc)['a-2']).toEqual({ x: 320, y: 0 });
    expect(positions(doc)['b-2']).toEqual({ x: 320, y: 120 });
    expect(laneNodes(doc, 'l1')).toEqual(['start', 'a', 'a-2']);
    expect(laneNodes(doc, 'l2')).toEqual(['b', 'b-2']);
  });
  it('keeps ids unique on repeated duplication and stays in the same zone', () => {
    const once = duplicateNodes(arch, ['cache'], archBoxes);
    const twice = duplicateNodes(once.doc, ['cache'], archBoxes);
    expect(twice.ids).toEqual(['cache-3']);
    expect(containerOf(twice.doc, 'cache-3')).toEqual({ kind: 'zone', id: 'inner' });
    expect(new Set(nodeIds(twice.doc)).size).toBe(nodeIds(twice.doc).length);
  });
  it('returns the original doc when nothing is copied', () => {
    expect(duplicateNodes(arch, ['ghost'], archBoxes)).toEqual({ doc: arch, ids: [] });
  });
});

function objectsIds(v: Json | undefined): Json[] {
  return Array.isArray(v) ? v.filter(isObject).map((o) => o.id ?? null) : [];
}

const erDoc = frozen({
  type: 'er',
  entities: [
    { id: 'cliente', columns: [{ name: 'id', type: 'uuid', key: 'pk' }] },
    { id: 'pedido', columns: [] },
    { id: 'item', columns: [] },
  ],
  relations: [
    { from: 'cliente', to: 'pedido', fromCard: 'one', toCard: 'zero-many' },
    { from: 'pedido', to: 'item' },
  ],
  positions: { cliente: { x: 0, y: 0 } },
});

const classDoc = frozen({
  type: 'class',
  classes: [{ id: 'Repo', stereotype: 'interface' }, { id: 'PedidoRepo' }, { id: 'Pedido' }],
  relations: [
    { from: 'PedidoRepo', to: 'Repo', kind: 'implementation' },
    { from: 'PedidoRepo', to: 'Pedido', kind: 'dependency', fromCard: '1', toCard: '*' },
  ],
  namespaces: [{ id: 'dominio', title: 'Dominio', classes: ['Pedido', 'PedidoRepo'] }],
});

const stateDoc = frozen({
  type: 'state',
  states: [
    { id: 'ini', kind: 'start' },
    { id: 'pendiente', note: 'espera pago' },
    {
      id: 'activo',
      states: [
        { id: 'a1' },
        { id: 'sub', states: [{ id: 'b1' }] },
      ],
    },
    { id: 'fin', kind: 'end' },
  ],
  transitions: [
    { from: 'ini', to: 'pendiente' },
    { from: 'pendiente', to: 'activo' },
    { from: 'a1', to: 'b1' },
    { from: 'activo', to: 'fin' },
  ],
  positions: { pendiente: { x: 100, y: 0 }, pendiente__note: { x: 100, y: 80 }, a1: { x: 200, y: 0 }, b1: { x: 300, y: 0 } },
});

describe('graph kinds (er / class / state)', () => {
  it('docKind and graphKind know every type', () => {
    for (const type of ['sequence', 'mindmap', 'gitgraph', 'chart', 'wireframe']) {
      expect(docKind({ type })).toBe(type);
      expect(graphKind({ type })).toBeUndefined();
    }
    expect(graphKind(erDoc)).toBe('er');
    expect(graphKind(classDoc)).toBe('class');
    expect(graphKind(stateDoc)).toBe('state');
  });

  it('nodes are entities, classes and leaf states; composites are zones', () => {
    expect(nodeIds(erDoc)).toEqual(['cliente', 'pedido', 'item']);
    expect(nodeIds(classDoc)).toEqual(['Repo', 'PedidoRepo', 'Pedido']);
    expect(nodeIds(stateDoc)).toEqual(['ini', 'pendiente', 'fin', 'a1', 'b1']);
    expect(findZone(stateDoc, 'activo')?.id).toBe('activo');
    expect(findZone(stateDoc, 'sub')?.id).toBe('sub');
    expect(findNode(stateDoc, 'activo')).toBeUndefined();
    expect(edgeEnds(stateDoc)).toEqual(['ini', 'pendiente', 'fin', 'a1', 'b1', 'activo', 'sub']);
    expect(zoneMembers(stateDoc, 'activo')).toEqual({ nodes: ['a1', 'b1'], zones: ['sub'] });
    expect(containerOf(stateDoc, 'b1')).toEqual({ kind: 'zone', id: 'sub' });
    expect(containerOf(erDoc, 'pedido')).toEqual({ kind: 'root' });
  });

  it('edges live under relations / transitions', () => {
    expect(edgeAt(erDoc, 1)).toEqual({ from: 'pedido', to: 'item' });
    expect(edgeAt(stateDoc, 2)).toEqual({ from: 'a1', to: 'b1' });
    const { doc, index } = addEdge(classDoc, 'Pedido', 'Repo');
    expect(index).toBe(2);
    expect(doc.relations).toEqual([...(classDoc.relations as Json[]), { from: 'Pedido', to: 'Repo' }]);
    expect(addEdge(classDoc, 'PedidoRepo', 'Repo', 'implementation')).toEqual({ doc: classDoc, index: 0 });
    expect(addEdge(classDoc, 'PedidoRepo', 'Repo').index).toBe(2);
    expect(removeSelection(stateDoc, { kind: 'edge', index: 0 }).transitions).toHaveLength(3);
    expect(removeSelection(stateDoc, { kind: 'edge', index: 9 })).toBe(stateDoc);
  });

  it('reverseEdge swaps cardinalities when present', () => {
    expect(edgeAt(reverseEdge(erDoc, 0), 0)).toEqual({ from: 'pedido', to: 'cliente', fromCard: 'zero-many', toCard: 'one' });
    expect(edgeAt(reverseEdge(erDoc, 1), 0)).toEqual({ from: 'cliente', to: 'pedido', fromCard: 'one', toCard: 'zero-many' });
    expect(edgeAt(reverseEdge(erDoc, 1), 1)).toEqual({ from: 'item', to: 'pedido' });
  });

  it('reverseEdge keeps the manual path: sides swap, via runs backwards, labelAt mirrors', () => {
    const doc = frozen({
      type: 'flow',
      nodes: [{ id: 'a' }, { id: 'b' }],
      edges: [
        { from: 'a', to: 'b', exit: 'right', enter: 'top', via: [{ x: 1, y: 2 }, { x: 3, y: 4 }], labelAt: 0.3 },
        { from: 'a', to: 'b', enter: 'left' },
      ],
    });
    expect(edgeAt(reverseEdge(doc, 0), 0)).toEqual({ from: 'b', to: 'a', exit: 'top', enter: 'right', via: [{ x: 3, y: 4 }, { x: 1, y: 2 }], labelAt: 0.7 });
    expect(edgeAt(reverseEdge(doc, 1), 1)).toEqual({ from: 'b', to: 'a', exit: 'left' });
  });

  it('moveNodes pins entities and states, keeping the others where the canvas drew them', () => {
    const boxes: Record<string, Box> = { cliente: { x: 0, y: 0, w: 180, h: 90 }, pedido: { x: 300, y: 0, w: 180, h: 90 }, item: { x: 600, y: 0, w: 180, h: 90 } };
    const moved = moveNodes(pinAll(erDoc, boxes), { pedido: { x: 320.4, y: 40 } });
    expect(moved.positions).toEqual({ cliente: { x: 0, y: 0 }, pedido: { x: 320, y: 40 }, item: { x: 600, y: 0 } });
    expect(moveNodes(stateDoc, { b1: { x: 1, y: 2 }, activo: { x: 9, y: 9 } }).positions).toMatchObject({ b1: { x: 1, y: 2 } });
    expect(isObject(moveNodes(stateDoc, { activo: { x: 9, y: 9 } }).positions) && 'activo' in (stateDoc.positions as JsonObject)).toBe(false);
  });

  it('state notes are positioned boxes of their own', () => {
    expect(placedIds(stateDoc)).toContain('pendiente__note');
    expect(attachedOwner(stateDoc, 'pendiente__note')).toBe('pendiente');
    expect(attachedOwner(stateDoc, 'fin__note')).toBeUndefined();
    expect(attachedOwner(erDoc, 'cliente__note')).toBeUndefined();
    const moved = moveNodes(stateDoc, { pendiente__note: { x: 140, y: 120 } });
    expect((moved.positions as JsonObject).pendiente__note).toEqual({ x: 140, y: 120 });
    const renamed = renameId(stateDoc, 'pendiente', 'espera');
    expect(Object.keys(renamed.positions as JsonObject)).toEqual(expect.arrayContaining(['espera', 'espera__note']));
    expect(renamed.transitions).toContainEqual({ from: 'ini', to: 'espera' });
  });

  it('deleting a note clears the note; deleting a state takes its note position and transitions', () => {
    const noNote = removeSelection(stateDoc, { kind: 'node', ids: ['pendiente__note'] });
    expect(findNode(noNote, 'pendiente')).toEqual({ id: 'pendiente' });
    expect((noNote.positions as JsonObject).pendiente__note).toBeUndefined();
    const gone = removeSelection(stateDoc, { kind: 'node', ids: ['pendiente'] });
    expect(findNode(gone, 'pendiente')).toBeUndefined();
    expect(gone.transitions).toEqual([
      { from: 'a1', to: 'b1' },
      { from: 'activo', to: 'fin' },
    ]);
    expect(Object.keys(gone.positions as JsonObject)).toEqual(['a1', 'b1']);
  });

  it('deleting an entity removes its relations; deleting a class removes it from namespaces', () => {
    const er = removeSelection(erDoc, { kind: 'node', ids: ['pedido'] });
    expect(nodeIds(er)).toEqual(['cliente', 'item']);
    expect(er.relations).toEqual([]);
    const cls = removeSelection(classDoc, { kind: 'node', ids: ['Pedido'] });
    expect(cls.relations).toEqual([{ from: 'PedidoRepo', to: 'Repo', kind: 'implementation' }]);
    expect(cls.namespaces).toEqual([{ id: 'dominio', title: 'Dominio', classes: ['PedidoRepo'] }]);
  });

  it('deleting a composite state cascades to nested states, transitions and positions', () => {
    const next = removeSelection(stateDoc, { kind: 'zone', id: 'activo' });
    expect(nodeIds(next)).toEqual(['ini', 'pendiente', 'fin']);
    expect(findZone(next, 'sub')).toBeUndefined();
    expect(next.transitions).toEqual([{ from: 'ini', to: 'pendiente' }]);
    expect(Object.keys(next.positions as JsonObject)).toEqual(['pendiente', 'pendiente__note']);
  });

  it('moveZone shifts every pinned state inside a composite', () => {
    const next = moveZone(stateDoc, 'activo', { x: 10, y: 5 }, {});
    expect(next.positions).toMatchObject({ a1: { x: 210, y: 5 }, b1: { x: 310, y: 5 }, pendiente: { x: 100, y: 0 } });
  });

  it('reparent moves states between composites and never moves ER nodes', () => {
    const out = reparent(stateDoc, 'pendiente', { kind: 'zone', id: 'sub' });
    expect(containerOf(out, 'pendiente')).toEqual({ kind: 'zone', id: 'sub' });
    const back = reparent(out, 'b1', { kind: 'root' });
    expect(containerOf(back, 'b1')).toEqual({ kind: 'root' });
    expect(reparent(erDoc, 'pedido', { kind: 'zone', id: 'x' })).toBe(erDoc);
  });

  it('addItem inserts per-type palette items centred on the drop point', () => {
    const e = addItem(erDoc, { type: 'entity' }, { x: 200, y: 100 }, { kind: 'root' });
    expect(e.selection).toEqual({ kind: 'node', ids: ['entidad'] });
    expect(findNode(e.doc, 'entidad')).toEqual({ id: 'entidad', columns: [{ name: 'id', type: 'uuid', key: 'pk' }] });
    expect((e.doc.positions as JsonObject).entidad).toEqual({ x: 112, y: 72 });
    const e2 = addItem(e.doc, { type: 'entity' }, { x: 400, y: 100 }, { kind: 'root' });
    expect(e2.selection).toEqual({ kind: 'node', ids: ['entidad_2'] });
    expect(findNode(e2.doc, 'entidad_2')).toEqual({ id: 'entidad_2', columns: [{ name: 'id', type: 'uuid', key: 'pk' }] });

    const i = addItem(classDoc, { type: 'class', shape: 'interface' }, { x: 0, y: 0 }, { kind: 'root' });
    expect(findNode(i.doc, 'interfaz')).toEqual({ id: 'interfaz', stereotype: 'interface' });
    expect(findNode(addItem(classDoc, { type: 'class', shape: 'class' }, { x: 0, y: 0 }, { kind: 'root' }).doc, 'clase')).toEqual({ id: 'clase' });

    const s = addItem(stateDoc, { type: 'state', shape: 'choice' }, { x: 0, y: 0 }, { kind: 'zone', id: 'sub' });
    expect(containerOf(s.doc, 'decision')).toEqual({ kind: 'zone', id: 'sub' });
    expect(findNode(s.doc, 'decision')).toEqual({ id: 'decision', kind: 'choice' });

    const c = addItem(stateDoc, { type: 'state', shape: 'composite' }, { x: 400, y: 400 }, { kind: 'root' });
    expect(c.selection).toEqual({ kind: 'zone', id: 'estado-compuesto' });
    expect(findZone(c.doc, 'estado-compuesto')).toEqual({ id: 'estado-compuesto', label: 'Estado compuesto', states: [{ id: 'subestado', label: 'Subestado' }] });
    expect((c.doc.positions as JsonObject).subestado).toBeDefined();
  });

  it('addItem rejects items of another diagram type', () => {
    expect(addItem(erDoc, { type: 'box' }, { x: 0, y: 0 }, { kind: 'root' })).toEqual({ doc: erDoc, selection: { kind: 'none' } });
    expect(addItem(classDoc, { type: 'entity' }, { x: 0, y: 0 }, { kind: 'root' }).doc).toBe(classDoc);
    expect(addItem(arch, { type: 'state', shape: 'state' }, { x: 0, y: 0 }, { kind: 'root' }).doc).toBe(arch);
    expect(addItem({ type: 'sequence' }, { type: 'entity' }, { x: 0, y: 0 }, { kind: 'root' }).selection.kind).toBe('none');
  });

  it('uses _ only for ER graph ids and keeps - in the other graph kinds', () => {
    expect(GRAPHS.er.idSep).toBe('_');
    expect(GRAPHS.flow.idSep).toBe('-');
    expect(GRAPHS.architecture.idSep).toBe('-');
    expect(GRAPHS.class.idSep).toBe('-');
    expect(GRAPHS.state.idSep).toBe('-');
    expect(uniqueId(erDoc, 'Cliente')).toBe('cliente_2');
    const dup = duplicateNodes(erDoc, ['cliente'], {});
    expect(dup.ids).toEqual(['cliente_2']);
    expect(nodeIds(dup.doc)).toEqual(['cliente', 'cliente_2', 'pedido', 'item']);
  });

  it('duplicateNodes copies states with their note position and classes into the same namespace', () => {
    const s = duplicateNodes(stateDoc, ['pendiente'], {});
    expect(s.ids).toEqual(['pendiente-2']);
    expect(s.doc.positions).toMatchObject({ 'pendiente-2': { x: 124, y: 24 }, 'pendiente-2__note': { x: 124, y: 104 } });
    const c = duplicateNodes(classDoc, ['Pedido'], {});
    expect(c.doc.namespaces).toEqual([{ id: 'dominio', title: 'Dominio', classes: ['Pedido', 'pedido', 'PedidoRepo'] }]);
  });

  it('ids are unique across entities, composites and namespaces', () => {
    expect(uniqueId(stateDoc, 'activo')).toBe('activo-2');
    expect(uniqueId(classDoc, 'dominio')).toBe('dominio-2');
    expect(idError(stateDoc, 'a1', 'sub')).toBe('Ya existe «sub».');
    expect(renameId(stateDoc, 'sub', 'interno').transitions).toEqual(stateDoc.transitions);
    expect(findZone(renameId(stateDoc, 'sub', 'interno'), 'interno')).toBeDefined();
    expect(renameId(classDoc, 'Pedido', 'Orden').namespaces).toEqual([{ id: 'dominio', title: 'Dominio', classes: ['Orden', 'PedidoRepo'] }]);
  });

  it('align and nudge work on any graph kind', () => {
    const boxes: Record<string, Box> = { cliente: { x: 0, y: 0, w: 100, h: 50 }, pedido: { x: 300, y: 37, w: 100, h: 50 }, item: { x: 600, y: 9, w: 100, h: 50 } };
    expect(align(erDoc, ['cliente', 'pedido'], 'top', boxes).positions).toMatchObject({ cliente: { x: 0, y: 0 }, pedido: { x: 300, y: 0 } });
    expect(nudge(stateDoc, ['a1'], { x: 8, y: 0 }, {}).positions).toMatchObject({ a1: { x: 208, y: 0 } });
  });
});

describe('class namespaces as zones', () => {
  const nsDoc = frozen({
    type: 'class',
    classes: [{ id: 'A' }, { id: 'B' }, { id: 'C' }],
    namespaces: [
      { id: 'uno', title: 'Uno', classes: ['A', 'B'] },
      { id: 'vacio', title: 'Vacío', classes: [] },
    ],
  });
  const nsBoxes: Record<string, Box> = {
    A: { x: 0, y: 0, w: 100, h: 50 },
    B: { x: 200, y: 0, w: 100, h: 50 },
    C: { x: 400, y: 0, w: 100, h: 50 },
    vacio: { x: 600, y: 0, w: 120, h: 60 },
  };

  it('a namespace is a zone that lists its classes; classes stay nodes', () => {
    expect(findZone(nsDoc, 'uno')).toEqual({ id: 'uno', title: 'Uno', classes: ['A', 'B'] });
    expect(findZone(nsDoc, 'A')).toBeUndefined();
    expect(zoneMembers(nsDoc, 'uno')).toEqual({ nodes: ['A', 'B'], zones: [] });
    expect(zoneMembers(nsDoc, 'nada')).toBeUndefined();
    expect(containerOf(nsDoc, 'B')).toEqual({ kind: 'zone', id: 'uno' });
    expect(containerOf(nsDoc, 'C')).toEqual({ kind: 'root' });
    expect(nodeIds(nsDoc)).toEqual(['A', 'B', 'C']);
    expect(edgeEnds(nsDoc)).toEqual(['A', 'B', 'C']);
    expect(placedIds(nsDoc)).toEqual(['A', 'B', 'C', 'vacio']);
  });

  it('moveZone writes a position for each member class (and an empty namespace itself)', () => {
    const moved = moveZone(nsDoc, 'uno', { x: 10, y: 20 }, nsBoxes);
    expect(moved.positions).toEqual({ A: { x: 10, y: 20 }, B: { x: 210, y: 20 }, C: { x: 400, y: 0 }, vacio: { x: 600, y: 0 } });
    expect(moved.namespaces).toEqual(nsDoc.namespaces);
    expect(moveZone(nsDoc, 'vacio', { x: -8, y: 8 }, nsBoxes).positions).toMatchObject({ vacio: { x: 592, y: 8 } });
    expect(moveZone(nsDoc, 'nada', { x: 1, y: 1 }, nsBoxes)).toBe(nsDoc);
  });

  it('deleting a namespace keeps its classes, relations and positions', () => {
    const pinned = pinAll(nsDoc, nsBoxes);
    const out = removeSelection(pinned, { kind: 'zone', id: 'uno' });
    expect(out.namespaces).toEqual([{ id: 'vacio', title: 'Vacío', classes: [] }]);
    expect(out.classes).toEqual(nsDoc.classes);
    expect(out.positions).toEqual(pinned.positions);
    const none = removeSelection(out, { kind: 'zone', id: 'vacio' });
    expect('namespaces' in none).toBe(false);
    expect(none.positions).toEqual({ A: { x: 0, y: 0 }, B: { x: 200, y: 0 }, C: { x: 400, y: 0 } });
    expect(removeSelection(classDoc, { kind: 'zone', id: 'dominio' }).relations).toEqual(classDoc.relations);
  });

  it('reparent moves a class into, between and out of namespaces', () => {
    const into = reparent(nsDoc, 'C', { kind: 'zone', id: 'vacio' });
    expect(into.namespaces).toEqual([
      { id: 'uno', title: 'Uno', classes: ['A', 'B'] },
      { id: 'vacio', title: 'Vacío', classes: ['C'] },
    ]);
    expect(into.classes).toEqual(nsDoc.classes);
    const across = reparent(nsDoc, 'A', { kind: 'zone', id: 'vacio' });
    expect(across.namespaces).toEqual([
      { id: 'uno', title: 'Uno', classes: ['B'] },
      { id: 'vacio', title: 'Vacío', classes: ['A'] },
    ]);
    const out = reparent(nsDoc, 'B', { kind: 'root' });
    expect(containerOf(out, 'B')).toEqual({ kind: 'root' });
    expect(findZone(out, 'uno')?.classes).toEqual(['A']);
    expect(reparent(nsDoc, 'A', { kind: 'zone', id: 'uno' })).toBe(nsDoc);
    expect(reparent(nsDoc, 'C', { kind: 'root' })).toBe(nsDoc);
    expect(reparent(nsDoc, 'C', { kind: 'zone', id: 'nada' })).toBe(nsDoc);
    expect(reparent(nsDoc, 'C', { kind: 'lane', id: 'uno' })).toBe(nsDoc);
    expect(reparent(nsDoc, 'uno', { kind: 'zone', id: 'vacio' })).toBe(nsDoc);
  });

  it('a class dropped on a namespace joins it', () => {
    const { doc, selection } = addItem(nsDoc, { type: 'class', shape: 'class' }, { x: 100, y: 100 }, { kind: 'zone', id: 'vacio' });
    expect(selection).toEqual({ kind: 'node', ids: ['clase'] });
    expect(findZone(doc, 'vacio')?.classes).toEqual(['clase']);
    expect(containerOf(doc, 'clase')).toEqual({ kind: 'zone', id: 'vacio' });
  });

  it('title patch and rename work on namespaces', () => {
    expect(findZone(patchZone(nsDoc, 'uno', { title: 'Núcleo' }), 'uno')?.title).toBe('Núcleo');
    const renamed = renameId(pinAll(nsDoc, nsBoxes), 'vacio', 'otro');
    expect(findZone(renamed, 'otro')?.title).toBe('Vacío');
    expect(renamed.positions).toMatchObject({ otro: { x: 600, y: 0 } });
    expect(idError(nsDoc, 'uno', 'A')).toBe('Ya existe «A».');
    expect(renameId(nsDoc, 'uno', 'A')).toBe(nsDoc);
  });
});

describe('edits of many elements in one copy', () => {
  const BOXES: Record<string, Box> = { api: { x: 0, y: 0, w: 100, h: 40 }, db: { x: 200, y: 0, w: 100, h: 40 }, cache: { x: 400, y: 0, w: 100, h: 40 } };
  const held = frozen({ ...arch, positions: { db: { x: 10, y: 10, locked: true } }, comments: [{ id: 'q', x: 0, y: 0, text: 'x' }] });

  it('patches like one after the other, and leaves out what is not there', () => {
    const patch = { fill: 'red', title: undefined };
    const all = patchElements(held, [
      { ref: { kind: 'node', id: 'cache' }, patch },
      { ref: { kind: 'zone', id: 'inner' }, patch },
      { ref: { kind: 'edge', index: 0 }, patch },
      { ref: { kind: 'node', id: 'nobody' }, patch },
      { ref: { kind: 'part', path: 'comments.0' }, patch: { x: 5 } },
    ]);
    expect(all).toEqual(patchAt(patchEdge(patchZone(patchNode(held, 'cache', patch), 'inner', patch), 0, patch), 'comments.0', { x: 5 }));
    expect(patchElements(held, [{ ref: { kind: 'node', id: 'nobody' }, patch }])).toBe(held);
  });

  it('moves zones like one after the other: what is in two of them moves twice', () => {
    const delta = { x: 7, y: 3 };
    const all = moveZones(held, [{ id: 'gcp', delta }, { id: 'inner', delta }], BOXES);
    expect(all).toEqual(moveZone(moveZone(held, 'gcp', delta, BOXES), 'inner', delta, BOXES));
    expect(all.positions).toMatchObject({ db: { x: 10, y: 10, locked: true }, cache: { x: 414, y: 6 } });
  });

  it('reparents, unwraps and removes like one after the other', () => {
    const root = { kind: 'root' } as const;
    expect(reparentNodes(held, ['cache', 'nobody', 'db'], root)).toEqual(reparent(reparent(held, 'cache', root), 'db', root));
    expect(reparentNodes(held, ['api'], root)).toBe(held);
    expect(unwrapZones(held, ['gcp', 'inner'])).toEqual(unwrapZone(unwrapZone(held, 'gcp'), 'inner'));
    expect(removeZones(held, ['inner', 'empty'])).toEqual(removeSelection(removeSelection(held, { kind: 'zone', id: 'inner' }), { kind: 'zone', id: 'empty' }));
  });

  it('removes connections by the place that they have in the given document', () => {
    const flow = frozen({ type: 'flow', nodes: [{ id: 'a' }], edges: ['0', '1', '2', '3'].map((label) => ({ from: 'a', to: 'a', label })) });
    expect(removeEdges(flow, [0, 2, 2, 9])).toMatchObject({ edges: [{ label: '1' }, { label: '3' }] });
    expect(removeEdges(flow, [-1, 9])).toBe(flow);
  });

  it('gives sizes to boxes, locked ones too, and pins the others', () => {
    const next = resizeNodes(held, [{ id: 'db', box: { x: 20, y: 30, w: 150.4, h: 9_999 } }], BOXES);
    expect(findNode(next, 'db')).toMatchObject({ w: 150, h: 4000 });
    expect(next.positions).toEqual({ api: { x: 0, y: 0 }, cache: { x: 400, y: 0 }, db: { x: 20, y: 30, locked: true } });
  });

  it('goes through the document once, not once for each element', () => {
    const count = 4000;
    const nodes = Array.from({ length: count }, (_, i) => ({ id: `n${i}`, title: 'N' }));
    let reads = 0;
    const counted = nodes.map((node) => new Proxy(node, { get: (target, key) => (key === 'id' && reads++, Reflect.get(target, key)) }));
    unlocked({ type: 'architecture', nodes: counted, edges: [] }, nodes.map(({ id }) => id));
    expect(reads).toBeLessThan(count * 10);
  });
});
