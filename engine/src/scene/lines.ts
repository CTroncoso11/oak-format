import { addStyle, attributeOf, classesOf, elementsIn, hasClass, isElement, readMarkup, setAttribute, wrapChildren, writeMarkup, type MarkupElement } from '../motion/markup.js';
import { r, type LineEnd } from '../render/geometry.js';
import { headScale } from '../render/paint.js';
import { theme } from '../theme.js';
import { declares, paintShape, shapeColor } from './boxes.js';
import { dashMove } from './dashes.js';
import { pointsBetween } from './join.js';
import { distance, linePoints } from './line.js';
import type { Move, Moves } from './moves.js';
import { childWith, drawnIn, type DrawnLine, type Parts } from './parts.js';
import type { Sheet } from './sheet.js';
import type { ScenePiece, SceneValue } from './types.js';
import { isNamedWidth, thinInPrint } from './usual-look.js';

/* What moves in a connection or a free arrow: the line that is seen, its own heads, its texts and what already runs over it. */

const ENDS: readonly LineEnd[] = ['start', 'end'];

/** The heads that the theme gives to each kind of connection. */
const KIND_HEADS: Readonly<Record<string, string>> = { 'e-sync': 'arr', 'e-async': 'arr-open', 'e-ret': 'arr-open-muted', 'e-prop': 'arr-prop', 'e-risk': 'arr-risk', 'e-both': 'arr', 'e-flow': 'arr' };

/** The variables that give those heads the colours of `style page`. */
const PAGE_HEAD_VARS: Readonly<Record<string, string>> = { arr: '--head', 'arr-open': '--head-open', 'arr-open-muted': '--head-muted' };

