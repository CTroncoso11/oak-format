import type { MotionBox } from '../motion/types.js';
import { unionBox } from '../render/chart-common.js';
import { effectsRoom } from '../render/effects.js';
import { boxAround, center, grown, type Box } from '../render/geometry.js';
import { BLUR_REACH } from '../render/shadow.js';
import { rotatedBounds } from '../geometry-rotation.js';
import { stillOf } from './keys.js';
import { packetBox } from './packet.js';
import type { SceneCargo, ScenePiece, ScenePoint, SceneProperty, SceneTrip } from './types.js';

/* The frame that holds everything that moves. */

export type Range = readonly [number, number];
/** The least and the most that a property of a piece gets to in the round; undefined when it does not move. */
export type RangeOf = (property: SceneProperty) => Range | undefined;

const HALF_TURN = 180;
const degrees = (radians: number): number => (radians * HALF_TURN) / Math.PI;

/** The room of a box while it turns: the most is at one of the ends or where its diagonal lies along a side. */
function turnedRoom(box: Box, [from, to]: Range): Box {
  const diagonal = Math.hypot(box.width, box.height);
  const c = center(box);
  if (to - from >= HALF_TURN) return { x: c.x - diagonal / 2, y: c.y - diagonal / 2, width: diagonal, height: diagonal };
  const corner = degrees(Math.atan2(box.height, box.width));
  const turns = Array.from({ length: 4 }, (_, i) => (Math.floor(from / HALF_TURN) + i) * HALF_TURN);
  const widest = turns.flatMap((turn) => [turn + corner, turn - corner, turn + HALF_TURN / 2 - corner, turn - HALF_TURN / 2 + corner]);
  const rooms = [from, to, ...widest.filter((angle) => angle > from && angle < to)].map((angle) => rotatedBounds(box, angle));
  return unionBox(rooms) ?? box;
}

const fixedTurn = ({ look }: ScenePiece): number => (typeof look.rotate === 'number' ? look.rotate : 0);

const shadowRoom = (room: Box, x: number, y: number, blur: number): Box => effectsRoom({ shadow: 'soft', shadowX: x, shadowY: y, shadowBlur: blur }, room);

/** The room of a box while it grows; a side that turns over goes to the other part of the centre. */
function grownRoom(cast: Box, c: ScenePoint, span: (property: SceneProperty, usual: number) => Range): Box {
  const [small, big] = span('scale', 1);
  const [across, down] = [span('scaleX', 1), span('scaleY', 1)];
  const isPlain = [...across, ...down].every((side) => side === 1);
  const sizes = isPlain ? [[small, small], [big, big]] : [small, big].flatMap((scale) => across.flatMap((x) => down.map((y) => [scale * x, scale * y])));
  const scaled = sizes.map(([sx = 1, sy = 1]) => {
    const [left, top, width, height] = [(cast.x - c.x) * sx, (cast.y - c.y) * sy, cast.width * sx, cast.height * sy];
    return { x: c.x + (isPlain ? left : Math.min(left, left + width)), y: c.y + (isPlain ? top : Math.min(top, top + height)), width: isPlain ? width : Math.abs(width), height: isPlain ? height : Math.abs(height) };
  });
  return unionBox(scaled.filter(({ width }) => width >= 0)) ?? cast;
}

/** `around`: what goes with it on each side of its body, as its rings. */
function boxRoom(piece: ScenePiece, rangeOf: RangeOf, around = 0): Box {
  const { rest, box } = piece;
  const span = (property: SceneProperty, usual: number): Range => {
    const still = stillOf(rest, property);
    return rangeOf(property) ?? (typeof still === 'number' ? [still, still] : [usual, usual]);
  };
  const turn = fixedTurn(piece);
  const [turnFrom, turnTo] = span('rotate', 0);
  const soft = Math.max(span('blur', 0)[1], span('glow', 0)[1]) * BLUR_REACH;
  const body = grown(turnedRoom(box, [turn + turnFrom, turn + turnTo]), span('weight', 0)[1] / 2 + Math.max(soft, around));
  const [left, right] = span('shadowX', 0);
  const [up, down] = span('shadowY', 0);
  const [, blur] = span('shadowBlur', 0);
  const cast = span('shadowOpacity', 0)[1] > 0 ? (unionBox([body, shadowRoom(body, left, up, blur), shadowRoom(body, right, down, blur)]) ?? body) : body;
  const c = center(box);
  const whole = grownRoom(cast, c, span);
  const [xFrom, xTo] = span('x', 0);
  const [yFrom, yTo] = span('y', 0);
  return { x: whole.x + xFrom, y: whole.y + yFrom, width: whole.width + xTo - xFrom, height: whole.height + yTo - yFrom };
}

