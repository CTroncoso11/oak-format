import type { Point, Axis } from '../render/geometry.js';
import { luminance, over, faded, type Rgba } from './color.js';
import { apply, insideRegion, pointSegment } from '../geometry.js';
import { Index, type Indexing } from './indexing.js';
import type { PaintItem, Ramp, Snapshot, TextRun } from './types.js';

/*
 * What is painted behind a text or a line. When it is not known where the colours of a gradient are, a point has all the ones it could
 * have: a rule is sure only when all of them agree.
 */

/** A group with opacity is painted apart and faded once: what is inside it is not mixed with what is below before that. */
export interface Group {
  owner: string;
  opacity: number;
}

export interface Spot {
  /** What can be below the group, all opaque. */
  under: Rgba[];
  /** What the group can have painted at this point. */
  own: Rgba[];
  opacity: number;
  /** Something here could not be read. */
  isUnread: boolean;
  /** Its colour is one of a gradient: the points around it have other ones. */
  isGradient: boolean;
}

/** Colours between two stops that are looked at. */
const BETWEEN = 4;
/** The most colours that a point keeps: the darkest, the lightest and some between them. */
const MOST = 16;

const keyOf = ({ r, g, b, a }: Rgba): string => [r, g, b, a].map((v) => v.toFixed(5)).join();

function thinned(colors: readonly Rgba[]): Rgba[] {
  const all = [...new Map(colors.map((c) => [keyOf(c), c])).values()];
  if (all.length <= MOST) return all;
  all.sort((a, b) => luminance(a) - luminance(b));
  return Array.from({ length: MOST }, (_, i) => all[Math.round((i * (all.length - 1)) / (MOST - 1))] as Rgba);
}

const blend = (a: Rgba, b: Rgba, t: number): Rgba => {
  const channel = (name: keyof Rgba): number => a[name] + (b[name] - a[name]) * t;
  return { r: channel('r'), g: channel('g'), b: channel('b'), a: channel('a') };
};

function colorAt(p: Point, gradient: readonly Rgba[], { matrix, from, to, radius = 0, offsets }: Ramp): Rgba | undefined {
  const own = apply(matrix, p);
  const [dx, dy] = [own.x - from.x, own.y - from.y];
  const [wx, wy] = to ? [to.x - from.x, to.y - from.y] : [0, 0];
  const length = wx * wx + wy * wy;
  // Without a length, all of it has its last colour.
  const t = to ? (length === 0 ? 1 : (dx * wx + dy * wy) / length) : radius <= 0 ? 1 : Math.hypot(dx, dy) / radius;
  const next = offsets.findIndex((offset) => offset > t);
  if (next === 0) return gradient[0];
  const [a, b, start = 0, end = 1] = [gradient[next - 1], gradient[next], offsets[next - 1], offsets[next]];
  return next < 0 || !a || !b ? gradient.at(-1) : blend(a, b, (t - start) / (end - start));
}

/** The colours that a fill can have at a point: one, or all the ones of a gradient that does not say where they are. */
export function colorsOf(fill: NonNullable<PaintItem['fill']>, p: Point): Rgba[] {
  if (!('gradient' in fill)) return [fill];
  const known = fill.ramp && colorAt(p, fill.gradient, fill.ramp);
  if (known) return [known];
  return fill.gradient.flatMap((color, i) => {
    const next = fill.gradient[i + 1];
    if (!next) return [color];
    return Array.from({ length: BETWEEN }, (_, k) => blend(color, next, k / BETWEEN));
  });
}

const painted = (tops: readonly Rgba[], unders: readonly Rgba[]): Rgba[] => thinned(tops.flatMap((top) => (top.a >= 1 ? [top] : unders.map((under) => over(top, under)))));

/** The faint texture of a page (dots, a grid) covers little and changes nothing that can be read. */
const isTexture = (paint: PaintItem): boolean => paint.isUnread === true && paint.classes.has('oak-page-fill');

const isOnStroke = (p: Point, { line = [], strokeWidth }: PaintItem): boolean =>
  line.some(({ points, closed }) => {
    const ring = closed && points[0] ? [...points, points[0]] : points;
    return ring.some((b, i) => i > 0 && pointSegment(p, ring[i - 1] as Point, b).distance <= strokeWidth / 2);
  });

