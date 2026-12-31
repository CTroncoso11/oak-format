import type { Point } from '../render/geometry.js';
import { CLEAR, WHITE, faded, over, readColor, type Rgba } from './color.js';
import { apply, boxOfRegion, determinant, moveRegion, stretch, type Matrix } from '../geometry.js';
import { HIDDEN, isHelper } from './helpers.js';
import type { PaintItem, Snapshot, TextRun } from './types.js';
import type { Inked } from '../render/paint.js';

/*
 * The only file of the linter that touches a page. It takes the snapshot made from the SVG text and puts in it what the browser really
 * shows: the width and the ink of the letters, the font that it found, the colours and the size on the screen.
 */

/** What a browser says of the letters of a run, in the units of its `<text>`. */
export interface Measured {
  /** From the units of the `<text>` to the ones of the drawing. */
  matrix: Matrix;
  /** Its baseline. */
  start: Point;
  end: Point;
  /** How far the ink goes from the baseline and into its ends; missing when the page cannot say it. */
  ink?: { up: number; down: number; left: number; right: number };
  size: number;
  weight: number;
  family: string;
  isSubstituted: boolean;
  color?: Rgba;
  halo?: { color: Rgba; width: number };
  opacity: number;
}

/** A run with the measures of the browser. `scale`: the pixels of the screen for a unit of the drawing. */
export function measuredRun(run: TextRun, m: Measured, scale: number): TextRun {
  const [a, b, , d] = run.ink[0] ?? [];
  // Without the ink of the browser, its height is still the estimated one, over a width that is now the real one.
  const height = a && d && b ? Math.hypot(d.x - a.x, d.y - a.y) : run.size;
  const drop = d ? Math.hypot(d.x - run.start.x, d.y - run.start.y) : 0;
  const [big, thin] = stretch(m.matrix);
  const down = Math.min(drop, height) / (big || 1);
  const ink = m.ink ?? { up: height / (big || 1) - down, down, left: 0, right: 0 };
  const length = Math.hypot(m.end.x - m.start.x, m.end.y - m.start.y) || 1;
  const way = { x: (m.end.x - m.start.x) / length, y: (m.end.y - m.start.y) / length };
  const at = (along: number, below: number): Point => ({ x: m.start.x + way.x * along - way.y * below, y: m.start.y + way.y * along + way.x * below });
  const region = moveRegion(m.matrix, [[at(ink.left, -ink.up), at(length - ink.right, -ink.up), at(length - ink.right, ink.down), at(ink.left, ink.down)]]);
  const along = Math.hypot(m.matrix[0] * way.x + m.matrix[2] * way.y, m.matrix[1] * way.x + m.matrix[3] * way.y);
  const { color: _color, halo: _halo, isSubstituted: _isSubstituted, ...rest } = run;
  return {
    ...rest,
    start: apply(m.matrix, m.start),
    end: apply(m.matrix, m.end),
    ink: region,
    box: boxOfRegion(region) ?? run.box,
    size: m.size,
    shown: along === 0 ? 0 : (m.size * Math.abs(determinant(m.matrix)) * scale) / along,
    thinnest: m.size * thin * scale,
    weight: m.weight,
    family: m.family,
    opacity: m.opacity,
    confidence: 'measured',
    ...(m.isSubstituted ? { isSubstituted: true } : {}),
    ...(m.color ? { color: m.color } : {}),
    ...(m.halo ? { halo: m.halo } : {}),
  };
}

/** Which texts of two lists are the same ones, in the same order: what only one of them has stays without a pair. */
export function paired(mine: readonly string[], theirs: readonly string[]): [number, number][] {
  const width = theirs.length + 1;
  const best = new Uint32Array((mine.length + 1) * width);
  const at = (i: number, k: number): number => best[i * width + k] ?? 0;
  for (let i = mine.length - 1; i >= 0; i--) for (let k = theirs.length - 1; k >= 0; k--) best[i * width + k] = mine[i] === theirs[k] ? at(i + 1, k + 1) + 1 : Math.max(at(i + 1, k), at(i, k + 1));
  const out: [number, number][] = [];
  for (let [i, k] = [0, 0]; i < mine.length && k < theirs.length; ) {
    if (mine[i] === theirs[k]) out.push([i++, k++]);
    else if (at(i + 1, k) >= at(i, k + 1)) i++;
    else k++;
  }
  return out;
}

