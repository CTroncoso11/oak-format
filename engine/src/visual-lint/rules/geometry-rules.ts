import type { Box, Point } from '../../render/geometry.js';
import { isSeen, isUnder, pairsOf, type Check } from '../check.js';
import { comesNear, apart, areaOutside, bottom, boxOf, contains, insideShares, lineRegionGap, mix, regionArea, regionOfBox, right, sharedArea, strokeParts, unionOf, wayOut, type Region } from '../geometry.js';
import { Index, pairs } from '../indexing.js';
import type { LabelItem, NodeItem, RouteItem, TextRun } from '../types.js';
import { center } from '../../geometry-rotation.js';

/** The least area and the least length that a person sees, in pixels. */
export const SEEN = 0.5;

/** The frames that hold a piece, from the nearest one. */
export function framesOf(node: NodeItem, nodes: ReadonlyMap<string, NodeItem>): Set<string> {
  const out = new Set<string>();
  for (let up = node.parent; up !== undefined && !out.has(up); up = nodes.get(up)?.parent) out.add(up);
  return out;
}

export function geometryIntegrity(check: Check): void {
  const { broken, nodes, routes } = check.snapshot;
  check.pass(nodes.length + routes.length);
  for (const { id, what, attribute, value } of broken) {
    check.fail({
      severity: 'critical',
      on: [id],
      anchor: `${what}:${attribute}`,
      measurement: { value: null, unit: 'number', operator: '=', threshold: null, attribute, written: value },
      say: (t) => {
        const name = check.nameOf(id);
        if (what === 'root') return t.brokenRoot(Number(value));
        if (what === 'viewBox') return t.brokenView(value);
        if (what === 'tangent') return t.brokenTangent(name);
        return what === 'negative' ? t.brokenNegative(name, attribute, value) : t.brokenNumber(name, attribute, value);
      },
    });
  }
}

export function nodeOverlap(check: Check): void {
  const { snapshot, nodes } = check;
  // A free shape is put by hand over what it marks, and the parts of a chart or a plan stand on each other.
  const solid = snapshot.nodes.filter((n) => (n.kind === 'node' || n.kind === 'frame') && isSeen(n));
  if (solid.length < 2) return check.na();
  let failed = 0;
  for (const [a, b] of pairs(solid, 0, check.indexing)) {
    if (framesOf(a, nodes).has(b.id) || framesOf(b, nodes).has(a.id)) continue;
    const shared = sharedArea(a.body, b.body);
    const area = check.px(check.px(shared.area));
    if (area <= SEEN) continue;
    const share = shared.area / Math.min(regionArea(a.body), regionArea(b.body));
    const move = wayOut(a.body, b.body);
    failed++;
    check.fail({
      severity: share >= 0.005 || area >= 4 ? 'critical' : 'medium',
      on: [a.id, b.id],
      measurement: { value: area, unit: 'px²', operator: '<=', threshold: SEEN, share, ...(move ? { moveX: move.x, moveY: move.y } : {}) },
      ...(shared.box ? { at: center(shared.box), box: shared.box } : {}),
      say: (t) => t.nodeOverlap(a.name, b.name, area, share),
      suggestions: move ? [{ kind: 'move', candidate: [move.x, move.y] }] : [],
    });
  }
  check.pass(pairsOf(solid.length) - failed);
}

interface Inside {
  length: number;
  from?: Point;
  to?: Point;
}

/** What a line has inside a body, without the run that joins it to its own end. */
function insideOf(route: RouteItem, node: NodeItem): Inside {
  const out: Inside = { length: 0 };
  const [isFrom, isTo] = [route.from === node.name, route.to === node.name];
  route.subpaths.forEach(({ points }, k) => {
    const runs: { from: Point; to: Point; start: number; end: number }[] = [];
    let gone = 0;
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1] as Point, points[i] as Point];
      const length = apart(a, b);
      for (const [s, e] of insideShares(a, b, node.body)) {
        const last = runs.at(-1);
        const [start, end] = [gone + s * length, gone + e * length];
        if (last && start - last.end < 1e-6) {
          last.end = end;
          last.to = mix(a, b, e);
        } else runs.push({ from: mix(a, b, s), to: mix(a, b, e), start, end });
      }
      gone += length;
    }
    for (const run of runs) {
      // The run that goes on from the end of the line is the one that joins it. One longer than half of the piece goes through it.
      const most = Math.min(node.box.width, node.box.height) / 2 + 1;
      const joins = (isFrom && k === 0 && run.start < 1e-6) || (isTo && k === route.subpaths.length - 1 && gone - run.end < 1e-6);
      if (joins && run.end - run.start <= most) continue;
      out.length += run.end - run.start;
      out.from ??= run.from;
      out.to = run.to;
    }
  });
  return out;
}

