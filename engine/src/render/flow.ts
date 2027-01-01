import type { Edge, FlowLane, FlowNode, FlowSpec, RenderedDiagram } from '../types.js';
import { ICONS, dataBox, esc, legendHtml, r, svgDoc, text, type LegendItem, type Point } from '../svg.js';
import { measure } from '../text.js';
import { allPinned, bounds, holdShadows, layoutGraph, linesRoom, pinned, routeContext, unplaced, warningsOf, type Box, type LaidEdge, type Layout, type LayoutItem, type Positions } from './graph.js';
import { hasManualPath, routeFromContext, type Obstacle } from './route.js';
import { edgeInputs, edgeLegend, labelSize, prepareEdges, renderEdges, withLabelLooks, withMarks, type PreparedEdge } from './edges.js';
import { nodeGroup } from './effects.js';
import { lookAt, placedLines } from './place.js';
import { isTitleOut, titleBox, titleOver } from './zone-title.js';
import { reachFigures, type FreeLine } from './figure-ends.js';
import { footprint, footprints, landEnds, turnIn, type TurnedEnd, type Turns } from './turn.js';
import { tidied } from './tidy.js';
import { outlinesOf, turnOf } from './turned.js';
import { drawFlowNode, flowPaint } from './nodes/flow.js';
import { flowMetrics, type FlowMetrics } from '../size/flow.js';
import { flowIssues } from '../analysis/names/graphs.js';
import { refuseWrong } from '../analysis/names/refuse.js';
import type { PieceLooks } from '../specs/dress.js';
import { serverTexts } from '../i18n/server.js';
import { latencySuffix, latencyText } from './latency.js';
import { COMPOSITE_TITLE } from '../size/state.js';

function guard(e: Edge, nodes: Map<string, FlowNode>): string | undefined {
  if (!e.label) return undefined;
  const from = nodes.get(e.from);
  if (from?.kind !== 'decision') return e.label;
  // The latency that `withLatency` joined is not part of the condition.
  if (e.latencyMs !== undefined && e.label === latencyText(e.latencyMs)) return e.label;
  const suffix = e.latencyMs === undefined ? '' : latencySuffix(e.latencyMs);
  const tail = e.label.endsWith(suffix) ? suffix : '';
  const condition = e.label.slice(0, e.label.length - tail.length);
  return /^\[.*\]$/.test(condition) ? e.label : `[${condition}]${tail}`;
}

const LANE_GAP = 26;
const LANE_HEAD = 30;
const LANE_INSET = 6;

interface LaneLayout {
  layout: Layout;
  laneBoxes: Map<string, Box>;
}

function shift(b: Box, dx: number, dy: number): Box {
  return { ...b, x: b.x + dx, y: b.y + dy };
}

function blocked(x: number, y1: number, y2: number, obstacles: Box[]): boolean {
  const top = Math.min(y1, y2);
  const bottom = Math.max(y1, y2);
  return obstacles.some((o) => x > o.x - 6 && x < o.x + o.width + 6 && bottom > o.y && top < o.y + o.height);
}

function freeColumn(b: Box, y1: number, y2: number, obstacles: Box[]): number | undefined {
  const cx = b.x + b.width / 2;
  return [cx, b.x + b.width - 14, b.x + 14].find((x) => !blocked(x, y1, y2, obstacles));
}

function sideColumn(b: Box, y1: number, y2: number, obstacles: Box[]): number {
  for (let dx = 14; dx < 300; dx += 8) if (!blocked(b.x + b.width + dx, y1, y2, obstacles)) return b.x + b.width + dx;
  for (let dx = 14; dx < 300; dx += 8) if (!blocked(b.x - dx, y1, y2, obstacles)) return b.x - dx;
  return b.x + b.width + 14;
}