const REFERENCE = /^url\(#([^)]+)\)$/;
const declared = (style: string, name: string): string | undefined => new RegExp(`(?:^|;)\\s*${name}:([^;]+)`).exec(style)?.[1];

/** The id of the head that is seen at an end: its own style, then the one of its colour, its kind and its attribute. */
function headAt(line: MarkupElement, end: LineEnd): string | undefined {
  const style = attributeOf(line, 'style') ?? '';
  const classes = classesOf(line);
  const isBoth = classes.includes('e-both');
  const own = declared(style, `marker-${end}`);
  const colored = classes.includes('em') && (end === 'end' || isBoth) ? declared(style, '--em') : undefined;
  const kind = end === 'end' || isBoth ? classes.map((name) => (Object.hasOwn(KIND_HEADS, name) ? KIND_HEADS[name] : undefined)).find((name) => name !== undefined) : undefined;
  const written = own ?? colored ?? (kind && `url(#${kind})`) ?? attributeOf(line, `marker-${end}`);
  return written && REFERENCE.exec(written.trim())?.[1];
}

/** The heads that a drawing can use: its own ones and those of the theme, which it only names. */
export class Heads {
  private readonly known = new Map<string, MarkupElement>();
  private isWhole = false;

  constructor(svg: MarkupElement) {
    this.keep(svg);
    const style = attributeOf(svg, 'style') ?? '';
    for (const [id, name] of Object.entries(PAGE_HEAD_VARS)) {
      const own = REFERENCE.exec(declared(style, name)?.trim() ?? '')?.[1];
      const head = own === undefined ? undefined : this.known.get(own);
      if (head) this.known.set(id, head);
    }
  }

  private keep(root: MarkupElement): void {
    for (const el of elementsIn(root)) {
      const id = el.name === 'marker' ? attributeOf(el, 'id') : undefined;
      if (id !== undefined && !this.known.has(id)) this.known.set(id, el);
    }
  }

  find(id: string): MarkupElement | undefined {
    if (!this.known.has(id) && !this.isWhole) {
      this.keep(readMarkup(theme().defs));
      this.isWhole = true;
    }
    return this.known.get(id);
  }
}

const isPaint = (value: string): boolean => value !== 'none' && value !== 'currentColor';

interface OwnHead {
  id: string;
  el: MarkupElement;
  /** The colour that it has in the drawing: in a dark theme, not always the one of its line. */
  color: string;
  /** Its size comes from the width of its line. */
  follows: boolean;
}

/** The print theme gives its width to a connection without one by number, so this one leaves it until it changes. */
const isThinInPrint = ({ role, look }: ScenePiece): boolean => role !== 'arrow' && typeof look.weight !== 'number';

/** A head with a colour and, when the width of its line changes, with a size of its own, which start as they are. */
function ownHead(sheet: Sheet, { rest }: ScenePiece, head: MarkupElement, resizes: boolean): OwnHead | undefined {
  const [el] = readMarkup(writeMarkup(head)).children.filter(isElement);
  if (!el) return undefined;
  const id = sheet.newId();
  setAttribute(el, 'id', id);
  const follows = attributeOf(el, 'markerUnits') !== 'userSpaceOnUse';
  if (resizes && follows) {
    const width = typeof rest.weight === 'number' ? rest.weight : 1;
    for (const side of ['markerWidth', 'markerHeight']) setAttribute(el, side, String(r(Number(attributeOf(el, side) ?? 3) * width)));
    setAttribute(el, 'markerUnits', 'userSpaceOnUse');
  }
  let color = String(rest.color);
  for (const part of elementsIn(el)) {
    for (const paint of ['fill', 'stroke']) {
      const drawn = attributeOf(part, paint);
      if (drawn === undefined || !isPaint(drawn)) continue;
      color = drawn;
      setAttribute(part, paint, 'currentColor');
    }
  }
  addStyle(el, `color:${color}`);
  sheet.defs.push(el);
  return { id, el, color, follows };
}

/** How much a head grows with its line. The ones of the kinds of connection follow every width, and the others only a width by number. */
function headGrowth(piece: ScenePiece, shared: string): (weight: SceneValue) => number {
  const isOfKind = Object.values(KIND_HEADS).includes(shared) || shared.startsWith('oak-m-');
  const size = (weight: number): number => (isOfKind ? Math.sqrt(weight) : isNamedWidth(piece, weight) ? 1 : headScale(weight));
  return (weight) => thousandths(size(Number(weight)) / size(Number(piece.rest.weight)));
}

/** Its own heads, for a line whose colour or whose width changes: the others share theirs. */
function takeHeads(sheet: Sheet, heads: Heads, piece: ScenePiece, line: MarkupElement, moves: Moves): void {
  const made = new Map<string, string>();
  for (const end of ENDS) {
    const shared = headAt(line, end);
    const head = shared === undefined ? undefined : heads.find(shared);
    if (shared === undefined || !head) continue;
    const known = made.get(shared) ?? takeHead(sheet, piece, shared, head, moves);
    if (known === undefined) continue;
    made.set(shared, known);
    addStyle(line, `marker-${end}:url(#${known})`);
  }
}

function takeHead(sheet: Sheet, piece: ScenePiece, shared: string, head: MarkupElement, moves: Moves): string | undefined {
  const [color, weight] = [moves.get('color'), moves.get('weight')];
  const own = ownHead(sheet, piece, head, weight !== undefined);
  if (!own) return undefined;
  const { rest } = piece;
  const seen = (tone: SceneValue | undefined): string => (piece.role === 'arrow' ? shapeColor(sheet, piece, tone) : String(tone));
  const painted = pointsBetween([color, weight], [rest.color, rest.weight], ([tone, width]) => (tone === rest.color && width === rest.weight ? own.color : seen(tone)));
  sheet.play([own.el], painted, declares('color'));
  if (weight) {
    const growth = headGrowth(piece, shared);
    setAttribute(own.el, 'overflow', 'visible');
    const drawing = wrapChildren(own.el, 'oak-head');
    addStyle(drawing, `transform-origin:${attributeOf(own.el, 'refX') ?? 0}px ${attributeOf(own.el, 'refY') ?? 0}px`);
    const usual = own.follows && isThinInPrint(piece) ? `calc(${thinInPrint(rest.weight)}/${String(rest.weight)})` : undefined;
    sheet.play([drawing], weight, (value) => `scale:${(value === rest.weight ? usual : undefined) ?? growth(value)}`);
  }
  return own.id;
}

/** How wide the line that uncovers another one is: it holds its heads too. */
const COVER_WIDTH = 40;
/** The gap is longer than the line, and it starts a bit after the end, so the round end of the line is not seen at the start. */
const COVER = { dash: '1 1.2', hidden: 1.1 };

const thousandths = (value: number): number => Math.round(value * 1000) / 1000 || 0;

/** Shows a line as if it were drawn from its origin, whatever its dashes and its heads are. */
function uncover(sheet: Sheet, piece: ScenePiece, move: Move, group: MarkupElement, seen: readonly MarkupElement[]): void {
  const whole = [...group.children].filter(isElement).find((el) => hasClass(el, 'oak-hit')) ?? seen[0];
  const d = whole && attributeOf(whole, 'd');
  const points = linePoints(d ?? '');
  const [first, last] = [points[0], points.at(-1)];
  const origin = piece.line?.[0];
  if (!d || !first || !last || !origin) return;
  const isBackwards = distance(origin, last) < distance(origin, first);
  const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)];
  const [left, top] = [Math.min(...xs) - COVER_WIDTH, Math.min(...ys) - COVER_WIDTH];
  const room = `x="${r(left)}" y="${r(top)}" width="${r(Math.max(...xs) + COVER_WIDTH - left)}" height="${r(Math.max(...ys) + COVER_WIDTH - top)}"`;
  const id = sheet.newId();
  const [mask] = readMarkup(`<mask id="${id}" maskUnits="userSpaceOnUse" ${room}><path d="${d}" pathLength="1" fill="none" stroke="#fff" stroke-width="${COVER_WIDTH}" stroke-linecap="square" stroke-linejoin="round" stroke-dasharray="${COVER.dash}"/></mask>`).children.filter(isElement);
  if (!mask) return;
  sheet.play(mask.children.filter(isElement), move, (value) => `stroke-dashoffset:${thousandths((isBackwards ? -1 : 1) * (1 - Number(value)) * COVER.hidden)}`);
  sheet.defs.push(mask);
  for (const el of seen) setAttribute(el, 'mask', `url(#${id})`);
}

