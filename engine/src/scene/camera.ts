import type { CameraAction, SendAction } from '../model/scene/data.js';
import type { Ease } from '../model/kinds.js';
import type { MotionBox } from '../motion/types.js';
import { center } from '../render/geometry.js';
import { inTime } from './content/data.js';
import { cutEase, easeAt, easeRange } from './easing.js';
import type { PieceFinder } from './find.js';
import { lastWhere } from './last.js';
import type { Notes } from './notes.js';
import { placeAt } from './place.js';
import type { TimedAction } from './schedule.js';
import type { CameraPoint, CameraView, Scene, SceneCamera, ScenePoint, SceneTrip } from './types.js';

/*
 * What the view shows. A view is how much the drawing grows and where it goes then, and not a `viewBox`: that way what is between
 * two views that are full of drawing is full too.
 */

export const WHOLE: CameraView = { x: 0, y: 0, scale: 1 };
const ZOOM = 1.6;
const ZOOM_MAX = 4;
/** From one place of a packet that is followed to the next one, and the most of one trip. */
const FOLLOW_EVERY_MS = 50;
const FOLLOWS_MAX = 120;

interface Stretch {
  from: number;
  to: number;
  start: CameraView;
  end: CameraView;
  ease: Ease;
}

const clamp = (value: number, least: number, most: number): number => Math.min(most, Math.max(least, value));
const between = (a: number, b: number, part: number): number => a + (b - a) * part;
const mixed = (a: CameraView, b: CameraView, part: number): CameraView => ({ x: between(a.x, b.x, part), y: between(a.y, b.y, part), scale: between(a.scale, b.scale, part) });
const sameView = (a: CameraView, b: CameraView): boolean => a.x === b.x && a.y === b.y && a.scale === b.scale;

/** Puts a point in the middle, or as near as it can be without showing what is out of the drawing. */
export function viewOf({ x, y }: ScenePoint, zoom: number, frame: MotionBox): CameraView {
  const scale = clamp(zoom, 1, ZOOM_MAX);
  if (scale === 1) return WHOLE;
  const along = (at: number, from: number, size: number): number => clamp(from + size / 2 - scale * at, (from + size) * (1 - scale), from * (1 - scale));
  return { x: along(x, frame.x, frame.width), y: along(y, frame.y, frame.height), scale };
}

/** The nearest view that shows nothing out of the drawing. */
function within({ x, y, scale: asked }: CameraView, frame: MotionBox): CameraView {
  const scale = Math.max(1, asked);
  const along = (at: number, from: number, size: number): number => clamp(at, (from + size) * (1 - scale), from * (1 - scale));
  return { x: along(x, frame.x, frame.width), y: along(y, frame.y, frame.height), scale };
}

/** A curve that goes past its ends could show what is out of the drawing: it goes in short straight parts, each one inside. */
function insideOf(stretch: Stretch, frame: MotionBox): Stretch[] {
  const { from, to, start, end, ease } = stretch;
  const [least, most] = easeRange(ease);
  if (to <= from || (least >= 0 && most <= 1)) return [stretch];
  const many = clamp(Math.ceil((to - from) / FOLLOW_EVERY_MS), 2, FOLLOWS_MAX);
  const viewAtPart = (part: number): CameraView => (part <= 0 ? start : part >= 1 ? end : within(mixed(start, end, easeAt(ease, part)), frame));
  return Array.from({ length: many }, (_, i): Stretch => ({ from: from + ((to - from) * i) / many, to: from + ((to - from) * (i + 1)) / many, start: viewAtPart(i / many), end: viewAtPart((i + 1) / many), ease: 'linear' }));
}

/** The part of the drawing that a view shows. */
export const seenThrough = ({ x, y, scale }: CameraView, frame: MotionBox): MotionBox => ({ x: (frame.x - x) / scale, y: (frame.y - y) / scale, width: frame.width / scale, height: frame.height / scale });

function viewIn(stretches: readonly Stretch[], first: CameraView, atMs: number): CameraView {
  const found = lastWhere(stretches, ({ from }) => from <= atMs);
  if (!found) return first;
  return atMs >= found.to ? found.end : mixed(found.start, found.end, easeAt(found.ease, (atMs - found.from) / (found.to - found.from)));
}

/** Only what goes before an instant, with the curve of the one that it cuts. */
function until(stretches: readonly Stretch[], atMs: number): Stretch[] {
  return stretches.flatMap((stretch) => {
    const { from, to, start, end, ease } = stretch;
    if (from >= atMs) return [];
    if (to <= atMs) return [stretch];
    return cutEase(ease, 0, (atMs - from) / (to - from)).map((part) => ({ from: from + part.from * (to - from), to: from + part.to * (to - from), start: mixed(start, end, part.start), end: mixed(start, end, part.end), ease: part.ease }));
  });
}

type CameraTimed = TimedAction & { action: CameraAction };
const isCamera = (timed: TimedAction): timed is CameraTimed => timed.action.do === 'camera';

/** The first trip that the packet starts from here on. */
function followed({ action: { follow }, beginMs }: CameraTimed, actions: readonly TimedAction[], trips: readonly SceneTrip[]): SceneTrip | undefined {
  const sends = inTime(actions).filter((timed): timed is TimedAction & { action: SendAction } => timed.action.do === 'send' && timed.action.packet === follow && timed.beginMs >= beginMs);
  return sends.flatMap(({ step, path }) => trips.find((trip) => trip.step === step && trip.action.join() === path.join()) ?? [])[0];
}