/** `over`: what the title of the lane of the start takes over it. */
function crossRoute(s: Box, t: Box, sLane: Box, tLane: Box, sObs: Box[], tObs: Box[], over: number): Point[] {
  const down = tLane.y > sLane.y;
  const midY = down ? sLane.y + sLane.height + LANE_GAP / 2 : sLane.y - over - LANE_GAP / 2;
  const sEdgeY = down ? s.y + s.height : s.y;
  const tEdgeY = down ? t.y : t.y + t.height;
  const pts: Point[] = [];

  const sx = freeColumn(s, sEdgeY, midY, sObs);
  if (sx !== undefined) {
    pts.push({ x: sx, y: sEdgeY }, { x: sx, y: midY });
  } else {
    const col = sideColumn(s, s.y + s.height / 2, midY, sObs);
    const exitX = col > s.x ? s.x + s.width : s.x;
    pts.push({ x: exitX, y: s.y + s.height / 2 }, { x: col, y: s.y + s.height / 2 }, { x: col, y: midY });
  }

  const tx = freeColumn(t, midY, tEdgeY, tObs);
  if (tx !== undefined) {
    pts.push({ x: tx, y: midY }, { x: tx, y: tEdgeY });
  } else {
    const col = sideColumn(t, midY, t.y + t.height / 2, tObs);
    const entryX = col > t.x ? t.x + t.width : t.x;
    pts.push({ x: col, y: midY }, { x: col, y: t.y + t.height / 2 }, { x: entryX, y: t.y + t.height / 2 });
  }
  return pts;
}

async function stackedLanes(
  lanes: FlowLane[],
  edges: PreparedEdge[],
  leaf: (id: string) => LayoutItem,
  aspect: number | undefined,
  turns: Turns,
  looks: PieceLooks | undefined,
): Promise<LaneLayout> {
  const over = (id: string): number => titleOver(lookAt(looks, id));
  const laneOf = new Map<string, string>();
  for (const lane of lanes) for (const id of lane.nodes) laneOf.set(id, lane.id);

  const parts = await Promise.all(
    lanes.map(async (lane) => {
      const own = edges.filter((e) => laneOf.get(e.from) === lane.id && laneOf.get(e.to) === lane.id);
      const layout = await layoutGraph(lane.nodes.map(leaf), edgeInputs(own), 'right', aspect ? aspect * lanes.length : undefined);
      return { lane, layout };
    }),
  );

  const width = Math.max(...parts.map((p) => p.layout.width)) + LANE_INSET * 2;
  const boxes = new Map<string, Box>();
  const laid = new Map<string, LaidEdge>();
  const laneBoxes = new Map<string, Box>();
  let y = 0;
  for (const { lane, layout } of parts) {
    y += lane.title ? over(lane.id) : 0;
    const head = hasTitleInside(lane, looks) ? LANE_HEAD : 4;
    const laneBox: Box = { x: 0, y, width, height: layout.height + head + LANE_INSET };
    laneBoxes.set(lane.id, laneBox);
    const dx = LANE_INSET;
    const dy = y + head;
    for (const [id, b] of layout.boxes) boxes.set(id, shift(b, dx, dy));
    for (const [id, e] of layout.edges) {
      laid.set(id, { id, points: e.points.map((p) => ({ x: p.x + dx, y: p.y + dy })), label: e.label ? shift(e.label, dx, dy) : undefined });
    }
    y += laneBox.height + LANE_GAP;
  }

  const rooms = footprints(boxes, turns);
  const crossing = new Map<string, FreeLine & { e: PreparedEdge; ends: [TurnedEnd, TurnedEnd]; sLane: Box }>();
  for (const e of edges) {
    const sl = laneOf.get(e.from);
    const tl = laneOf.get(e.to);
    if (!sl || !tl || sl === tl) continue;
    const s = boxes.get(e.from);
    const t = boxes.get(e.to);
    const sLane = laneBoxes.get(sl);
    const tLane = laneBoxes.get(tl);
    if (!s || !t || !sLane || !tLane) continue;
    const obstacles = (lane: string, self: string): Box[] =>
      [...laneOf.entries()].filter(([id, l]) => l === lane && id !== self).flatMap(([id]) => rooms.get(id) ?? []);
    const [from, to] = [{ box: s, turn: turnIn(turns, e.from) }, { box: t, turn: turnIn(turns, e.to) }];
    const points = crossRoute(footprint(s, from.turn), footprint(t, to.turn), sLane, tLane, obstacles(sl, e.from), obstacles(tl, e.to), over(sl));
    crossing.set(e.id, { from: e.from, to: e.to, points, e, ends: [from, to], sLane });
  }
  const reached = reachFigures(crossing, boxes, turns);
  for (const [id, { e, ends, sLane, points: free }] of crossing) {
    const points = landEnds(reached.get(id) ?? free, ...ends);
    const knee = points.find((p, i) => i > 0 && (points[i - 1]?.x ?? p.x) === p.x && Math.abs(p.y - (sLane.y + sLane.height + LANE_GAP / 2)) < 1) ?? points[1];
    const size = labelSize(e);
    const label = knee && size ? { x: knee.x + 6, y: knee.y - 8 - (e.lines.length - 1) * 12, ...size } : undefined;
    laid.set(id, { id, points, label });
  }

  return { layout: { x: 0, y: 0, width, height: Math.max(0, y - LANE_GAP), boxes, edges: laid }, laneBoxes };
}