export function edgeThroughNode(check: Check): void {
  const { snapshot, limits } = check;
  const routes = snapshot.routes.filter((r) => r.contract !== 'band' && snapshot.type !== 'sequence');
  const bodies = snapshot.nodes.filter((n) => n.kind === 'node' && isSeen(n));
  if (routes.length === 0 || bodies.length === 0) return check.na();
  const index = new Index(bodies, check.indexing);
  let failed = 0;
  for (const route of routes) {
    const reach = route.width / 2 + check.units(limits.routeNodePx);
    for (const node of index.near(route.box, reach)) {
      if (!route.subpaths.some(({ points }) => comesNear(points, node.box, reach))) continue;
      const inside = insideOf(route, node);
      const length = check.px(inside.length);
      if (length > SEEN) {
        failed++;
        check.fail({
          severity: 'critical',
          on: [route.id, node.id],
          measurement: { value: length, unit: 'px', operator: '<=', threshold: SEEN },
          ...(inside.from && inside.to ? { at: mix(inside.from, inside.to, 0.5), line: [inside.from, inside.to] } : {}),
          say: (t) => t.throughNode(check.nameOf(route.id), node.name, length),
          suggestions: [{ kind: 'reroute' }],
        });
        continue;
      }
      if (route.from === node.name || route.to === node.name) continue;
      let gap = { distance: Infinity, at: { x: 0, y: 0 } };
      for (const { points } of route.subpaths) {
        const own = lineRegionGap(points, node.body);
        if (own.distance < gap.distance) gap = own;
      }
      const free = check.px(gap.distance - route.width / 2);
      const touched = free < 0 ? route.subpaths.flatMap(({ points }) => strokeParts(points, route.width)).reduce((sum, part) => sum + sharedArea(part, node.body).area, 0) : 0;
      if (check.px(check.px(touched)) <= SEEN && !isUnder(free, limits.routeNodePx)) continue;
      failed++;
      const isTouching = check.px(check.px(touched)) > SEEN;
      check.fail({
        severity: isTouching ? 'critical' : 'medium',
        on: [route.id, node.id],
        measurement: { value: Math.max(0, free), unit: 'px', operator: '>=', threshold: limits.routeNodePx },
        at: gap.at,
        say: (t) => t.nearNode(check.nameOf(route.id), node.name, Math.max(0, free), limits.routeNodePx),
        suggestions: [{ kind: 'reroute' }],
      });
    }
  }
  check.pass(routes.length * bodies.length - failed);
}

/** What is surely ink of an estimated text: its box without what the estimate can be wrong. */
function sure(run: TextRun): Region {
  if (run.confidence !== 'estimated') return run.ink;
  const by = Math.min(run.box.width / 4, 0.5 + run.box.width * 0.04);
  const down = Math.min(run.box.height / 4, run.size * 0.06);
  return regionOfBox({ x: run.box.x + by, y: run.box.y + down, width: run.box.width - 2 * by, height: run.box.height - 2 * down });
}

/** Two texts of the same line, one after the other. */
const isSameLine = (a: TextRun, b: TextRun): boolean => apart(a.end, b.start) < 1 || apart(b.end, a.start) < 1;

/** A turned text has a box much bigger than its ink, so the sure part is only for the upright ones. */
const isUpright = (run: TextRun): boolean => Math.abs(run.start.y - run.end.y) < 1e-6;