/* ---------- The page ---------- */

const GROUPS = new Set(['g', 'svg', 'a']);
const SHAPES = new Set(['rect', 'circle', 'ellipse', 'line', 'polygon', 'polyline', 'path', 'image', 'use']);
const GENERIC = /^(?:serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-[\w-]+|math)$/;

interface Letters {
  text: string;
  /** The `<text>` or `<tspan>` around the letters. */
  holder: SVGTextContentElement;
  /** Which of its characters are these; none when it cannot be known. */
  from: number;
  count: number;
}

const flat = (text: string): string => text.replace(/\s+/g, ' ').trim();

/** What is painted, in the order of the document. */
function piecesOf(svg: SVGSVGElement, styleOf: (el: Element) => CSSStyleDeclaration): { texts: Element[]; shapes: Element[] } {
  const out: { texts: Element[]; shapes: Element[] } = { texts: [], shapes: [] };
  const visit = (el: Element): void => {
    for (const child of el.children) {
      if (HIDDEN.has(child.localName) || isHelper((name) => child.classList.contains(name))) continue;
      const style = styleOf(child);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      if (GROUPS.has(child.localName)) visit(child);
      else if (child.localName === 'text') out.texts.push(child);
      else if (SHAPES.has(child.localName)) out.shapes.push(child);
    }
  };
  visit(svg);
  return out;
}

const TEXT_NODE = 3;

function lettersOf(text: Element): Letters[] {
  const out: Letters[] = [];
  const visit = (holder: Element): void => {
    const content = holder as SVGTextContentElement;
    const own: Letters[] = [];
    /** The characters of the `<tspan>`s that already passed. */
    let inside = 0;
    for (const node of holder.childNodes) {
      if (node.nodeType === TEXT_NODE) {
        if (flat(node.textContent ?? '') !== '') {
          const letters = { text: flat(node.textContent ?? ''), holder: content, from: inside, count: 0 };
          own.push(letters);
          out.push(letters);
        }
      } else if ((node as Element).localName === 'tspan') {
        inside += (node as SVGTextContentElement).getNumberOfChars();
        visit(node as Element);
      }
    }
    // The browser counts the characters of a holder with the ones of its `<tspan>`s: what is left is of its only letters.
    const [only] = own;
    if (only && own.length === 1) only.count = content.getNumberOfChars() - inside;
  };
  visit(text);
  return out;
}

const matrixTo = (svg: SVGSVGElement, el: SVGGraphicsElement): Matrix | undefined => {
  const [root, own] = [svg.getScreenCTM(), el.getScreenCTM()];
  if (!root || !own) return undefined;
  const { a, b, c, d, e, f } = root.inverse().multiply(own);
  return [a, b, c, d, e, f];
};

const numberIn = (text: string, usual: number): number => {
  const v = parseFloat(text);
  return Number.isFinite(v) ? v : usual;
};

/** Looks at one page: it keeps the styles that it already asked for. */
class Page {
  private readonly styles = new Map<Element, CSSStyleDeclaration>();
  private readonly fonts = new Map<string, { family: string; isSubstituted: boolean }>();
  private readonly pen: CanvasRenderingContext2D | null;

  constructor(
    private readonly svg: SVGSVGElement,
    private readonly document: Document,
    private readonly window: Window,
  ) {
    this.pen = document.createElement('canvas').getContext('2d');
  }

  readonly styleOf = (el: Element): CSSStyleDeclaration => {
    const known = this.styles.get(el);
    if (known) return known;
    const style = this.window.getComputedStyle(el);
    this.styles.set(el, style);
    return style;
  };

