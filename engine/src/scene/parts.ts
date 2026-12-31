import { attributeOf, classesOf, elementsIn, hasClass, isElement, type MarkupElement, numberOf } from '../motion/markup.js';
import { isBodyShape } from '../render/dress.js';
import type { Box } from '../render/geometry.js';
import { outlineLines } from '../render/geometry/outline.js';
import { PlaceNames } from './places.js';
import type { PieceRef } from './types.js';
import { BODY_LOOKS, usualLook } from './usual-look.js';
import type { Inked } from '../render/paint.js';

/* Where each thing of a piece is in its drawing. */

type Place = Exclude<PieceRef['in'], 'edge'>;
const PLACES: Readonly<Record<string, Place>> = { 'oak-node': 'node', 'oak-zone': 'zone', 'oak-lane': 'zone', 'oak-shape': 'shape' };
/** A state with others inside is drawn as a zone, and it is a node. */
const ALSO: Readonly<Record<Place, readonly Place[]>> = { node: ['node', 'zone'], zone: ['zone', 'node'], shape: ['shape'] };
/** The group of a message of a sequence, inside the one that a person selects. */
export const MESSAGE = 'oak-msg';
const LABELS: readonly string[] = ['oak-elabel', 'oak-eend', 'oak-ecard'];

export interface DrawnLine {
  group: MarkupElement;
  /** The groups with its texts. */
  labels: MarkupElement[];
}

/** The groups of a drawing by what they draw. */
export class Parts {
  private readonly boxes = new Map<string, MarkupElement>();
  private readonly lines = new Map<number, MarkupElement>();
  private readonly labels = new Map<number, MarkupElement[]>();
  private readonly places = new PlaceNames();
  private readonly lives = new Map<string, MarkupElement>();
  /** What holds the last connection, and that connection. */
  lastLine?: { parent: MarkupElement; line: MarkupElement };

  constructor(readonly svg: MarkupElement) {
    this.read(svg);
  }

  private read(parent: MarkupElement, holder = parent, around: readonly string[] = []): void {
    for (const el of parent.children) {
      if (!isElement(el)) continue;
      const classes = classesOf(el);
      if (classes.includes('legend')) continue;
      if (el.name === 'g') this.keep(el, classes, parent, holder, around);
      const path = attributeOf(el, 'data-path');
      this.read(el, parent, path === undefined ? around : [...around, path]);
    }
  }

  private keep(el: MarkupElement, classes: readonly string[], parent: MarkupElement, holder: MarkupElement, around: readonly string[]): void {
    const index = Number(attributeOf(el, 'data-index'));
    if (classes.includes('oak-edge')) {
      if (!this.lines.has(index)) this.lines.set(index, el);
      this.lastLine = { parent, line: el };
      return;
    }
    if (classes.includes(MESSAGE)) {
      this.lines.set(index, el);
      this.labels.set(index, el.children.filter((child): child is MarkupElement => isElement(child) && hasClass(child, 'oak-msg-over')));
      // The packets go over its whole group and not inside it.
      this.lastLine = { parent: holder, line: parent };
      return;
    }
    const life = attributeOf(el, 'data-life');
    if (life !== undefined) this.lives.set(life, el);
    if (classes.some((name) => LABELS.includes(name))) {
      this.labels.set(index, [...(this.labels.get(index) ?? []), el]);
      return;
    }
    const id = attributeOf(el, 'data-id');
    const place = classes.map((name) => (Object.hasOwn(PLACES, name) ? PLACES[name] : undefined)).find((found) => found !== undefined);
    if (place === undefined) return;
    const named = this.places.next(attributeOf(el, 'data-path'), around);
    if (named !== undefined) this.boxes.set(`${place} ${named}`, el);
    const key = `${place} ${id ?? ''}`;
    if (id !== undefined && !this.boxes.has(key)) this.boxes.set(key, el);
  }