export function labelOverlap(check: Check): void {
  const { snapshot } = check;
  const all = snapshot.labels.flatMap((label) => label.runs.filter(isSeen).map((run) => ({ id: run.id, box: run.box, run, label })));
  if (all.length === 0) return check.na();
  let [failed, unsure] = [0, 0];
  /** The area that is surely shared; `undefined` when only a browser can tell. */
  const meets = (area: number, least: number): number | undefined => (check.px(check.px(least)) > SEEN ? check.px(check.px(area)) : undefined);
  for (const [a, b] of pairs(all, 0, check.indexing)) {
    if (a.label === b.label && isSameLine(a.run, b.run)) continue;
    const shared = sharedArea(a.run.ink, b.run.ink);
    if (check.px(check.px(shared.area)) <= SEEN) continue;
    const area = meets(shared.area, isUpright(a.run) && isUpright(b.run) ? sharedArea(sure(a.run), sure(b.run)).area : shared.area);
    if (area === undefined) {
      unsure++;
      continue;
    }
    failed++;
    check.fail({
      severity: 'critical',
      on: [a.label.id, b.label.id],
      anchor: a.label === b.label ? `${a.run.text}/${b.run.text}` : '',
      measurement: { value: area, unit: 'px²', operator: '<=', threshold: SEEN },
      ...(shared.box ? { at: center(shared.box), box: shared.box } : {}),
      confidence: a.run.confidence,
      say: (t) => t.textOverlap(a.run.text, b.run.text, area),
      suggestions: [{ kind: 'move-label' }],
    });
  }
  const bodies = new Index(snapshot.nodes.filter((n) => n.kind === 'node' && isSeen(n)), check.indexing);
  const icons = new Index(snapshot.paints.filter((p) => p.isIcon && p.box.width > 0), check.indexing);
  const outside = all.filter(({ label }) => label.role === 'edge' || label.role === 'end' || label.role === 'frame' || label.role === 'loose');
  for (const { run, label } of outside) {
    for (const node of bodies.near(run.box)) {
      const shared = sharedArea(run.ink, node.body);
      if (check.px(check.px(shared.area)) <= SEEN) continue;
      const area = meets(shared.area, isUpright(run) ? sharedArea(sure(run), node.body).area : shared.area);
      if (area === undefined) {
        unsure++;
        continue;
      }
      failed++;
      check.fail({
        severity: 'critical',
        on: [label.id, node.id],
        measurement: { value: area, unit: 'px²', operator: '<=', threshold: SEEN },
        ...(shared.box ? { at: center(shared.box), box: shared.box } : {}),
        confidence: run.confidence,
        say: (t) => t.textOnNode(run.text, node.name, area),
        suggestions: [{ kind: 'move-label' }],
      });
    }
  }
  for (const { run, label } of all) {
    for (const icon of icons.near(run.box)) {
      // The drawing of an icon leaves some air inside its box.
      const inset = Math.min(icon.box.width, icon.box.height) * 0.12;
      const shared = sharedArea(sure(run), regionOfBox({ x: icon.box.x + inset, y: icon.box.y + inset, width: icon.box.width - 2 * inset, height: icon.box.height - 2 * inset }));
      const area = check.px(check.px(shared.area));
      if (area <= SEEN) continue;
      failed++;
      check.fail({
        severity: 'critical',
        on: [label.id],
        anchor: 'icon',
        measurement: { value: area, unit: 'px²', operator: '<=', threshold: SEEN },
        ...(shared.box ? { at: center(shared.box), box: shared.box } : {}),
        confidence: 'estimated',
        say: (t) => t.textOnIcon(run.text, area),
      });
    }
  }
  check.unknown(check.texts.pending.glyphs, unsure);
  check.pass(pairsOf(all.length) + outside.length * bodies.items.length + all.length * icons.items.length - failed - unsure);
}

