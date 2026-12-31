import { dslTexts } from '../../i18n/dsl.js';
import { latencyProblem } from '../../model/data/trace-rules.js';
import { METER_KINDS } from '../../model/data/types.js';
import { ENDPOINT_WORD, areWritableEndpoints, isEndpointLine, readEndpoint, writeEndpoints } from '../endpoint.js';
import { addsBefore, arrowHint, nearHint, usesInstead, type Hint } from '../hints.js';
import { formatWord, looksLikeArrow, quote, type SourceLine, type Token } from '../lexer.js';
import { isArrowTok, type Path } from '../context.js';
import type { DocParser, DocWriter, Family } from '../document.js';
import { list, type FieldTable, type JsonObject } from '../values.js';
import { ARCH_KINDS, ARCH_VARIANTS, BPMN_MARKERS, EDGE_KINDS, EDGE_MARKERS, EDGE_ROUTES, EDGE_SIDES, FLOW_NODE_KINDS, SHAPE_COLORS, STATE_KINDS, STATUSES, ZONE_KINDS, includes } from '../vocab.js';
import { readLinks, writeLinks, type WrittenLink } from './links.js';
import { CARGO_FIELDS, MOTION_FIELDS, PAINT_FIELDS, STROKE_FIELDS, TEXT_FIELDS, asRecord, declLine, idOf, join, readDeclTail, readLinkTail, writeGrouped } from './shared.js';
import { listOf } from '../../model/read-json.js';

/** `color` also takes a free `"#rrggbb"`. */
const EDGE: FieldTable = {
  kind: { enum: EDGE_KINDS },
  label: 'str',
  class: 'idOrIds',
  route: { enum: EDGE_ROUTES },
  ...STROKE_FIELDS,
  color: { enum: SHAPE_COLORS },
  start: { enum: EDGE_MARKERS },
  end: { enum: EDGE_MARKERS },
  fromCard: 'str',
  toCard: 'str',
  fromRole: 'str',
  toRole: 'str',
  ...MOTION_FIELDS,
  ...CARGO_FIELDS,
  via: 'points',
  exit: { enum: EDGE_SIDES },
  enter: { enum: EDGE_SIDES },
  labelAt: 'num',
};
/** `latency` is `latencyMs` in the data. */
const EDGE_3: FieldTable = { latency: 'ms', body: 'str' };
const EDGE_ARROWS: Record<string, JsonObject> = { '->': {}, '-->': {}, '<->': { kind: 'both' } };

/** `a -> b : label [attrs]`, shared by flow, architecture and state. */
function readEdge(doc: DocParser, line: SourceLine, key: string, what: string, fields: FieldTable): void {
  const t = line.tokens;
  const edges = list(doc.data, key);
  const path: Path = [key, edges.length];
  const arrow = t[1]?.value ?? '';
  const sugar = EDGE_ARROWS[arrow];
  const from = idOf(t[0]);
  const to = idOf(t[2]);
  if (!sugar || from === undefined || to === undefined) {
    if (sugar) doc.error(line, dslTexts().graph.incompleteEdge, t[1]);
    else doc.error(line, dslTexts().graph.badArrowHere(arrow), t[1], undefined, [], [arrowHint(t[1], '->', '<->')]);
    return;
  }
  const edge: JsonObject = { from, to, ...sugar };
  doc.mark(path, line);
  doc.mark([...path, 'from'], line, t[0]);
  doc.mark([...path, 'to'], line, t[2]);
  if (sugar.kind !== undefined) doc.mark([...path, 'kind'], line, t[1]);
  readLinkTail(doc, line, 3, edge, path, doc.hasData ? { ...doc.dress(fields, 'edge'), ...EDGE_3 } : doc.dress(fields, 'edge'), what);
  if (doc.hasData && edge.latency !== undefined) {
    edge.latencyMs = edge.latency;
    delete edge.latency;
    doc.markAs([...path, 'latencyMs'], [...path, 'latency']);
  }
  edges.push(edge);
}

const readEdges = (doc: DocParser, line: SourceLine, key: string, what: string, fields: FieldTable = EDGE): void => readLinks(doc, line, key, (own) => readEdge(doc, own, key, what, fields));

