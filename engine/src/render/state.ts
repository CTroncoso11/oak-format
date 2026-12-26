import type { RenderedDiagram, StateNode, StateSpec } from '../types.js';
import { dataBox, esc, legendHtml, r, svgDoc, type LegendItem, type Point } from '../svg.js';
import { measure } from '../text.js';
import { holdShadows, layoutGraph, warningsOf, type Box, type LayoutEdgeIn, type LayoutItem } from './graph.js';
import { routeContext, routeFromContext, type Obstacle } from './route.js';
import { checkEdgeEnds, edgeInputs, edgeLegend, prepareEdges, renderEdges, withMarks } from './edges.js';
import { nodeGroup, withEffects } from './effects.js';
import { center } from './geometry.js';
import { straightLanding, turnIn, type Turns } from './turn.js';
import { turnOf } from './turned.js';
import { drawState, statePaint } from './nodes/state.js';
import { drawComposite, drawNote, noteMetrics } from './state-shapes.js';
import { compositePadTop, stateMetrics, stateTitleStyle, type StateMetrics } from '../size/state.js';
import { serverTexts } from '../i18n/server.js';

const NOTE_SUFFIX = '__note';
const CENTERED = new Set<StateNode['kind']>(['start', 'end', 'choice', 'history']);

interface Registry {
  states: Map<string, StateNode>;
  composites: Map<string, StateNode>;
  metrics: Map<string, StateMetrics>;
  notes: Map<string, StateNode>;
  members: Map<string, string[]>;
}

function clip(b: Box, toward: Point): Point {
  const c = center(b);
  const dx = toward.x - c.x;
  const dy = toward.y - c.y;
  const t = Math.min(dx === 0 ? Infinity : b.width / 2 / Math.abs(dx), dy === 0 ? Infinity : b.height / 2 / Math.abs(dy));
  return Number.isFinite(t) ? { x: c.x + dx * t, y: c.y + dy * t } : c;
}

/** A composite is never turned. */
const unturned = (s: StateNode): StateNode => ({ ...s, rotate: undefined });

function legend(spec: StateSpec, reg: Registry): LegendItem[] {
  const all = [...reg.states.values(), ...reg.composites.values()];
  const kinds = new Set(all.map((s) => s.kind));
  const glyph = (body: string): string => `<svg viewBox="0 0 36 12">${body}</svg>`;
  const items: LegendItem[] = [{ html: glyph('<rect class="sm-state" x="2" y="1" width="30" height="10" rx="5"/>'), label: 'Estado' }];
  if (reg.composites.size > 0) items.push({ html: glyph('<rect class="sm-comp" x="2" y="1" width="30" height="10" rx="3"/><path class="sm-band" d="M2 4V3.5Q2 1 4.5 1H29.5Q32 1 32 3.5V4Z"/>'), label: 'Estado compuesto' });
  if (kinds.has('choice')) items.push({ html: glyph('<path class="dec" d="M18 1L24 6L18 11L12 6Z"/>'), label: 'Decisión' });
  if (kinds.has('fork') || kinds.has('join')) items.push({ html: glyph('<rect class="bar" x="4" y="4.5" width="28" height="3" rx="1"/>'), label: 'Bifurcación / unión' });
  if (kinds.has('history')) items.push({ html: glyph('<circle class="sm-hist" cx="18" cy="6" r="5"/><text x="18" y="8.3" class="sm-hist-t sm-hist-mini" text-anchor="middle">H</text>'), label: 'Historial' });
  items.push(...edgeLegend(spec.transitions).filter((i) => !i.html.includes('e-flow')));
  if (all.some((s) => s.status === 'prop')) items.push({ html: glyph('<rect class="n-prop" x="2" y="1" width="30" height="10" rx="5"/>'), label: 'Estado propuesto' });
  if (all.some((s) => s.status === 'risk')) items.push({ html: glyph('<rect class="n-risk" x="2" y="1" width="30" height="10" rx="5"/>'), label: 'Estado en riesgo' });
  return items;
}

