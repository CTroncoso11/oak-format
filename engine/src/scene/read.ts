import type { EdgeLine, MotionPreset } from '../model/kinds.js';
import { isDash } from '../model/look/table.js';
import type { Json } from '../model/model.js';
import { motionGraph } from '../motion/graph.js';
import { classList, tags, type Tag } from '../motion/markup.js';
import type { MotionBox } from '../motion/types.js';
import { MARK_COLORS, isBodyFigure } from '../render/dress.js';
import { effectsOf } from '../render/effects.js';
import { shapeTone } from '../render/nodes/shape.js';
import { paintHex } from '../render/paint.js';
import { placedBox } from '../render/place.js';
import { dashArray } from '../render/shape-geometry.js';
import { EdgeLineSchema, EdgeWeightSchema } from '../specs/style.js';
import { withTexts } from './content/texts.js';
import { linePoints } from './line.js';
import { PlaceNames, isPlace, ownerOf } from './places.js';
import { shadowValues } from './shadows.js';
import { themeLook } from './theme-look.js';
import type { SceneInput, ScenePiece, ScenePoint, SceneSource, SceneValues, SourcePiece } from './types.js';
import { BANDS, MESSAGE } from './parts.js';
import { ARROW_WIDTH, BODY_LOOKS, BODY_WIDTH, LINE_LOOKS, drawnText, usualLook, usualText, widthOf, type UsualLook } from './usual-look.js';

/* Where each piece is in its drawing, and what is seen of it before anything moves. */

/** What the group of a piece says of it. */
interface Drawn {
  attrs: ReadonlyMap<string, string>;
  look: UsualLook;
  /** Corners of a body that is a rectangle. */
  radius?: number;
  title?: string;
  /** The colour of its series or its branch. */
  tint?: string;
  /** The body of a piece without a table of looks was found. */
  isMarked?: true;
  /** The base line of its lowest text. */
  lowest?: number;
  band?: true;
  /** The line that is seen, and the one from box to box, which a wide head does not shorten. */
  seen?: string;
  whole?: string;
}