function writeEdges(w: DocWriter, key: string, fields: FieldTable = EDGE): void {
  const edges = listOf(w.data[key]);
  if (edges.length === 0) return;
  w.blank();
  const links = edges.map((e): WrittenLink => {
    const edge = asRecord(e);
    const { latencyMs, ...rest } = edge;
    const isTimed = w.hasData && latencyProblem(latencyMs) === undefined;
    return { link: isTimed ? { ...rest, latency: latencyMs } : edge, ...(edge.kind === 'both' ? { arrow: '<->', skip: ['kind'] } : { arrow: '->' }) };
  });
  writeLinks(w, links, w.hasData ? { ...w.dress(fields, 'edge'), ...EDGE_3 } : fields);
}

/** Declaration head: `keyword [id]` or a bare `id`; returns the id and where the label starts. */
function declHead(doc: DocParser, line: SourceLine, kinds: readonly string[], defaultId: boolean): { kind?: string; id?: string; from: number } | undefined {
  const t = line.tokens;
  const first = t[0];
  if (first?.kind === 'word' && (kinds.includes(first.value) || first.value === 'node')) {
    const kind = first.value === 'node' ? undefined : first.value;
    const next = t[1];
    if (next?.kind === 'word' || (next?.kind === 'str' && (t[2]?.kind === 'str' || first.value === 'node'))) return { kind, id: next.value, from: 2 };
    if (kind !== undefined && defaultId) return { kind, id: kind, from: 1 };
    doc.error(line, dslTexts().graph.missingIdAfter(first.value), first);
    return undefined;
  }
  if (!first || first.kind === 'punct') {
    doc.error(line, dslTexts().graph.expectedIdOrEdge, first);
    return undefined;
  }
  const second = t[1];
  if (second?.kind === 'word' && looksLikeArrow(second.value)) {
    doc.error(line, dslTexts().graph.badArrow(second.value), second, undefined, [], [arrowHint(second, '->', '<->')]);
    return undefined;
  }
  return { id: first.value, from: 1 };
}

/* ---------- flow ---------- */

const FLOW_NODE: FieldTable = { label: 'str', kind: { enum: FLOW_NODE_KINDS }, marker: { enum: BPMN_MARKERS }, tech: 'str', sub: 'str', icon: 'str', status: { enum: STATUSES }, w: 'num', h: 'num', ...PAINT_FIELDS, ...TEXT_FIELDS };
const FLOW_NODE_4: FieldTable = { ...FLOW_NODE, as: 'str' };
const FLOW_NODE_6: FieldTable = { ...FLOW_NODE_4, parts: 'any' };
const LANE: FieldTable = { title: 'str', nodes: 'strs' };

function flowStatement(doc: DocParser, line: SourceLine, lane: JsonObject | undefined): void {
  doc.consume(line);
  const t = line.tokens;
  if (isArrowTok(t[1])) readEdges(doc, line, 'edges', dslTexts().what.connection);
  else if (t[0]?.kind === 'word' && t[0].value === 'lane') {
    if (lane) doc.error(line, dslTexts().graph.nestedLane, t[0]);
    const lanes = list(doc.data, 'lanes');
    const path: Path = ['lanes', lanes.length];
    const id = idOf(t[1]);
    const obj: JsonObject = { id: id ?? '', title: '', nodes: [] };
    if (id === undefined) doc.error(line, dslTexts().graph.missingLaneId, t[0]);
    doc.mark(path, line);
    doc.mark([...path, 'id'], line, t[id === undefined ? 0 : 1]);
    readDeclTail(doc, line, 2, obj, path, 'title', doc.dress(LANE, 'zone'), dslTexts().what.lane, true);
    lanes.push(obj);
    for (const child of line.children) flowStatement(doc, child, obj);
    return;
  } else {
    const head = declHead(doc, line, FLOW_NODE_KINDS, true);
    if (head?.id !== undefined) {
      const nodes = list(doc.data, 'nodes');
      const path: Path = ['nodes', nodes.length];
      let { id, kind } = head;
      if (kind === undefined && t[0]?.kind === 'word' && id.endsWith('?') && id.length > 1) {
        id = id.slice(0, -1);
        kind = 'decision';
      }
      const node: JsonObject = { id };
      if (kind !== undefined) node.kind = kind;
      doc.mark(path, line);
      doc.mark([...path, 'id'], line, t[head.from - 1]);
      readDeclTail(doc, line, head.from, node, path, 'label', doc.dress(doc.hasSix ? FLOW_NODE_6 : doc.hasFour ? FLOW_NODE_4 : FLOW_NODE, 'node'), dslTexts().what.node, true);
      nodes.push(node);
      if (lane) list(lane, 'nodes').push(id);
    }
  }
  for (const child of line.children) flowStatement(doc, child, lane);
}