function lineRoom({ line = [] }: ScenePiece, rangeOf: RangeOf): Box[] {
  const weight = rangeOf('weight');
  return weight && line.length > 0 ? [grown(boxAround(line), weight[1] / 2)] : [];
}

const isDrawn = ({ box }: ScenePiece): boolean => box.width > 0 || box.height > 0;

/** What something takes that is this far from a packet all along its way. */
function alongRoad(way: SceneTrip['way'], own: Box): Box {
  const road = boxAround(way);
  return { x: road.x + own.x, y: road.y + own.y, width: road.width + own.width, height: road.height + own.height };
}

function packetRooms(travels: readonly (SceneTrip | SceneCargo)[]): Box[] {
  const seen = new Map<SceneTrip['way'], Set<SceneTrip['packet']>>();
  return travels.flatMap(({ way, packet: first, changes = [], ...travel }) => [first, ...changes.map(({ packet }) => packet)].flatMap((packet) => {
    const known = seen.get(way) ?? new Set();
    if (known.has(packet)) return [];
    seen.set(way, known.add(packet));
    return [alongRoad(way, packetBox(packet))];
  }).concat('tags' in travel ? (travel.tags ?? []).map(({ box }) => alongRoad(way, box)) : []));
}

/** The box of a piece with the tags on it, which go with it wherever it goes. */
function taggedRoom(piece: ScenePiece, rangeOf: RangeOf, tags: Box, around: number): Box {
  const { box } = piece;
  const room = boxRoom(piece, rangeOf, around);
  const size = Math.max(1, ...(['scale', 'scaleX', 'scaleY'] as const).map((side) => rangeOf(side)?.[1] ?? 1));
  const out = [box.x - tags.x, tags.x + tags.width - box.x - box.width, tags.y + tags.height - box.y - box.height].map((side) => Math.max(0, side) * size);
  // While it turns, they can be at any side.
  const [left = 0, right = 0, down = 0] = rangeOf('rotate') ? out.map(() => Math.max(...out)) : out;
  const up = rangeOf('rotate') ? down : 0;
  return { x: room.x - left, y: room.y - up, width: room.width + left + right, height: room.height + up + down };
}

/** The same frame when nothing goes out of it. */
export function boundsOf(frame: MotionBox, moving: readonly (readonly [ScenePiece, RangeOf, number])[], travels: readonly (SceneTrip | SceneCargo)[], others: readonly MotionBox[] = [], tags: ReadonlyMap<number, Box> = new Map()): MotionBox {
  const roomOf = (piece: ScenePiece, rangeOf: RangeOf, around: number): Box => {
    const own = tags.get(piece.index);
    return own ? taggedRoom(piece, rangeOf, own, around) : boxRoom(piece, rangeOf, around);
  };
  const boxes = moving.flatMap(([piece, rangeOf, around]) => (piece.line ? lineRoom(piece, rangeOf) : isDrawn(piece) ? [roomOf(piece, rangeOf, around)] : []));
  const whole = unionBox([frame, ...boxes, ...packetRooms(travels), ...others, ...tags.values()]);
  if (!whole) return frame;
  const { x, y, width, height } = frame;
  const isInside = whole.x >= x && whole.y >= y && whole.x + whole.width <= x + width && whole.y + whole.height <= y + height;
  if (isInside) return frame;
  const [left, top] = [Math.floor(whole.x), Math.floor(whole.y)];
  return { x: left, y: top, width: Math.ceil(whole.x + whole.width) - left, height: Math.ceil(whole.y + whole.height) - top };
}