  /** The groups that have some of these boxes right inside. */
  holdersOf(boxes: ReadonlySet<MarkupElement>): MarkupElement[] {
    return [this.svg, ...elementsIn(this.svg)].filter(({ children }) => children.some((child) => isElement(child) && boxes.has(child)));
  }

  box(place: Place, id: string): MarkupElement | undefined {
    return ALSO[place].map((in_) => this.boxes.get(`${in_} ${id}`)).find((el) => el !== undefined);
  }

  /** The line under a participant of a sequence, by the path of that one. */
  life(path: string): MarkupElement | undefined {
    return this.lives.get(path);
  }

  line(index: number): DrawnLine | undefined {
    const group = this.lines.get(index);
    return group && { group, labels: this.labels.get(index) ?? [] };
  }
}

export const childWith = (el: MarkupElement, name: string): MarkupElement | undefined => el.children.find((child): child is MarkupElement => isElement(child) && hasClass(child, name));

/** What a look moved and grew: inside it the drawing is where it was laid out. */
export const dressLayer = (el: MarkupElement): MarkupElement => childWith(el, 'oak-dress') ?? el;

/** The data of a case on a box. */
export const TAGS = 'oak-tags';

/** What a piece draws, without what it only defines, the groups that other pieces have inside it or its tags, which have their own colours. */
export function* drawnIn(el: MarkupElement): Generator<MarkupElement> {
  for (const child of el.children) {
    if (!isElement(child) || child.name === 'defs' || classesOf(child).some((name) => Object.hasOwn(PLACES, name) || name === TAGS)) continue;
    yield child;
    yield* drawnIn(child);
  }
}

const isLineOnly = (classes: readonly string[]): boolean => classes.includes('oak-detail') || classes.includes('c4-light');
/** The line of a state with others inside, which goes over the band of its title. */
const isOutline = (classes: readonly string[]): boolean => classes.includes('sm-outline');
/** The faces at the side of a box in 3D keep their colour. */
const isFace = (el: MarkupElement, classes: readonly string[]): boolean => el.name === 'path' && classes.length === 1 && classes[0] === 'n-soft';
/** The parts of a figure that are full of its colour, and its letter: they have no line until one is written. */
const isSolid = (classes: readonly string[]): boolean => classes.includes('oak-solid') || classes.includes('oak-glyph');
/** The shade along the top of a window. */
const isTopShade = (el: MarkupElement, classes: readonly string[]): boolean => classes.includes('oak-shade') && /^M[\d.-]+ [\d.-]+V/.test(attributeOf(el, 'd') ?? '');
/** What only takes the pointer: a figure without a body has it in place of one. */
const isArea = (classes: readonly string[]): boolean => classes.includes('oak-body') || classes.includes('oak-ann-hit');
export const isBody = (el: MarkupElement): boolean => attributeOf(el, 'data-body') !== undefined || / data-body[\s/>]/.test(el.open);

export interface BodyParts {
  /** What its `fill` paints. */
  fill: MarkupElement[];
  /** What its `stroke` and its border paint. */
  stroke: MarkupElement[];
  /** Its outline, when it is a rectangle, with what follows its corners. */
  corners: MarkupElement[];
  /** The rectangles that go inside that outline, all along it. */
  inner: MarkupElement[];
  /** What goes along its top and is cut by its corners: the band of the title of a table. */
  bands: MarkupElement[];
}

/** The bands of the title in the tables of er and class. */
export const BANDS: readonly string[] = ['er-head', 'cls-head'];
/** The outline of what has no body of its own: a table, or a state with others inside. */
export const FRAMES: readonly string[] = ['er-frame', 'cls-frame', 'sm-comp'];