/** After the word of its kind, a name between quotes alone is read as a label. */
const readsAsLabel = (id: string, label: unknown): boolean => typeof label !== 'string' && formatWord(id) !== id;

function flowNodeLine(w: DocWriter, n: Record<string, unknown>): string {
  const id = typeof n.id === 'string' ? n.id : '';
  const kind = includes(FLOW_NODE_KINDS, n.kind) && !readsAsLabel(id, n.label) ? n.kind : undefined;
  const table = w.dress(w.hasSix ? FLOW_NODE_6 : w.hasFour ? FLOW_NODE_4 : FLOW_NODE, 'node');
  if (kind !== undefined) {
    const idPart = id === kind ? undefined : formatWord(id);
    return declLine([kind, idPart], n.label, n, table, { labelKey: 'label', skip: ['id', 'kind'] }, w.pos(n.id));
  }
  const prefix = w.isReserved(id) || typeof n.id !== 'string' ? 'node' : undefined;
  // Without quotes, the `?` says that it is a decision, also after `node`.
  return declLine([prefix, id.endsWith('?') ? quote(id) : formatWord(id)], n.label, n, table, { labelKey: 'label', skip: ['id'] }, w.pos(n.id));
}

export const flow: Family = {
  directives: {},
  bodyKeys: ['nodes', 'edges', 'lanes', 'positions'],
  optionalLists: ['lanes', 'nodes'],
  positions: true,
  keywords: ['lane', ...FLOW_NODE_KINDS],
  parse(lines, doc) {
    list(doc.data, 'edges');
    for (const line of lines) flowStatement(doc, line, undefined);
  },
  write(w) {
    const laneLine = (l: Record<string, unknown>, explicit: boolean): string =>
      join('lane', formatWord(String(l.id)), declLine([], l.title, l, w.dress(LANE, 'zone'), { labelKey: 'title', skip: ['id', ...(explicit ? [] : ['nodes'])] }), w.pos(l.id));
    writeGrouped(
      listOf(w.data.nodes),
      listOf(w.data.lanes),
      'nodes',
      (n, depth) => w.line(depth, flowNodeLine(w, n)),
      (l, explicit) => w.line(0, laneLine(l, explicit)),
    );
    writeEdges(w, 'edges');
  },
};

/* ---------- architecture ---------- */

const ARCH_NODE: FieldTable = {
  title: 'str',
  kind: { enum: ARCH_KINDS },
  tech: 'str',
  stereotype: 'str',
  lines: 'strs',
  icon: 'str',
  variant: { enum: ARCH_VARIANTS },
  box3d: 'bool',
  status: { enum: STATUSES },
  width: 'num',
  w: 'num',
  h: 'num',
  source: 'str',
  ...PAINT_FIELDS,
  ...TEXT_FIELDS,
};
/** What shows data; `endpoints` goes in its own lines (endpoint.ts), and here when they cannot say it. */
const ARCH_NODE_3: FieldTable = {
  ...ARCH_NODE,
  table: 'str',
  show: 'strs',
  rows: 'num',
  meter: 'str',
  meterAs: { enum: METER_KINDS },
  value: 'num',
  warn: 'num',
  crit: 'num',
  max: 'num',
  unit: 'str',
  endpoints: 'any',
};
const ARCH_NODE_4: FieldTable = { ...ARCH_NODE_3, as: 'str' };
const ARCH_NODE_6: FieldTable = { ...ARCH_NODE_4, parts: 'any' };
const ARCH_EDGE: FieldTable = { ...EDGE, evidence: 'strs' };
const ZONE: FieldTable = { title: 'str', kind: { enum: ZONE_KINDS }, note: 'str', nodes: 'any', zones: 'any' };