/** From what is seen to the packet, and then with it until it arrives. */
function followStretches(trip: SceneTrip, from: CameraView, { beginMs, overMs, action: { zoom = ZOOM, ease = 'smooth' } }: CameraTimed, frame: MotionBox): Stretch[] {
  const { startMs, durationMs, way } = trip;
  const target = (atMs: number): CameraView => viewOf(placeAt(way, easeAt(trip.ease, clamp((atMs - startMs) / durationMs, 0, 1))), zoom, frame);
  const seen = (atMs: number): CameraView => (overMs > 0 && atMs < beginMs + overMs ? within(mixed(from, target(atMs), easeAt(ease, (atMs - beginMs) / overMs)), frame) : target(atMs));
  const glideMs = beginMs + overMs;
  const lastMs = Math.max(glideMs, startMs + durationMs);
  const movesFrom = glideMs <= startMs ? startMs : beginMs;
  const many = clamp(Math.ceil((lastMs - movesFrom) / FOLLOW_EVERY_MS), 2, FOLLOWS_MAX);
  const times = Array.from({ length: many + 1 }, (_, i) => movesFrom + ((lastMs - movesFrom) * i) / many);
  const arrival: Stretch[] = movesFrom === startMs && startMs > beginMs ? [{ from: beginMs, to: Math.max(beginMs, glideMs), start: overMs > 0 ? from : target(startMs), end: target(startMs), ease }] : [];
  return [...arrival.flatMap((stretch) => insideOf(stretch, frame)), ...times.slice(1).map((to, i): Stretch => ({ from: times[i] ?? movesFrom, to, start: seen(times[i] ?? movesFrom), end: seen(to), ease: 'linear' }))];
}

function pointsOf(stretches: readonly Stretch[], first: CameraView, totalMs: number): CameraPoint[] {
  const points: CameraPoint[] = [{ atMs: 0, view: first }];
  for (const { from, to, start, end, ease } of stretches) {
    const last = points.at(-1);
    if (last && from > last.atMs) points.push({ atMs: from, view: last.view, ease: 'linear' });
    if (last && !sameView(last.view, start)) points.push({ atMs: from, view: start, ease: 'jump' });
    if (to > from) points.push({ atMs: to, view: end, ease });
  }
  const last = points.at(-1);
  if (last && last.atMs < totalMs) points.push({ atMs: totalMs, view: last.view, ease: 'linear' });
  return points;
}

export interface CameraPlace {
  frame: MotionBox;
  totalMs: number;
  /** What is seen when it starts. */
  from?: CameraView | undefined;
}

/** The views of a round; undefined when nothing moves the camera. */
export function cameraOf(actions: readonly TimedAction[], trips: readonly SceneTrip[], finder: PieceFinder, notes: Notes, { frame, totalMs, from: first = WHOLE }: CameraPlace): SceneCamera | undefined {
  let stretches: Stretch[] = [];
  const cuts: CameraPoint[] = [{ atMs: 0, view: first }];
  const cutTo = (atMs: number, view: CameraView): void => {
    cuts.push({ atMs, view, ease: 'jump' });
  };
  for (const timed of inTime(actions.filter(isCamera))) {
    const { action, beginMs, overMs } = timed;
    const { to, follow, zoom = ZOOM, ease = 'smooth' } = action;
    const piece = to === undefined ? undefined : finder.of(to);
    const trip = follow === undefined ? undefined : followed(timed, actions, trips);
    if (to !== undefined && !piece) notes.lost(timed, ['to'], to);
    if (follow !== undefined && !trip) notes.neverSent(timed, follow);
    if ((to !== undefined && !piece) || (follow !== undefined && !trip)) continue;
    const from = viewIn(stretches, first, beginMs);
    stretches = until(stretches, beginMs);
    while ((cuts.at(-1)?.atMs ?? 0) > beginMs) cuts.pop();
    if (trip) {
      const [start, end] = [trip.way[0], trip.way.at(-1)];
      stretches.push(...followStretches(trip, from, timed, frame));
      if (start) cutTo(beginMs, viewOf(start, zoom, frame));
      if (end) cutTo(Math.max(beginMs, trip.startMs + trip.durationMs), viewOf(end, zoom, frame));
      continue;
    }
    const view = piece ? viewOf(center(piece.box), zoom, frame) : WHOLE;
    stretches.push(...insideOf({ from: beginMs, to: beginMs + overMs, start: overMs > 0 ? from : view, end: view, ease }, frame));
    cutTo(beginMs, view);
  }
  const points = pointsOf(stretches, first, totalMs);
  return points.every(({ view }) => sameView(view, WHOLE)) ? undefined : { frame, points, cuts };
}

/** What the view shows at an instant, in the units of the drawing: the whole frame without a camera. */
export function viewAt({ camera, bounds }: Pick<Scene, 'bounds'> & { camera?: SceneCamera | undefined }, atMs: number): MotionBox {
  return camera ? seenThrough(cameraAt(camera, atMs), camera.frame) : bounds;
}

export function cameraAt({ points }: SceneCamera, atMs: number): CameraView {
  const next = points.findIndex((point) => point.atMs > atMs);
  const [a, b] = [points[next - 1], points[next]];
  if (!a || !b) return points.at(-1)?.view ?? WHOLE;
  return b.ease === 'jump' ? a.view : mixed(a.view, b.view, easeAt(b.ease ?? 'smooth', (atMs - a.atMs) / (b.atMs - a.atMs)));
}