/** What goes around the boxes of a graph. */
const GROUPS: readonly string[] = ['oak-zone', 'oak-lane'];
const PIECE_CLASSES: readonly string[] = ['oak-node', 'oak-zone', 'oak-lane', 'oak-shape'];
/** Parts of a box that are not its body. */
const NOT_BODY: readonly string[] = ['oak-detail', 'c4-light'];
/** A mark without a value, which is not in the attributes. */
const IS_BODY = /\sdata-body[\s/>]/;
const OWN_FILL = /(?:^|;)\s*fill:\s*(#[\da-f]{6}|var\(--ink\))/i;

const has = (classes: readonly string[], some: readonly string[]): boolean => some.some((name) => classes.includes(name));

/** The body of a piece of a type without boxes, whose look only the theme knows. */
function readMark(drawn: Drawn, tag: Tag, classes: readonly string[]): void {
  const group = classList(drawn.attrs);
  const series = [...classes, ...group].find((name) => MARK_COLORS.test(name)) ?? classes.find((name) => /^mm-c\d+$/.test(name)) ?? group.find((name) => /^mm-c\d+$/.test(name));
  if (series !== undefined) drawn.tint ??= themeLook([series]).color;
  if (drawn.isMarked || !isBodyFigure(tag.name, classes) || tag.attrs.get('fill') === 'transparent') return;
  drawn.isMarked = true;
  if (tag.name === 'rect') drawn.radius ??= Number(tag.attrs.get('rx') ?? 0);
  const { fill = tag.attrs.get('fill'), stroke, weight } = themeLook(classes, group);
  const seen = (paint: string): string => (paint === 'currentColor' ? (drawn.tint ?? paint) : paint);
  drawn.look = { ...(fill === undefined ? {} : { fill: seen(fill) }), stroke: stroke === undefined ? 'none' : seen(stroke), ...(weight === undefined ? {} : { weight }) };
  // The line of a series has no background: what is painted of it is its colour.
  if (drawn.tint !== undefined && !group.some((name) => name.startsWith('mm-'))) drawn.look.fill = drawn.tint;
}

/** A variable that only its group has is not known where the filters are. */
const isKnownThere = (color: string): boolean => !color.startsWith('var(--gc');

function lightOf({ stroke, fill }: SceneValues, { tint }: Drawn): Pick<ScenePiece, 'light'> {
  const seen = tint ?? (stroke === 'none' ? fill : undefined);
  return typeof seen === 'string' && isKnownThere(seen) && seen !== 'none' ? { light: seen } : {};
}

function readBody(drawn: Drawn, tag: Tag, classes: readonly string[]): void {
  const marked = IS_BODY.test(tag.raw);
  if ((marked || classes.includes('sm-comp')) && tag.name === 'rect') drawn.radius ??= Number(tag.attrs.get('rx') ?? 0);
  if (has(classes, BANDS)) drawn.band = true;
  // The faces of a box in 3D are not its body.
  const isFace = tag.name === 'path' && classes.length === 1 && classes[0] === 'n-soft';
  const found = has(classes, NOT_BODY) || isFace ? undefined : usualLook(BODY_LOOKS, classes);
  if (!found) {
    if (drawn.attrs.has('data-path') || has(classList(drawn.attrs), GROUPS)) readMark(drawn, tag, classes);
    return;
  }
  const { fill, stroke, weight, line } = found;
  if (fill !== undefined) drawn.look.fill ??= fill;
  if (stroke === undefined || drawn.look.stroke !== undefined) return;
  const dash = line ?? tag.attrs.get('stroke-dasharray');
  Object.assign(drawn.look, { stroke, weight: marked ? BODY_WIDTH : weight, line: dash, ...(dash !== undefined && tag.attrs.get('stroke-linecap') !== 'round' ? { flat: true } : {}) });
}

function readShape(drawn: Drawn, tag: Tag, classes: readonly string[]): void {
  if (drawn.seen !== undefined || drawn.radius !== undefined || !classes.includes('sh-body')) return;
  if (tag.name === 'rect') drawn.radius = Number(tag.attrs.get('rx') ?? 0);
  drawn.seen = tag.attrs.get('d') ?? '';
  const dash = tag.attrs.get('stroke-dasharray');
  if (dash !== undefined) drawn.look.line = dash === dashArray('dotted') ? 'dotted' : 'dashed';
}

function readLine(drawn: Drawn, tag: Tag, classes: readonly string[]): void {
  const d = tag.name === 'path' ? tag.attrs.get('d') : undefined;
  if (d === undefined) return;
  if (classes.includes('oak-hit')) drawn.whole ??= d;
  else if (drawn.seen === undefined) {
    drawn.seen = d;
    drawn.look = usualLook(LINE_LOOKS, classes) ?? {};
  }
}

function readTitle(drawn: Drawn, tag: Tag, classes: readonly string[]): void {
  if (tag.name !== 'text') return;
  drawn.lowest = Math.max(drawn.lowest ?? -Infinity, Number(tag.attrs.get('y') ?? 0));
  if (drawn.title !== undefined || classes.includes('tgt')) return;
  if (usualText(classes).quiet) return;
  const { attrs } = drawn;
  drawn.title = OWN_FILL.exec(tag.attrs.get('style') ?? '')?.[1]?.toLowerCase() ?? drawnText(classes, { classes: classList(attrs), ink: attrs.get('data-ink'), style: attrs.get('style') });
}

interface Drawing {
  byId: Map<string, Drawn>;
  places: PlaceNames;
  edges: Map<number, Drawn>;
}

/** A bar of a series is a part of it, and not a piece. */
function isPartOf({ attrs }: Tag, stack: readonly { drawn?: Drawn }[]): boolean {
  const owner = ownerOf(attrs.get('data-path'));
  return owner !== undefined && stack.some(({ drawn }) => drawn?.attrs.get('data-path') === owner);
}

function readDrawing(svg: string): Drawing {
  const byId = new Map<string, Drawn>();
  const places = new PlaceNames();
  const edges = new Map<number, Drawn>();
  const stack: { name: string; legend: boolean; drawn?: Drawn; read: (drawn: Drawn, tag: Tag, classes: readonly string[]) => void }[] = [];
  for (const tag of tags(svg)) {
    const owner = stack.at(-1);
    if (tag.close) {
      const at = stack.map(({ name }) => name).lastIndexOf(tag.name);
      if (at >= 0) stack.length = at;
      continue;
    }
    const classes = classList(tag.attrs);
    const legend = (owner?.legend ?? false) || classes.includes('legend');
    let frame = { name: tag.name, legend, read: owner?.read ?? readBody, ...(owner?.drawn ? { drawn: owner.drawn } : {}) };
    const isEdge = tag.name === 'g' && (classes.includes('oak-edge') || classes.includes(MESSAGE));
    if (!legend && tag.name === 'g' && (isEdge || (has(classes, PIECE_CLASSES) && !isPartOf(tag, stack)))) {
      const drawn: Drawn = { attrs: tag.attrs, look: {} };
      const id = tag.attrs.get('data-id');
      const index = Number(tag.attrs.get('data-index'));
      if (isEdge && !edges.has(index)) edges.set(index, drawn);
      if (!isEdge && id !== undefined && !byId.has(id)) byId.set(id, drawn);
      const place = isEdge ? undefined : places.next(tag.attrs.get('data-path'));
      if (place !== undefined) byId.set(place, drawn);
      frame = { name: tag.name, legend, drawn, read: isEdge ? readLine : classes.includes('oak-shape') ? readShape : readBody };
    } else if (owner?.drawn && !stack.some(({ name }) => name === 'defs')) {
      owner.read(owner.drawn, tag, classes);
      readTitle(owner.drawn, tag, classes);
    }
    if (!tag.selfClose) stack.push(frame);
  }
  return { byId, places, edges };
}

function boxOf(attrs: ReadonlyMap<string, string>): MotionBox {
  const [x = 0, y = 0, width = 0, height = 0] = ['data-x', 'data-y', 'data-w', 'data-h'].map((key) => Number(attrs.get(key) ?? 0) || 0);
  return { x, y, width, height };
}

/** The drawing of some relations goes from their target to their origin. */
function lineOf({ from, to, role }: SourcePiece, { attrs, seen, whole }: Drawn): ScenePoint[] {
  const points = linePoints(whole ?? seen ?? '');
  const isTurned = role !== 'arrow' && from !== to && attrs.get('data-from') === to && attrs.get('data-to') === from;
  return isTurned ? points.reverse() : points;
}

/** A text that goes this near of the lower edge of its box, or out of it. */
const NEAR_EDGE = 12;
const lowTextOf = ({ y, height }: MotionBox, { lowest = -Infinity }: Drawn): Pick<ScenePiece, 'lowText'> => (lowest > y + height - NEAR_EDGE ? { lowText: lowest } : {});

const NO_BOX: MotionBox = { x: 0, y: 0, width: 0, height: 0 };
const MOVES = { scale: 1, rotate: 0, x: 0, y: 0 } as const;

const lineName = (line: Json | undefined): EdgeLine | undefined => EdgeLineSchema.safeParse(line).data;
function ownWidth(role: SourcePiece['role'], weight: Json | undefined): number | undefined {
  const read = EdgeWeightSchema.safeParse(weight);
  return read.success ? widthOf(role, read.data) : undefined;
}
const textOf = (value: Json | undefined): string | undefined => (typeof value === 'string' ? value : undefined);
const hex = (paint: Json | undefined): string | undefined => paintHex(textOf(paint));

function restOf({ role, look }: SourcePiece, drawn: Drawn | undefined): SceneValues {
  const opacity = typeof look.opacity === 'number' ? look.opacity : 1;
  const stroke = { opacity, dash: isDash(look.dash) ? look.dash : [], line: lineName(look.line) ?? drawn?.look.line ?? 'solid' };
  const width = ownWidth(role, look.weight);
  if (role === 'edge' || role === 'relation') return { ...stroke, color: hex(look.color) ?? drawn?.look.stroke ?? 'var(--accent)', weight: width ?? drawn?.look.weight ?? widthOf(role, 'normal') };
  if (role === 'arrow') return { ...stroke, color: shapeTone(textOf(look.color)), weight: width ?? ARROW_WIDTH };
  const box = { ...stroke, ...MOVES, ...shadowValues(effectsOf(look)), ...(drawn?.radius === undefined ? {} : { radius: drawn.radius }) };
  if (role === 'zone') {
    const [fill, line] = [hex(look.fill) ?? drawn?.look.fill, hex(look.stroke) ?? drawn?.look.stroke];
    // From `none` a colour does not change little by little.
    const seen = (paint: string): string => (paint === 'none' ? 'transparent' : paint);
    return { opacity, ...MOVES, ...(fill === undefined ? {} : { fill: seen(fill) }), stroke: seen(line ?? 'none'), weight: width ?? drawn?.look.weight ?? 1 };
  }
  if (role === 'shape') return { ...box, color: shapeTone(textOf(look.color)), weight: width ?? BODY_WIDTH };
  const found = drawn?.look ?? {};
  return {
    ...box,
    fill: hex(look.fill) ?? found.fill ?? 'var(--surface)',
    fillTo: hex(look.fillTo) ?? '',
    stroke: hex(look.stroke) ?? found.stroke ?? (found.fill === undefined ? 'var(--blue)' : 'none'),
    textColor: hex(look.textColor) ?? drawn?.title ?? 'var(--ink)',
    weight: width ?? found.weight ?? widthOf(role, 'normal'),
  };
}

/** The pieces of a scene with the place they have in their drawing. */
export function readScene(svg: string, source: SceneSource, preset?: MotionPreset): SceneInput {
  const { byId, places, edges } = readDrawing(svg);
  const graph = motionGraph(svg);
  // What only its place in the file names can be drawn in several groups, or in none.
  const named = source.pieces.flatMap((piece) => (piece.ref.in === 'node' && isPlace(piece.ref.id) ? places.of(piece.ref.id).map((id, i, [first]) => ({ piece: { ...piece, ref: { in: 'node' as const, id } }, ...(i > 0 && first !== undefined ? { whole: first } : {}) })) : [{ piece }]));
  const pieces = named.map(({ piece, whole }: { piece: SourcePiece; whole?: string }, index): ScenePiece => {
    // The dots of a line grow around the middle of all of it, and so they stay on it.
    const around = whole === undefined ? undefined : byId.get(whole);
    const drawn = piece.ref.in === 'edge' ? edges.get(piece.ref.index) : byId.get(piece.ref.id);
    const rest = restOf(piece, drawn);
    const line = drawn && (piece.ref.in === 'edge' || piece.role === 'arrow') ? lineOf(piece, drawn) : [];
    return {
      ...piece,
      index,
      box: drawn ? placedBox(piece.placed, boxOf((around ?? drawn).attrs)) : NO_BOX,
      ...(drawn && (piece.placed || around) ? { base: boxOf(drawn.attrs) } : {}),
      rest,
      ...(drawn && piece.ref.in !== 'edge' ? lowTextOf(boxOf(drawn.attrs), drawn) : {}),
      ...(line.length > 1 ? { line } : {}),
      ...(drawn?.isMarked ? lightOf(rest, drawn) : {}),
      ...(drawn?.look.flat ? { flat: true } : {}),
      ...(drawn?.band ? { band: true } : {}),
      ...(piece.role === 'node' && drawn && !classList(drawn.attrs).includes('oak-node') ? { fixedInk: true } : {}),
    };
  });
  const { x, y, width, height } = graph;
  const { animate, definitions, bodyTypes, data } = source;
  return { frame: { x, y, width, height }, pieces: data?.writes ? withTexts(svg, pieces) : pieces, animate, definitions, ...(bodyTypes ? { bodyTypes } : {}), graph, ...(data ? { data } : {}), ...(preset ? { preset } : {}) };
}