interface Box {
  node: JsonObject;
  path: Path;
}

/** `box` is the one whose line has this one under it. */
function archStatement(doc: DocParser, line: SourceLine, owner: JsonObject, ownerPath: Path, box?: Box): void {
  if (doc.hasData && isEndpointLine(line)) {
    readEndpoint(doc, line, box?.node, box?.path ?? []);
    return;
  }
  doc.consume(line);
  let made: Box | undefined;
  const t = line.tokens;
  if (isArrowTok(t[1])) readEdges(doc, line, 'edges', dslTexts().what.connection, ARCH_EDGE);
  else if (t[0]?.kind === 'word' && t[0].value === 'zone') {
    const zones = list(owner, 'zones');
    const path: Path = [...ownerPath, 'zones', zones.length];
    const id = idOf(t[1]);
    if (id === undefined) doc.error(line, dslTexts().graph.missingZoneId, t[0]);
    const zone: JsonObject = { id: id ?? '', title: '' };
    doc.mark(path, line);
    doc.mark([...path, 'id'], line, t[id === undefined ? 0 : 1]);
    readDeclTail(doc, line, 2, zone, path, 'title', doc.dress(ZONE, 'zone'), dslTexts().what.zone, true);
    zones.push(zone);
    for (const child of line.children) archStatement(doc, child, zone, path);
    return;
  } else {
    const head = declHead(doc, line, [], false);
    if (head?.id !== undefined) {
      const nodes = list(owner, 'nodes');
      const path: Path = [...ownerPath, 'nodes', nodes.length];
      const node: JsonObject = { id: head.id };
      doc.mark(path, line);
      doc.mark([...path, 'id'], line, t[head.from - 1]);
      readDeclTail(doc, line, head.from, node, path, 'title', doc.dress(doc.hasSix ? ARCH_NODE_6 : doc.hasFour ? ARCH_NODE_4 : doc.hasData ? ARCH_NODE_3 : ARCH_NODE, 'node'), dslTexts().what.node, true);
      nodes.push(node);
      made = { node, path };
    }
  }
  for (const child of line.children) archStatement(doc, child, owner, ownerPath, made);
}

function writeArchLevel(w: DocWriter, owner: Record<string, unknown>, depth: number): void {
  for (const raw of listOf(owner.nodes)) {
    const n = asRecord(raw);
    const id = typeof n.id === 'string' ? n.id : '';
    const prefix = w.isReserved(id) || typeof n.id !== 'string' || (w.hasData && id === ENDPOINT_WORD) ? 'node' : undefined;
    const endpoints = w.hasData && areWritableEndpoints(n.endpoints) ? n.endpoints : [];
    const table = w.dress(w.hasSix ? ARCH_NODE_6 : w.hasFour ? ARCH_NODE_4 : w.hasData ? ARCH_NODE_3 : ARCH_NODE, 'node');
    w.line(depth, declLine([prefix, formatWord(id)], n.title, n, table, { labelKey: 'title', skip: ['id', ...(endpoints.length > 0 ? ['endpoints'] : [])] }, w.pos(n.id)));
    writeEndpoints(w, endpoints, depth + 1);
  }
  for (const raw of listOf(owner.zones)) {
    const z = asRecord(raw);
    w.line(depth, declLine(['zone', formatWord(String(z.id))], z.title, z, w.dress(ZONE, 'zone'), { labelKey: 'title', skip: ['id'], structural: ['nodes', 'zones'] }, w.pos(z.id)));
    writeArchLevel(w, z, depth + 1);
  }
}

export const architecture: Family = {
  directives: {},
  bodyKeys: ['nodes', 'zones', 'edges', 'positions'],
  optionalLists: ['nodes', 'zones'],
  positions: true,
  keywords: ['zone'],
  parse(lines, doc) {
    list(doc.data, 'edges');
    for (const line of lines) archStatement(doc, line, doc.data, []);
  },
  write(w) {
    writeArchLevel(w, w.data, 0);
    writeEdges(w, 'edges', ARCH_EDGE);
  },
};

/* ---------- state ---------- */