/** The parts that the look of a box paints: those that have its marks already, or those that its classes say. */
export function bodyParts(drawing: MarkupElement): BodyParts {
  const drawn = [...drawnIn(drawing)].map((el) => ({ el, classes: classesOf(el) }));
  const all = drawn.filter(({ el }) => el.name !== 'text' && el.name !== 'g');
  const usual = (key: Inked): MarkupElement[] =>
    all.flatMap(({ el, classes }) => {
      const painted = isLineOnly(classes) || isFace(el, classes) || (key === 'fill' && isOutline(classes)) ? undefined : usualLook(BODY_LOOKS, classes)?.[key];
      return painted === undefined || painted === 'none' ? [] : [el];
    });
  const marked = (names: readonly string[], among = all): MarkupElement[] => among.flatMap(({ el, classes }) => (names.some((name) => classes.includes(name)) ? [el] : []));
  const body = all.flatMap(({ el, classes }) => (isBody(el) && !isArea(classes) ? [el] : []));
  // In a type without boxes nothing says which is the body.
  const isGroup = hasClass(drawing, 'oak-zone') || hasClass(drawing, 'oak-lane');
  const mark = attributeOf(drawing, 'data-path') === undefined && !isGroup ? undefined : drawn.find(({ el }) => isBodyShape(el) && !hasClass(el, 'oak-fx-room'))?.el;
  if (body.length === 0 && mark) body.push(mark);
  const corners = isCaption(drawing) ? [] : [...body, ...marked(FRAMES)].filter(({ name }) => name === 'rect');
  const first = (...lists: MarkupElement[][]): MarkupElement[] => lists.find((list) => list.length > 0) ?? [];
  return {
    fill: first(marked(['oak-bf']), usual('fill'), body),
    stroke: first(marked(['oak-bs', 'oak-bw', 'oak-bd'], drawn), [...new Set([...first(marked(FRAMES), usual('stroke'), body), ...drawn.flatMap(({ el, classes }) => (isLineOnly(classes) || isSolid(classes) ? [el] : []))])]),
    corners,
    inner: marked(['oak-detail', 'sh-detail']).filter((el) => corners.some((outline) => insetOf(el, outline) !== undefined)),
    bands: all.flatMap(({ el, classes }) => (['sm-band', ...BANDS].some((name) => classes.includes(name)) || isTopShade(el, classes) ? [el] : [])),
  };
}

/** The texts of a box; the label of its status has its own colours. */
export const textsIn = (drawing: MarkupElement): MarkupElement[] => [...drawnIn(drawing)].filter((el) => el.name === 'text' && !hasClass(el, 'tgt') && !hasClass(el, 'oak-ct'));

export const rectOf = (el: MarkupElement): Box => ({ x: numberOf(el, 'x'), y: numberOf(el, 'y'), width: numberOf(el, 'width'), height: numberOf(el, 'height') });

/** How far inside another rectangle one is, when it is the same on its four sides. */
export function insetOf(el: MarkupElement, outline: MarkupElement): number | undefined {
  if (el.name !== 'rect') return undefined;
  const [left, top] = ['x', 'y'].map((name) => numberOf(el, name) - numberOf(outline, name));
  const [across, down] = ['width', 'height'].map((name) => (numberOf(outline, name) - numberOf(el, name)) / 2);
  return left === top && left === across && left === down ? left : undefined;
}

function bottomOf(el: MarkupElement): number {
  const at = (name: string): number => numberOf(el, name);
  if (el.name === 'path') return Math.max(...outlineLines(attributeOf(el, 'd') ?? '').flatMap((line) => line.map(({ y }) => y)));
  return el.name === 'ellipse' ? at('cy') + at('ry') : at('y') + at('height');
}

/** The figures that never have a text on them, although some have none under them either. */
const NO_TEXT: readonly string[] = ['bar', 'end-outer'];

/** The text of a box is under its figure and not on it. */
export function isCaption(drawing: MarkupElement): boolean {
  const bodies = [...drawnIn(drawing)].filter(isBody);
  if (bodies.some((el) => NO_TEXT.some((name) => hasClass(el, name)))) return true;
  const bottom = Math.max(...bodies.map(bottomOf));
  return Number.isFinite(bottom) && textsIn(drawing).some((el) => Number(attributeOf(el, 'y')) > bottom);
}