export function containerOverflow(check: Check): void {
  const { snapshot, nodes } = check;
  const inside = snapshot.nodes.filter((n) => n.parent !== undefined && isSeen(n));
  if (inside.length === 0) return check.na();
  const titles = new Map<string, LabelItem[]>();
  for (const label of snapshot.labels) if (label.role === 'frame' && label.owner !== undefined) titles.set(label.owner, [...(titles.get(label.owner) ?? []), label]);
  for (const child of inside) {
    let isRight = true;
    for (const id of framesOf(child, nodes)) {
      const frame = nodes.get(id);
      if (!frame) continue;
      if (contains(frame.box, child.box) && sharedArea(child.body, frame.body).area >= regionArea(child.body) - 1e-3) continue;
      const out = areaOutside(child.body, frame.body);
      const by = Math.max(0, frame.box.x - child.box.x, right(child.box) - right(frame.box), frame.box.y - child.box.y, bottom(child.box) - bottom(frame.box));
      if (check.px(check.px(out.area)) <= SEEN && check.px(by) <= SEEN) continue;
      isRight = false;
      check.fail({
        severity: 'high',
        on: [child.id, frame.id],
        measurement: { value: check.px(by), unit: 'px', operator: '<=', threshold: SEEN, area: check.px(check.px(out.area)), share: out.area / Math.max(regionArea(child.body), 1e-9) },
        ...(out.box ? { at: center(out.box), box: out.box } : {}),
        say: (t) => t.overflow(child.name, frame.name, check.px(by)),
        suggestions: [{ kind: 'grow-frame' }],
      });
    }
    const frame = child.parent === undefined ? undefined : nodes.get(child.parent);
    for (const title of frame ? titles.get(frame.id) ?? [] : []) {
      const area = title.runs.reduce((sum, run) => sum + sharedArea(sure(run), child.body).area, 0);
      if (!frame || check.px(check.px(area)) <= SEEN) continue;
      isRight = false;
      check.fail({
        severity: 'high',
        on: [child.id, frame.id],
        anchor: 'title',
        measurement: { value: check.px(check.px(area)), unit: 'px²', operator: '<=', threshold: SEEN },
        at: center(title.box),
        box: title.box,
        say: (t) => t.onHeader(child.name, frame.name, check.px(check.px(area))),
        suggestions: [{ kind: 'move' }],
      });
    }
    if (isRight) check.pass();
  }
}

export function canvasClearance(check: Check): void {
  const { snapshot, limits } = check;
  const { canvas } = snapshot;
  const isGround = (b: Box): boolean => b.width >= canvas.width * 0.98 && b.height >= canvas.height * 0.98;
  const frames = new Set(snapshot.nodes.filter((n) => n.kind === 'frame').map((n) => n.id));
  const lines = snapshot.routes.flatMap((r) => [...r.subpaths.flatMap(({ points }) => boxOf(points) ?? []).map((b) => ({ x: b.x - r.width / 2, y: b.y - r.width / 2, width: b.width + r.width, height: b.height + r.width })), ...r.markers.map((m) => m.box)]);
  const texts = snapshot.labels.flatMap((l) => l.runs.filter(isSeen).map((run) => run.box));
  const bodies = snapshot.nodes.filter((n) => isSeen(n) && !isGround(n.box));
  // The frame of a lane is an ornament of the border: it may touch it, and only a cut is a fault.
  const needed = unionOf([...lines, ...texts, ...bodies.filter((n) => !frames.has(n.id)).map((n) => n.box)]);
  const whole = unionOf([...lines, ...texts, ...bodies.map((n) => n.box)]);
  if (!needed || !whole) return check.na();
  const gapsOf = (b: Box): Record<'left' | 'top' | 'right' | 'bottom', number> => ({ left: check.px(b.x - canvas.x), top: check.px(b.y - canvas.y), right: check.px(right(canvas) - right(b)), bottom: check.px(bottom(canvas) - bottom(b)) });
  const [own, cut] = [gapsOf(needed), gapsOf(whole)];
  for (const side of ['left', 'top', 'right', 'bottom'] as const) {
    const at = { x: side === 'left' ? canvas.x : side === 'right' ? right(canvas) : center(whole).x, y: side === 'top' ? canvas.y : side === 'bottom' ? bottom(canvas) : center(whole).y };
    if (cut[side] < -SEEN) {
      check.fail({ severity: 'critical', on: ['drawing'], anchor: side, at, measurement: { value: cut[side], unit: 'px', operator: '>=', threshold: 0, side }, say: (t) => t.canvasCut(t.sides[side], -cut[side]), suggestions: [{ kind: 'grow-canvas' }] });
    } else if (isUnder(own[side], limits.canvasPx)) {
      check.fail({ severity: 'medium', on: ['drawing'], anchor: side, at, measurement: { value: own[side], unit: 'px', operator: '>=', threshold: limits.canvasPx, side }, say: (t) => t.canvasTight(t.sides[side], own[side], limits.canvasPx), suggestions: [{ kind: 'grow-canvas' }] });
    } else check.pass();
  }
}