const STATE: FieldTable = {
  label: 'str',
  kind: { enum: STATE_KINDS },
  entry: 'str',
  exit: 'str',
  do: 'str',
  note: 'str',
  status: { enum: STATUSES },
  w: 'num',
  h: 'num',
  ...PAINT_FIELDS,
  ...TEXT_FIELDS,
  states: 'any',
};
const STATE_4: FieldTable = { ...STATE, as: 'str' };
const STATE_6: FieldTable = { ...STATE_4, parts: 'any' };
const STATE_KEYWORDS = STATE_KINDS.filter((k) => k !== 'state');

/** `decision ok "Enough?"` has the word of another diagram, and `ok "Enough?"` has none. */
function stateHint([first, second]: readonly Token[]): Hint | undefined {
  if (!first || first.kind === 'punct') return undefined;
  return nearHint(first, ['state', ...STATE_KEYWORDS]) ?? (second?.kind === 'word' ? usesInstead(first, 'state') : addsBefore(first, 'state', 'state '));
}

function stateStatement(doc: DocParser, line: SourceLine, owner: JsonObject, ownerPath: Path): void {
  doc.consume(line);
  const t = line.tokens;
  if (isArrowTok(t[1])) readEdges(doc, line, 'transitions', dslTexts().what.transition);
  else {
    const isState = t[0]?.kind === 'word' && t[0].value === 'state';
    const head = isState
      ? idOf(t[1]) !== undefined
        ? { id: idOf(t[1]) ?? '', from: 2, kind: undefined }
        : undefined
      : t[0]?.kind === 'word' && STATE_KEYWORDS.includes(t[0].value as (typeof STATE_KEYWORDS)[number])
        ? declHead(doc, line, STATE_KEYWORDS, true)
        : undefined;
    if (!head && isState) doc.error(line, dslTexts().graph.missingStateId, t[0]);
    else if (!head) doc.error(line, dslTexts().graph.expectedState(STATE_KEYWORDS.join(', '), t[0]?.value ?? ''), t[0], undefined, [], [stateHint(t)]);
    if (head?.id !== undefined) {
      const states = list(owner, 'states');
      const path: Path = [...ownerPath, 'states', states.length];
      const node: JsonObject = { id: head.id };
      if (head.kind !== undefined) node.kind = head.kind;
      doc.mark(path, line);
      doc.mark([...path, 'id'], line, t[head.from - 1]);
      readDeclTail(doc, line, head.from, node, path, 'label', doc.dress(doc.dress(doc.hasSix ? STATE_6 : doc.hasFour ? STATE_4 : STATE, 'node'), 'zone'), dslTexts().what.state, true);
      states.push(node);
      for (const child of line.children) stateStatement(doc, child, node, path);
      return;
    }
  }
  for (const child of line.children) stateStatement(doc, child, owner, ownerPath);
}

function writeStates(w: DocWriter, owner: Record<string, unknown>, depth: number): void {
  for (const raw of listOf(owner.states)) {
    const s = asRecord(raw);
    const id = String(s.id);
    const kind = includes(STATE_KEYWORDS, s.kind) && !readsAsLabel(id, s.label) ? s.kind : undefined;
    const parts = kind !== undefined ? [kind, id === kind ? undefined : formatWord(id)] : ['state', formatWord(id)];
    const skip = kind !== undefined ? ['id', 'kind'] : ['id'];
    w.line(depth, declLine(parts, s.label, s, w.dress(w.dress(w.hasSix ? STATE_6 : w.hasFour ? STATE_4 : STATE, 'node'), 'zone'), { labelKey: 'label', skip, structural: ['states'] }, w.pos(s.id)));
    writeStates(w, s, depth + 1);
  }
}

export const state: Family = {
  directives: {},
  bodyKeys: ['states', 'transitions', 'positions'],
  optionalLists: ['transitions'],
  positions: true,
  keywords: ['state', ...STATE_KEYWORDS],
  parse(lines, doc) {
    list(doc.data, 'states');
    for (const line of lines) stateStatement(doc, line, doc.data, []);
  },
  write(w) {
    writeStates(w, w.data, 0);
    writeEdges(w, 'transitions');
  },
};