export class Backdrop {
  private readonly paints: Index<PaintItem>;

  constructor(
    private readonly snapshot: Snapshot,
    indexing: Indexing = {},
  ) {
    this.paints = new Index([...snapshot.paints].filter((p) => !isTexture(p)).sort((a, b) => a.z - b.z), indexing);
  }

  /** What is painted at a point before `z`. A stroke counts as a ground only from the width `thick`. */
  at(p: Point, z: number, thick: number, group?: Group): Spot {
    const spot: Spot = { under: [this.snapshot.background], own: [], opacity: group?.opacity ?? 1, isUnread: false, isGradient: false };
    const add = (paint: PaintItem, colors: readonly Rgba[]): void => {
      if (group && paint.owner === group.owner) spot.own = painted(colors.map((c) => faded(c, Math.min(1 / group.opacity, 1 / (c.a || 1)))), spot.own.length > 0 ? spot.own : [{ r: 0, g: 0, b: 0, a: 0 }]);
      else spot.under = painted(colors, spot.under);
      if (colors.every((c) => c.a >= 0.999)) spot.isUnread = spot.isGradient = false;
      if (paint.fill && 'gradient' in paint.fill) spot.isGradient = true;
    };
    const reach = Math.max(0, ...this.wide.map((paint) => paint.strokeWidth)) / 2;
    for (const paint of this.paints.near({ ...p, width: 0, height: 0 }, reach)) {
      if (paint.z >= z) break;
      if (insideRegion(p, paint.region)) {
        if (paint.isUnread || paint.isIcon) spot.isUnread = true;
        else if (paint.fill) add(paint, colorsOf(paint.fill, p));
      }
      if (paint.stroke && paint.strokeWidth >= thick && isOnStroke(p, paint)) add(paint, [paint.stroke]);
    }
    return spot;
  }

  /** The paints whose stroke is wide enough to be under a letter. */
  private get wide(): readonly PaintItem[] {
    return (this.wideOnes ??= this.paints.items.filter((p) => p.strokeWidth > 4));
  }
  private wideOnes: readonly PaintItem[] | undefined;
}

export interface Pair {
  ink: Rgba;
  ground: Rgba;
}

/** The ink and its ground as they reach the eye, for each colour that the ground can have. `isWhole`: without the opacity of the group. */
export function pairsOn(color: Rgba, { under, own, opacity }: Spot, isWhole = false): Pair[] {
  const o = isWhole ? 1 : opacity;
  const inner = own.length > 0 ? own : [{ r: 0, g: 0, b: 0, a: 0 }];
  const ink = faded(color, Math.min(1 / opacity, 1 / (color.a || 1)));
  return under.flatMap((below) => inner.map((ground) => ({ ink: over(faded(over(ink, ground), o), below), ground: over(faded(ground, o), below) })));
}

/** A halo thinner than this, in pixels of each side, does not part the letters from what is behind. */
const HALO = 1;

/** With a halo around the letters, the halo is what they stand on. */
export function withHalo(spot: Spot, { halo }: TextRun, scale: number): Spot {
  if (!halo || (halo.width / 2) * scale < HALO) return spot;
  const color = faded(halo.color, Math.min(1 / spot.opacity, 1 / (halo.color.a || 1)));
  return { ...spot, own: painted([color], spot.own.length > 0 ? spot.own : [{ r: 0, g: 0, b: 0, a: 0 }]), isUnread: spot.isUnread && color.a < 0.999, isGradient: spot.isGradient && color.a < 0.999 };
}

/** Points of the letters of a run, away from its ends, which are not known so well. */
export function pointsOf({ ink }: TextRun, scale: number): Point[] {
  const [a, b, c, d] = ink[0] ?? [];
  if (!a || !b || !c || !d) return [];
  const length = Math.hypot(b.x - a.x, b.y - a.y) * scale;
  const count = Math.min(24, Math.max(3, Math.ceil(length / 6)));
  return Array.from({ length: count }, (_, i) => 0.05 + (0.9 * (i + 0.5)) / count).flatMap((u) =>
    [0.3, 0.7].map((v) => {
      const mixed = (k: Axis): number => (a[k] * (1 - u) + b[k] * u) * (1 - v) + (d[k] * (1 - u) + c[k] * u) * v;
      return { x: mixed('x'), y: mixed('y') };
    }),
  );
}