export async function renderState(spec: StateSpec): Promise<RenderedDiagram> {
  const horizontal = (spec.direction ?? 'right') === 'right';
  const reg: Registry = { states: new Map(), composites: new Map(), metrics: new Map(), notes: new Map(), members: new Map() };
  const noteEdges: LayoutEdgeIn[] = [];
  const turns: Turns = {};
  const degree = new Map<string, number>();
  for (const t of spec.transitions) {
    degree.set(`${t.from}:out`, (degree.get(`${t.from}:out`) ?? 0) + 1);
    degree.set(`${t.to}:in`, (degree.get(`${t.to}:in`) ?? 0) + 1);
  }
  const taken = (id: string): boolean => reg.states.has(id) || reg.composites.has(id);

  const register = (s: StateNode): LayoutItem[] => {
    if (taken(s.id)) throw new Error(serverTexts().render.duplicateId(s.id));
    let item: LayoutItem;
    if (s.states.length > 0) {
      reg.composites.set(s.id, s);
      const children = s.states.flatMap(register);
      reg.members.set(s.id, children.flatMap((c) => (c.kind === 'leaf' ? [c.id] : [c.id, ...(reg.members.get(c.id) ?? [])])));
      item = { kind: 'group', id: s.id, padTop: compositePadTop(s), minWidth: measure(s.label ?? s.id, stateTitleStyle(s)) + 32, children };
    } else {
      reg.states.set(s.id, s);
      const fan = Math.max(degree.get(`${s.id}:in`) ?? 0, degree.get(`${s.id}:out`) ?? 0);
      const m = stateMetrics(s, horizontal, fan);
      reg.metrics.set(s.id, m);
      const turn = turnOf(s, m, m);
      if (turn) turns[s.id] = turn;
      item = { kind: 'leaf', id: s.id, width: m.width, height: m.height, turn };
    }
    if (!s.note) return [item];
    const noteId = `${s.id}${NOTE_SUFFIX}`;
    const nm = noteMetrics(s.note);
    reg.notes.set(noteId, s);
    noteEdges.push({ id: `n${noteEdges.length}`, from: s.id, to: noteId });
    return [item, { kind: 'leaf', id: noteId, width: nm.width, height: nm.height }];
  };

  const items = spec.states.flatMap(register);
  checkEdgeEnds(spec.transitions, new Set([...reg.states.keys(), ...reg.composites.keys()]));
  const edges = withMarks(prepareEdges(spec.transitions), spec);
  const inputs = edgeInputs(edges);
  const pinnedMode = !!spec.positions && Object.keys(spec.positions).length > 0;
  const placed = await layoutGraph(items, [...inputs, ...noteEdges], horizontal ? 'right' : 'down', spec.aspect, spec.positions);
  const layout = holdShadows(placed, [...reg.states.values(), ...[...reg.composites.values()].map(unturned)]);

  const endpoints = new Set(spec.transitions.flatMap((t) => [t.from, t.to]));
  const leaves = new Map<string, Box>();
  for (const id of [...reg.states.keys(), ...reg.notes.keys()]) {
    const b = layout.boxes.get(id);
    if (b) leaves.set(id, b);
  }
  const obstacles: Obstacle[] = [];
  for (const [id, c] of reg.composites) {
    const b = layout.boxes.get(id);
    if (!b) continue;
    const band = { x: b.x, y: b.y, width: b.width, height: compositePadTop(c) - 8 };
    if (endpoints.has(id)) leaves.set(id, band);
    else obstacles.push({ box: band, members: new Set(reg.members.get(id) ?? []) });
  }
  const centered = new Set([...reg.states.values()].filter((s) => CENTERED.has(s.kind)).map((s) => s.id));
  const route = routeContext(inputs, leaves, obstacles, centered, turns);
  const routed = pinnedMode ? { ...layout, edges: routeFromContext(route) } : layout;

  let zones = '';
  const drawZones = (list: StateNode[]): void => {
    for (const s of list) {
      if (s.states.length === 0) continue;
      const b = layout.boxes.get(s.id);
      const look = statePaint(s);
      if (b) zones += `<g class="oak-zone" data-id="${esc(s.id)}" ${dataBox(b)}${look.attrs}>${withEffects(unturned(s), b, drawComposite(s, b) + look.defs)}</g>`;
      drawZones(s.states);
    }
  };
  drawZones(spec.states);

  let nodes = '';
  for (const [id, s] of reg.states) {
    const b = layout.boxes.get(id);
    const m = reg.metrics.get(id);
    if (b && m) nodes += nodeGroup(s, b, statePaint(s, m.geom), drawState(s, m, b));
  }
  let links = '';
  for (const [noteId, s] of reg.notes) {
    const b = layout.boxes.get(noteId);
    const owner = layout.boxes.get(s.id);
    if (!b || !owner || !s.note) continue;
    const turn = turnIn(turns, s.id);
    const a = turn ? straightLanding(center(b), center(owner), owner, turn) : clip(owner, center(b));
    const z = clip(b, center(owner));
    links += `<path class="sm-note-link" d="M${r(a.x)} ${r(a.y)}L${r(z.x)} ${r(z.y)}"/>`;
    nodes += `<g class="oak-node" data-id="${esc(noteId)}" ${dataBox(b)}>${drawNote(s.note, b)}</g>`;
  }

  const { lines, labels } = renderEdges(edges, routed);
  const width = Math.ceil(layout.width);
  const height = Math.ceil(layout.height);
  return {
    svg: svgDoc(width, height, zones + links + lines + nodes + labels, { x: layout.x, y: layout.y, kind: 'state', route }),
    width,
    height,
    legend: spec.legend ? legendHtml(legend(spec, reg)) : '',

    ...warningsOf(layout),
  };
}