const isOverlay = (el: MarkupElement): boolean => hasClass(el, 'oak-hit') || hasClass(el, 'oak-march');

/** What a connection has over it: its texts, and the packets that always pass. */
const layerOf = (label: MarkupElement): MarkupElement => childWith(label, 'oak-own') ?? wrapChildren(label, 'oak-own');

/** Moves a connection. `written`: the animations that a preset already plays in its line and in what runs over it. */
export function moveLine(sheet: Sheet, heads: Heads, piece: ScenePiece, moves: Moves, { group, labels }: DrawnLine, written: { line?: string; layer?: string }): void {
  const isArrow = piece.role === 'arrow';
  const line = group.children.filter(isElement).find((el) => el.name === 'path' && !isOverlay(el));
  if (!line) return;
  const running = childWith(group, 'oak-mv');
  const [opacity, color, weight, drawn] = [moves.get('opacity'), moves.get('color'), moves.get('weight'), moves.get('drawn')];
  if (color || weight) takeHeads(sheet, heads, piece, line, moves);
  if (isArrow) paintShape(sheet, piece, moves, group);
  else sheet.play([line], color, (value) => `stroke:${String(value)}`);
  sheet.play([line], opacity, (value) => `opacity:${String(value)}`);
  sheet.play([line], weight, (value) => `stroke-width:${value === piece.rest.weight && isThinInPrint(piece) ? thinInPrint(value) : String(value)}`);
  sheet.play([line], dashMove(piece, moves), String);
  const texts = isArrow ? [...drawnIn(group)].filter((el) => hasClass(el, 'oak-arrow-label')) : labels;
  if (opacity) sheet.play(texts.map(layerOf), opacity, (value) => `opacity:${String(value)}`);
  if (running) {
    for (const el of running.children.filter(isElement)) {
      if (opacity) setAttribute(el, 'stroke-opacity', undefined);
      if (color && !isArrow) addStyle(el, 'stroke:currentColor');
    }
    if (opacity) setAttribute(running, 'stroke-opacity', String(piece.rest.opacity ?? 1));
    sheet.play([running], opacity, (value) => `stroke-opacity:${String(value)}`);
    if (color && !isArrow) sheet.show([running], piece.rest.color, color, (value) => `color:${String(value)}`);
  }
  if (drawn) uncover(sheet, piece, drawn, group, running ? [line, running] : [line]);
  if (written.line !== undefined && sheet.rules.has(line)) sheet.rules.addWritten(line, written.line);
  if (running && written.layer !== undefined && sheet.rules.has(running)) sheet.rules.addWritten(running, written.layer);
}

/** The line under a participant of a sequence is seen as much as its head. */
export function moveLife(sheet: Sheet, parts: Parts, { path = [] }: ScenePiece, moves: Moves): void {
  const life = parts.life(path.join('.'));
  if (life) sheet.play([life], moves.get('opacity'), (value) => `opacity:${String(value)}`);
}