const hasTitleInside = (lane: FlowLane, looks: PieceLooks | undefined): boolean => Boolean(lane.title) && !isTitleOut(lookAt(looks, lane.id));

function manualLanes(lanes: FlowLane[], boxes: Map<string, Box>, horizontal: boolean, looks: PieceLooks | undefined): Map<string, Box> {
  const all = bounds([...lanes.flatMap((l) => l.nodes)].flatMap((id) => boxes.get(id) ?? []), 0);
  const out = new Map<string, Box>();
  for (const lane of lanes) {
    const own = bounds(lane.nodes.flatMap((id) => boxes.get(id) ?? []), 0);
    if (lane.nodes.length === 0) continue;
    const head = hasTitleInside(lane, looks) ? LANE_HEAD : LANE_INSET * (lane.title ? 2 : 1);
    out.set(
      lane.id,
      horizontal
        ? { x: all.x - LANE_INSET * 3, y: own.y - head, width: all.width + LANE_INSET * 6, height: own.height + head + LANE_INSET * 2 }
        : { x: own.x - LANE_INSET * 2, y: all.y - head, width: own.width + LANE_INSET * 4, height: all.height + head + LANE_INSET * 2 },
    );
  }
  return out;
}

function laneTitles(lanes: FlowLane[], laneBoxes: Map<string, Box>, looks: PieceLooks | undefined): Obstacle[] {
  return lanes.flatMap((lane) => {
    const b = laneBoxes.get(lane.id);
    const width = measure(lane.title, COMPOSITE_TITLE);
    if (b && lane.title && isTitleOut(lookAt(looks, lane.id))) return [{ box: titleBox(lookAt(looks, lane.id), b, width), members: new Set(lane.nodes) }];
    return b && lane.title ? [{ box: { x: b.x, y: b.y, width: width + 30, height: LANE_HEAD - 4 }, members: new Set(lane.nodes) }] : [];
  });
}

function placedLeaves(ids: string[], boxes: Map<string, Box>, turns: Turns): LayoutItem[] {
  return ids.flatMap((id) => {
    const b = boxes.get(id);
    return b ? [{ kind: 'leaf' as const, id, width: b.width, height: b.height, turn: turnIn(turns, id) }] : [];
  });
}

/** Lanes are laid out in their own coordinates and cross-lane edges by `crossRoute`; manual paths are in drawing coordinates. */
function withManualPaths(layout: Layout, ids: string[], edges: PreparedEdge[], titles: Obstacle[], centered: Set<string>, turns: Turns): Layout {
  const inputs = edgeInputs(edges);
  const manual = inputs.filter(hasManualPath);
  if (manual.length === 0) return layout;
  const route = routeContext(placedLeaves(ids, layout.boxes, turns), layout.boxes, inputs, titles, centered);
  return { ...layout, edges: new Map([...layout.edges, ...routeFromContext({ ...route, edges: manual })]) };
}