  /** What is left of an element after the opacity of all that holds it. */
  opacityOf(el: Element): number {
    let opacity = 1;
    for (let up: Element | null = el; up && up !== this.svg; up = up.parentElement) opacity *= numberIn(this.styleOf(up).opacity, 1);
    return opacity;
  }

  private widthIn(font: string, text = 'mmmmwwwwiiiill0O'): number {
    if (!this.pen) return 0;
    this.pen.font = font;
    return this.pen.measureText(text).width;
  }

  /** `document.fonts.check` says yes to a family that nobody has, so its letters are also compared with the ones of two others. */
  private isThere(family: string, weight: string): boolean {
    if (!this.pen) return true;
    return ['monospace', 'serif'].some((other) => this.widthIn(`${weight} 40px "${family}", ${other}`) !== this.widthIn(`${weight} 40px ${other}`));
  }

  private fontOf(style: CSSStyleDeclaration): { family: string; isSubstituted: boolean } {
    const key = `${style.fontWeight} ${style.fontFamily}`;
    const known = this.fonts.get(key);
    if (known) return known;
    const families = style.fontFamily.split(',').map((name) => name.replace(/["']/g, '').trim());
    const [asked = ''] = families;
    const isReady = GENERIC.test(asked) || this.document.fonts.check(`${style.fontWeight} 16px "${asked}"`);
    // The next ones of the list were also asked for, `monospace` too: only when none of them is there, the page chose by itself.
    const found = families.find((name) => GENERIC.test(name) || this.isThere(name, style.fontWeight));
    const font = { family: (isReady ? found : undefined) ?? asked, isSubstituted: !isReady || found === undefined };
    this.fonts.set(key, font);
    return font;
  }

  private inkOf(text: string, style: CSSStyleDeclaration, length: number): Measured['ink'] {
    if (!this.pen) return undefined;
    this.pen.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const seen = style.textTransform === 'uppercase' ? text.toUpperCase() : text;
    const box = this.pen.measureText(seen);
    if (box.actualBoundingBoxAscent === undefined) return undefined;
    const spacing = numberIn(style.letterSpacing, 0);
    return { up: box.actualBoundingBoxAscent, down: box.actualBoundingBoxDescent, left: Math.min(length / 4, -box.actualBoundingBoxLeft), right: Math.min(length / 4, box.width - box.actualBoundingBoxRight + spacing) };
  }

  colorOf(style: CSSStyleDeclaration, name: Inked, opacity: number): Rgba | undefined {
    const color = readColor(style[name] || (name === 'fill' ? '#000' : 'none'));
    return color && color.a > 0 ? faded(color, opacity * numberIn(name === 'fill' ? style.fillOpacity : style.strokeOpacity, 1)) : undefined;
  }

  measure({ text, holder, from, count }: Letters): Measured | undefined {
    const matrix = matrixTo(this.svg, holder);
    if (!matrix || count <= 0 || holder.getComputedTextLength() <= 0) return undefined;
    const [start, end] = [holder.getStartPositionOfChar(from), holder.getEndPositionOfChar(from + count - 1)];
    const style = this.styleOf(holder);
    const opacity = this.opacityOf(holder);
    const color = this.colorOf(style, 'fill', opacity);
    const stroke = this.colorOf(style, 'stroke', opacity);
    const ink = this.inkOf(text, style, Math.hypot(end.x - start.x, end.y - start.y));
    return {
      matrix,
      start: { x: start.x, y: start.y },
      end: { x: end.x, y: end.y },
      size: numberIn(style.fontSize, 16),
      weight: numberIn(style.fontWeight, 400),
      opacity,
      ...this.fontOf(style),
      ...(ink ? { ink } : {}),
      ...(color ? { color } : {}),
      ...(stroke && /^stroke/.test(style.paintOrder) ? { halo: { color: stroke, width: numberIn(style.strokeWidth, 1) * stretch(matrix)[0] } } : {}),
    };
  }

  /** The colours of the page behind the drawing, one over the other. */
  background(): Rgba {
    const layers: Rgba[] = [];
    for (let up: Element | null = this.svg; up; up = up.parentElement) {
      const color = readColor(this.styleOf(up).backgroundColor) ?? CLEAR;
      layers.push(color);
      if (color.a >= 1) break;
    }
    return layers.reduceRight((under, color) => over(color, under), WHITE);
  }
}

function measuredPaint(paint: PaintItem, el: Element, page: Page, svg: SVGSVGElement): PaintItem {
  if (paint.isIcon || [...paint.classes].some((name) => !el.classList.contains(name))) return paint;
  const style = page.styleOf(el);
  const opacity = page.opacityOf(el);
  const matrix = matrixTo(svg, el as SVGGraphicsElement);
  const stroke = page.colorOf(style, 'stroke', opacity);
  const { fill, stroke: _stroke, ...rest } = paint;
  const isPlain = !paint.isUnread && !(fill && 'gradient' in fill);
  const plain = isPlain ? page.colorOf(style, 'fill', opacity) : fill;
  return { ...rest, strokeWidth: stroke && matrix ? numberIn(style.strokeWidth, 1) * stretch(matrix)[0] : 0, ...(plain ? { fill: plain } : {}), ...(stroke ? { stroke } : {}) };
}

/** `measuredSnapshot` when the fonts of the page are there: before that, the letters have the measures of another font. */
export async function measuredWhenReady(snapshot: Snapshot, svg: SVGSVGElement): Promise<Snapshot> {
  await svg.ownerDocument.fonts.ready;
  return measuredSnapshot(snapshot, svg);
}

/** The snapshot of a drawing with what the page shows of it now. A text that is not found in the page keeps its estimate. */
export function measuredSnapshot(snapshot: Snapshot, svg: SVGSVGElement): Snapshot {
  const document = svg.ownerDocument;
  const root = svg.getScreenCTM();
  const window = document.defaultView;
  if (!root || !window) return snapshot;
  const page = new Page(svg, document, window);
  const scale = Math.hypot(root.a, root.b);
  const { texts, shapes } = piecesOf(svg, page.styleOf);
  const letters = texts.flatMap(lettersOf);
  const place = ({ id }: { id: string }): number => Number(id.slice(id.indexOf(':') + 1));
  const runs = snapshot.labels.flatMap((l) => l.runs).sort((a, b) => place(a) - place(b));
  const found = new Map<string, TextRun>();
  for (const [i, k] of paired(runs.map((r) => flat(r.text)), letters.map((l) => l.text))) {
    const [run, own] = [runs[i], letters[k]];
    const measured = own && page.measure(own);
    if (run && measured) found.set(run.id, measuredRun(run, measured, scale));
  }
  const labels = snapshot.labels.map((label) => {
    // The size on the screen is known for all of them, also for the ones without a measure.
    const own = label.runs.map((run) => found.get(run.id) ?? { ...run, shown: (run.shown * scale) / snapshot.context.scale, thinnest: (run.thinnest * scale) / snapshot.context.scale });
    const box = boxOfRegion(own.flatMap((run) => run.ink));
    return { ...label, runs: own, ...(box ? { box } : {}) };
  });
  // The shapes have nothing to know them by but their order: with another count, the page is not this drawing or it changed.
  const paints = shapes.length === snapshot.paints.length ? snapshot.paints.map((paint, i) => measuredPaint(paint, shapes[i] as Element, page, svg)) : snapshot.paints;
  const lines = new Map(paints.map((p) => [`${p.owner ?? ''}/${p.z}`, p]));
  const routes = snapshot.routes.map((route) => {
    const line = lines.get(`${route.id}/${route.z}`);
    return line?.stroke ? { ...route, color: line.stroke, width: line.strokeWidth } : route;
  });
  return { ...snapshot, context: { ...snapshot.context, scale }, labels, paints, routes, background: page.background(), confidence: found.size === runs.length ? 'measured' : 'estimated' };
}
