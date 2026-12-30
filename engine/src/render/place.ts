import { rotatePoint } from '../geometry-rotation.js';
import { atId, atPath } from '../model/look/pieces.js';
import type { PieceLook, PieceLooks } from '../specs/dress.js';
import { routeDrawing } from './corner-loops.js';
import { boxAround, center, overlaps, r, type Box, type Point } from './geometry.js';
import type { Layout } from './graph.js';
import type { LaidEdge } from './route.js';
import { footprint, turnIn } from './turn.js';

/*
 * Where a piece is seen once its look has moved, grown or turned it (`placement` in dress.ts draws it so). What joins the pieces is
 * drawn before the looks, and takes from here the places that they will have.
 */

type Placing = Pick<PieceLook, 'scale' | 'shiftX' | 'shiftY' | 'rotate'>;

const isMoved = (look: Placing | undefined): look is Placing => look !== undefined && ((look.scale ?? 1) !== 1 || (look.shiftX ?? 0) !== 0 || (look.shiftY ?? 0) !== 0);

/** The box that a piece takes, without its turn. */
export function placedBox(look: Placing | undefined, box: Box): Box {
  if (!isMoved(look)) return box;
  const { scale = 1, shiftX = 0, shiftY = 0 } = look;
  const c = center(box);
  const [width, height] = [box.width * scale, box.height * scale];
  return { x: r(c.x + shiftX - width / 2), y: r(c.y + shiftY - height / 2), width: r(width), height: r(height) };
}

/** Where a point of a piece goes with it. */
export function placedPoint(look: Placing | undefined, box: Box, p: Point): Point {
  if (!look) return p;
  const { scale = 1, shiftX = 0, shiftY = 0, rotate = 0 } = look;
  const c = center(box);
  const turned = rotate === 0 ? p : rotatePoint(p, c, rotate);
  return { x: c.x + shiftX + (turned.x - c.x) * scale, y: c.y + shiftY + (turned.y - c.y) * scale };
}

/** The look of a piece that the drawing calls by its path or by its id. */
export const lookAt = (looks: PieceLooks | undefined, name: string): PieceLook | undefined => looks?.[atPath([name])] ?? looks?.[atId(name)];

const passes = ({ points }: LaidEdge, room: Box): boolean => points.slice(1).some((p, i) => overlaps(boxAround([points[i] ?? p, p]), room));

/**
 * The layout with which the lines of a graph are drawn: its boxes are where the looks put them, and the lines that touch one that moved
 * are laid again. The boxes themselves are drawn with the layout of before. The same one when nothing moved.
 */
export function placedLines(layout: Layout, looks: PieceLooks | undefined, kind: string, hasFormat: boolean): Layout {
  const { route } = layout;
  const moved = new Map([...layout.boxes].flatMap(([id, box]): [string, { box: Box; look: Placing }][] => {
    const look = looks?.[atId(id)];
    return isMoved(look) ? [[id, { box, look }]] : [];
  }));
  if (!route || moved.size === 0) return layout;
  const boxes = new Map(layout.boxes);
  const borders = new Map(layout.borders);
  const leaves = { ...route.leaves };
  for (const [id, { box, look }] of moved) {
    boxes.set(id, placedBox(look, box));
    const border = borders.get(id);
    if (border !== undefined) borders.set(id, border * (look.scale ?? 1));
    const leaf = Object.hasOwn(leaves, id) ? leaves[id] : undefined;
    if (!leaf) continue;
    // The lines of a state with others inside go to the band of its title, which moves around the middle of the whole box.
    const [a, b] = [placedPoint({ ...look, rotate: 0 }, box, leaf), placedPoint({ ...look, rotate: 0 }, box, { x: leaf.x + leaf.width, y: leaf.y + leaf.height })];
    leaves[id] = { x: r(a.x), y: r(a.y), width: r(b.x - a.x), height: r(b.y - a.y) };
  }
  const rooms = [...moved.keys()].flatMap((id) => (Object.hasOwn(leaves, id) && leaves[id] ? [footprint(leaves[id], turnIn(route.turns, id))] : []));
  const changed = new Set(
    route.edges.filter(({ id, from, to }) => {
      const line = layout.edges.get(id);
      return moved.has(from) || moved.has(to) || (line !== undefined && rooms.some((room) => passes(line, room)));
    }).map(({ id }) => id),
  );
  const placed = { ...route, leaves };
  const ends = new Set(route.edges.flatMap(({ id, from, to }) => (changed.has(id) ? [from, to] : [])));
  // Those that share a box with them join the routing, so that their ends open like a fan, and keep the line that they had.
  const laid = routeDrawing({ ...placed, edges: route.edges.filter(({ from, to }) => ends.has(from) || ends.has(to)) }, kind, hasFormat);
  const edges = new Map([...layout.edges].map(([id, line]) => [id, (changed.has(id) ? laid.get(id) : undefined) ?? line]));
  return { ...layout, boxes, edges, route: placed, ...(layout.borders ? { borders } : {}) };
}