function pinFlow(layout: Layout, lanes: FlowLane[], ids: string[], edges: PreparedEdge[], positions: Positions, horizontal: boolean, centered: Set<string>, turns: Turns, looks: PieceLooks | undefined): { layout: Layout; laneBoxes: Map<string, Box> } {
  const items = placedLeaves(ids, layout.boxes, turns);
  const first = pinned(items, layout, [], positions);
  const laneBoxes = manualLanes(lanes, footprints(first.boxes, turns), horizontal, looks);
  const titles = laneTitles(lanes, laneBoxes, looks);
  const routed = pinned(items, layout, edgeInputs(edges), positions, titles, centered);
  const frame = bounds([...footprints(routed.boxes, turns).values(), ...laneBoxes.values(), ...linesRoom(routed.edges, turns)]);
  return { layout: { ...routed, ...frame }, laneBoxes };
}

export async function renderFlow(spec: FlowSpec): Promise<RenderedDiagram> {
  refuseWrong(spec, flowIssues);
  const horizontal = (spec.direction ?? 'right') === 'right';
  const nodes = new Map(spec.nodes.map((n) => [n.id, n]));

  const measured = new Map<string, FlowMetrics>();
  const turns: Turns = {};
  const leaf = (id: string): LayoutItem => {
    const n = nodes.get(id);
    if (!n) throw new Error(serverTexts().render.noNode(id));
    const m = flowMetrics(n, horizontal);
    measured.set(n.id, m);
    const turn = turnOf(n, m, m);
    if (turn) turns[n.id] = turn;
    return { kind: 'leaf', id: n.id, width: m.width, height: m.height, turn };
  };

  const inLane = new Set((spec.lanes ?? []).flatMap((lane) => lane.nodes));
  const loose = spec.nodes.filter((n) => !inLane.has(n.id)).map((n) => n.id);
  const annotationEdge = (e: Edge): boolean => nodes.get(e.from)?.kind === 'annotation' || nodes.get(e.to)?.kind === 'annotation';
  const edges = withLabelLooks(withMarks(
    prepareEdges(
      spec.edges.map((e) => (annotationEdge(e) ? { ...e, kind: 'plain', line: 'dashed', start: 'none', end: 'none' } : e)),
      (e) => guard(e, nodes),
    ),
    spec,
  ), spec);

  let layout: Layout;
  let laneBoxes = new Map<string, Box>();
  const lanesIn = spec.lanes ?? [];
  const looks = spec.pieceLooks;
  const ids = spec.nodes.map((n) => n.id);
  const centered = new Set(spec.nodes.filter((n) => n.kind === 'decision' || n.kind === 'start' || n.kind === 'end').map((n) => n.id));
  const leaves = ids.map(leaf);
  const leafById = new Map(leaves.map((one) => [one.id, one]));
  const measuredLeaf = (id: string): LayoutItem => leafById.get(id) ?? leaf(id);
  if (allPinned(leaves, spec.positions)) layout = unplaced(leaves);
  else if (lanesIn.length > 0 && horizontal) {
    const all: FlowLane[] = loose.length > 0 ? [{ id: '__loose', title: '', nodes: loose }, ...lanesIn] : lanesIn;
    if ((globalThis as { BOXES?: string }).BOXES === 'rust' && !spec.aspect && !lanesIn.some((lane) => isTitleOut(lookAt(looks, lane.id)))) {
      const items = all.map((lane): LayoutItem => ({ kind: 'group', id: `lane__${lane.id}`, padTop: lane.title ? LANE_HEAD : LANE_INSET, children: lane.nodes.map(measuredLeaf) }));
      layout = await layoutGraph(items, edgeInputs(edges), 'right', undefined, undefined, undefined, true);
      for (const lane of all) {
        const b = layout.boxes.get(`lane__${lane.id}`);
        if (b) laneBoxes.set(lane.id, b);
      }
    } else ({ layout, laneBoxes } = await stackedLanes(all, edges, measuredLeaf, spec.aspect, turns, looks));
    layout = withManualPaths(layout, ids, edges, laneTitles(lanesIn, laneBoxes, looks), centered, turns);
  } else {
    const items: LayoutItem[] = [
      ...loose.map(measuredLeaf),
      ...lanesIn.map((lane): LayoutItem => ({ kind: 'group', id: `lane__${lane.id}`, padTop: isTitleOut(lookAt(looks, lane.id)) ? 18 : 34, children: lane.nodes.map(measuredLeaf) })),
    ];
    layout = await layoutGraph(items, edgeInputs(edges), horizontal ? 'right' : 'down', spec.aspect);
    for (const lane of lanesIn) {
      const b = layout.boxes.get(`lane__${lane.id}`);
      if (b) laneBoxes.set(lane.id, b);
    }
  }
  if (spec.positions && Object.keys(spec.positions).length > 0) {
    ({ layout, laneBoxes } = pinFlow(layout, lanesIn, ids, edges, spec.positions, horizontal, centered, turns, looks));
  }
  layout = holdShadows(layout, nodes.values());

  let lanes = '';
  let titles = '';
  for (const lane of lanesIn) {
    const b = laneBoxes.get(lane.id);
    if (!b) continue;
    lanes += `<g class="oak-lane" data-id="${esc(lane.id)}" ${dataBox(b)}><rect class="z-gcp" x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}" rx="8"/></g>`;
    titles += `<rect class="lane-title-bg" x="${b.x + 8}" y="${b.y + 8}" width="${r(measure(lane.title, COMPOSITE_TITLE) + 12)}" height="17"/>` + text(b.x + 14, b.y + 20, lane.title, 't-zone');
  }
  const outlines = outlinesOf(measured);
  let shapes = '';
  for (const [id, n] of nodes) {
    const b = layout.boxes.get(id);
    const m = measured.get(id);
    if (b && m) shapes += nodeGroup(n, b, flowPaint(n, m.geom), drawFlowNode(n, m, b, ICONS, spec.iconColor === 'brand'), '', turnIn(outlines, n.id), ICONS);
  }
  const route = routeContext(placedLeaves(ids, layout.boxes, turns), layout.boxes, edgeInputs(edges), laneTitles(lanesIn, laneBoxes, looks), centered);
  const lined = tidied(placedLines({ ...layout, route }, spec.pieceLooks, 'flow', spec.format !== undefined), {
    frames: [...laneBoxes.values()],
    outlines,
    titles: lanesIn.flatMap((lane) => {
      const b = lane.title ? laneBoxes.get(lane.id) : undefined;
      const [look, width] = [lookAt(looks, lane.id), measure(lane.title, COMPOSITE_TITLE)];
      return b ? [isTitleOut(look) ? titleBox(look, b, width) : { x: b.x + 8, y: b.y + 8, width: width + 12, height: 17 }] : [];
    }),
  });
  const { lines, labels } = renderEdges(edges, lined);

  const kinds = new Set(spec.nodes.map((n) => n.kind));
  const legend: LegendItem[] = [
    { html: '<svg viewBox="0 0 36 12"><rect class="act" x="2" y="1" width="30" height="10" rx="4"/></svg>', label: 'Acción' },
  ];
  if (kinds.has('decision')) legend.push({ html: '<svg viewBox="0 0 36 12"><path class="dec" d="M18 1L33 6L18 11L3 6Z"/></svg>', label: 'Decisión' });
  legend.push(...edgeLegend(spec.edges).filter((i) => !i.html.includes('e-flow')));
  if (spec.nodes.some((n) => n.status === 'prop')) legend.push({ html: '<svg viewBox="0 0 36 12"><rect class="n-prop" x="2" y="1" width="30" height="10" rx="4"/></svg>', label: 'Paso propuesto' });
  if (spec.edges.some((e) => nodes.get(e.from)?.kind === 'decision' && e.label)) legend.push({ html: '', label: '[guarda] condición de salida' });

  return {
    svg: svgDoc(layout.width, layout.height, lanes + lines + titles + shapes + labels, { x: layout.x, y: layout.y, kind: 'flow', route: lined.route }),
    width: layout.width,
    height: layout.height,
    legend: spec.legend ? legendHtml(legend) : '',

    ...warningsOf(layout),
  };
}
