import { addStyle, groupOf, isElement, readMarkup, setAttribute, type MarkupElement } from '../../motion/markup.js';
import { isAlways, type Curve } from '../curve.js';
import type { Parts } from '../parts.js';
import type { Sheet } from '../sheet.js';
import { inLayer, type Scene, type ScenePiece, type TrackPoint } from '../types.js';
import { shownAt, trackOf } from './moments.js';
import { dataSlot, textLines, textSlot, type TextSlot } from './slots.js';
import type { Content, ContentFrame, SceneContent } from './types.js';
import { WHEEL_EASE, wheelOf, type Wheel } from './wheel.js';

/*
 * Puts in the drawing all that a slot shows, one thing over another, and plays when each one is seen. The still drawing keeps what it
 * had: the others are hidden until their rules show them, so every output that plays the rules has them.
 */

interface Placed {
  /** What the drawing has. */
  still: readonly MarkupElement[];
  /** The middle of a line, where what turns over folds. */
  foldAt: number;
  draw: (content: Content) => { el: MarkupElement; wheel?: Wheel };
  /** Puts the new ones after what the drawing has. */
  add: (els: readonly MarkupElement[]) => void;
}

const parentOf = (within: MarkupElement, el: MarkupElement | undefined): MarkupElement | undefined => {
  if (!el) return undefined;
  if (within.children.includes(el)) return within;
  for (const child of within.children) {
    const found = isElement(child) ? parentOf(child, el) : undefined;
    if (found) return found;
  }
  return undefined;
};

const adding = (group: MarkupElement, last: MarkupElement | undefined) => (els: readonly MarkupElement[]): void => {
  const parent = parentOf(group, last) ?? group;
  parent.children.splice(last ? parent.children.indexOf(last) + 1 : parent.children.length, 0, ...els);
};

function textPlace(sheet: Sheet, group: MarkupElement, slot: TextSlot): Placed {
  const { lines, y, pitch, letters } = slot;
  return {
    still: lines,
    foldAt: y + ((Math.max(1, lines.length) - 1) * pitch) / 2 - letters.size * 0.35,
    draw: (content) => {
      if (!('text' in content)) return { el: groupOf('oak-slot', readMarkup(content.svg).children) };
      if (content.rollFrom === undefined) return { el: groupOf('oak-slot', textLines(slot, content.text)) };
      const wheel = wheelOf(slot, content.rollFrom, content.text, sheet.newId());
      return { el: groupOf('oak-slot', [wheel.group]), wheel };
    },
    add: adding(group, lines.at(-1)),
  };
}

function placeOf(sheet: Sheet, group: MarkupElement, name: string, piece: ScenePiece): Placed | undefined {
  if (name === 'title' || name === 'subtitle') {
    const slot = textSlot(group, name, piece);
    return slot && textPlace(sheet, group, slot);
  }
  const own = dataSlot(group, name);
  if (!own) return undefined;
  return { still: [own], foldAt: piece.box.y + piece.box.height / 2, draw: (content) => ({ el: groupOf('oak-slot', 'svg' in content ? readMarkup(content.svg).children : []) }), add: adding(group, own) };
}

function playShown(sheet: Sheet, els: readonly MarkupElement[], { opacity, squash }: { opacity: Curve; squash: Curve }, rest: number, foldAt: number, totalMs: number): void {
  const play = (curve: Curve, still: number, declaration: (value: unknown) => string): void => {
    if (!isAlways(curve, still)) sheet.play(els, { points: trackOf(curve), totalMs, always: false }, declaration);
  };
  play(opacity, rest, (value) => `opacity:${String(value)}`);
  if (isAlways(squash, 1)) return;
  for (const el of els) addStyle(el, `transform-origin:0 ${Math.round(foldAt * 10) / 10}px`);
  play(squash, 1, (value) => `scale:1 ${String(value)}`);
}

/** The same without what is between two frames: a number goes at once to its end. */
function calmFrames(frames: readonly ContentFrame[]): (ContentFrame & { at: number })[] {
  const ends = frames.flatMap(({ atMs, content, isPassing, calmAtMs = atMs }, at) => (isPassing ? [] : [{ atMs: calmAtMs, content, at }]));
  return ends.filter(({ atMs }, i) => {
    const next = ends[i + 1];
    return next === undefined || next.atMs - atMs >= CALM_MS;
  });
}
/** What lasts less than this is part of a movement. */
const CALM_MS = 120;

function rollPoints({ atMs, overMs = 0 }: ContentFrame, shift: number, totalMs: number): TrackPoint[] {
  const end: TrackPoint = { atMs: Math.min(totalMs, atMs + overMs), value: -shift, ease: WHEEL_EASE };
  return [{ atMs: 0, value: 0 }, { atMs, value: 0, ease: 'linear' }, end, { atMs: totalMs, value: -shift, ease: 'linear' }];
}

function drawContent(sheet: Sheet, group: MarkupElement, piece: ScenePiece, { slot, frames, isStillWhenCalm }: SceneContent, totalMs: number): void {
  const place = placeOf(sheet, group, slot, inLayer(piece));
  if (!place || frames.length === 0) return;
  const drawn = frames.map((frame) => {
    const { el, wheel } = place.draw(frame.content);
    setAttribute(el, 'opacity', '0');
    for (const { el: column, shift } of wheel?.columns ?? []) sheet.play([column], { points: rollPoints(frame, shift, totalMs), totalMs, always: false }, (value) => `translate:0 ${String(value)}px`);
    return el;
  });
  place.add(drawn);
  playShown(sheet, place.still, shownAt(frames, -1, totalMs), 1, place.foldAt, totalMs);
  drawn.forEach((el, i) => playShown(sheet, [el], shownAt(frames, i, totalMs), 0, place.foldAt, totalMs));
  if (isStillWhenCalm) return;
  const calm = calmFrames(frames);
  const calmSheet = sheet.calm;
  playShown(calmSheet, place.still, shownAt(calm, -1, totalMs), 1, place.foldAt, totalMs);
  calm.forEach(({ at }, i) => playShown(calmSheet, drawn.slice(at, at + 1), shownAt(calm, i, totalMs), 0, place.foldAt, totalMs));
}

/** Before the pieces move: what is new takes the colours of the texts of its box. */
export function drawContents(sheet: Sheet, parts: Parts, { contents = [], pieces, totalMs }: Scene): void {
  if (contents.length === 0) return;
  const byIndex = new Map(pieces.map((piece) => [piece.index, piece]));
  for (const content of contents) {
    const piece = byIndex.get(content.piece);
    const group = piece && piece.ref.in !== 'edge' ? parts.box(piece.ref.in, piece.ref.id) : undefined;
    if (piece && group) drawContent(sheet, group, piece, content, totalMs);
  }
}
