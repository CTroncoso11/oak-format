import { r, type Point } from './geometry.js';
import { aheadGlyph, shortenLine, type LineEnd } from './line-ends.js';
import { drawnMarkerId, markerDef, type Glyph } from './markers.js';
import { idNumber } from './paint.js';

/* The open head from format 5: short arms, a little wider than their line, with round ends and a sharp tip. */

/** Pixels from the arms to the tip on a line of the usual width. It grows as the other heads do. */
const LENGTH = 7.2;
const USUAL_WIDTH = 1.4;
const SLOPE = 2 / 3;
const ARM = 1.25;
/** What a sharp corner of this slope goes past its point, in widths of the arm. */
const SHARP = Math.hypot(1, SLOPE) / SLOPE / 2;
/** The part of that corner which is wide enough to be seen: it is what touches the box. */
const SEEN = 0.75;
/** Where the head already covers the line and its round end, in widths of the line. */
const UNDER = 1.25;

export interface OpenHead {
  glyph: Glyph;
  /** What the line stops short of the tip. */
  under: number;
}

export function openHead(width: number, headSize = 1): OpenHead {
  const arm = width * ARM * headSize;
  const long = Math.max(LENGTH * Math.sqrt(width / USUAL_WIDTH) * headSize, 1.5 * arm);
  const tip = arm / 2 + long;
  const middle = arm / 2 + long * SLOPE;
  const d = `M${r(arm / 2)} ${r(arm / 2)}L${r(tip)} ${r(middle)}L${r(arm / 2)} ${r(2 * middle - arm / 2)}`;
  return {
    glyph: { w: r(tip + arm * SHARP * SEEN), h: r(2 * middle), body: `<path class="oak-mk-line" style="stroke-width:${r(arm)};stroke-linejoin:miter" d="${d}"/>` },
    under: Math.min(UNDER * width, 0.7 * long),
  };
}

export interface HeadInk {
  width: number;
  headSize?: number | undefined;
  /** What the head is painted with, and the part of its id that says so. */
  color: string;
  name?: string | undefined;
}

/** `ahead`: pixels between the end of the line and the tip. */
export function openMarker(prefix: string, { width, headSize = 1, color, name = color }: HeadInk, ahead: number): { id: string; svg: string } {
  const id = drawnMarkerId(`${prefix}-w${idNumber(width)}`, 'open', name, 1, ahead, headSize);
  return { id, svg: markerDef(id, aheadGlyph(openHead(width, headSize).glyph, ahead, 1), 'oak-mk-tone', `color:${color}`) };
}

const NONE: LineEnd = { back: 0, under: 0 };

/** A line with an open head at its end. */
export function withOpenEnd(points: Point[], prefix: string, ink: HeadInk): { points: Point[]; marker: { id: string; svg: string } } {
  const line = shortenLine(points, NONE, { back: 0, under: openHead(ink.width, ink.headSize).under });
  return { points: line.points, marker: openMarker(prefix, ink, line.end) };
}
