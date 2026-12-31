import { GRAPH_KEYS, isGraphKind } from '../model/graph-keys.js';
import { isObject, type JsonObject } from '../model/model.js';
import { attributeOf, attrsOf, classesOf, hasClass, isElement, readMarkup, unescapeXml, type MarkupElement } from '../motion/markup.js';
import type { Box, Point, LineEnd } from '../render/geometry.js';
import { lookClasses, theme as themeFiles, type ExportTheme } from '../theme.js';
import type { RenderedDiagram } from '../types.js';
import { CLEAR, WHITE, faded, over, readColor, type Rgba } from './color.js';
import { readSheet, styleOf, type Host, type Sheet, type Style } from './css.js';
import { IDENTITY, apart, apply, boxOf, boxOfRegion, convexIntersection, determinant, hull, insideRegion, lengthOf, matrixOf, moveRegion, numbersIn, readPath, regionArea, regionOfBox, ringOfBox, ringOfEllipse, ringOfRect, stretch, times, touching, unionOf, unit, sub, type Matrix, type PathShape, type Region, type Subpath } from './geometry.js';
import { isBody } from '../scene/parts.js';
import { familyOf, inkOf, lengthOfText } from './glyphs.js';
import { HIDDEN, isHelper } from './helpers.js';
import { tellWhole } from './shortened.js';
import type { Broken, Contract, LabelItem, LabelRole, MarkerItem, NodeItem, PaintItem, Ramp, RouteItem, Snapshot, TextRun, LegendItem, Reserve } from './types.js';
import type { Inked } from '../render/paint.js';
import { center } from '../geometry-rotation.js';

/*
 * What a drawing shows, read from the SVG that everybody sees and not from the plan of its layout: a mistake of the painting is then
 * also found. It says everything in units of the drawing.
 */

export interface SnapshotOptions {
  theme?: ExportTheme;
  /** The width of the place where it is seen. */
  width?: number;
  /** Also makes a small drawing bigger to fill the width. */
  enlarge?: boolean;
  scenario?: string;
  timeMs?: number;
  page?: number;
  /** What is under a drawing without its own background. */
  background?: Rgba;
  legend?: { box: Box };
  reserves?: Reserve[];
  /** The sheet and the definitions, when they are not the ones of the theme. */
  css?: string;
}

/** Attributes with a length: a negative one or one that is not a number breaks the piece. */
const LENGTHS: Record<string, readonly string[]> = { rect: ['x', 'y', 'width', 'height', 'rx', 'ry'], circle: ['cx', 'cy', 'r'], ellipse: ['cx', 'cy', 'rx', 'ry'], line: ['x1', 'y1', 'x2', 'y2'], text: ['x', 'y'], use: ['x', 'y', 'width', 'height'], image: ['x', 'y', 'width', 'height'] };
const NEVER_NEGATIVE = new Set(['width', 'height', 'r', 'rx', 'ry']);
/** The diagrams whose pieces are apart and joined with lines. */
const GRAPHS = new Set(['flow', 'architecture', 'er', 'class', 'state', 'mindmap', 'sankey', 'sequence']);

interface Owner {
  kind: 'node' | 'frame' | 'shape' | 'route' | 'edge-label' | 'end-label' | 'legend';
  id: string;
}

interface Place {
  matrix: Matrix;
  style: Style;
  host: Host;
  opacity: number;
  owner?: Owner;
  /** Rings that cut what is inside. */
  clip?: Region;
}

/** An element with its style, which is only worked out for who asks: most of what `define` goes through is no definition. */
interface Read {
  host: Host;
  style: () => Style;
}

interface MarkerShape {
  viewBox: Box | undefined;
  width: number;
  height: number;
  refX: number;
  refY: number;
  isUser: boolean;
  /** `auto-start-reverse` turns the one at the start. */
  turnsStart: boolean;
  region: Region;
  color?: string;
}

interface GradientShape {
  colors: Rgba[];
  offsets: number[];
  /** Its line, or its centre and radius, in its own units; missing when it uses something that is not read here. */
  at?: { from: Point; to?: Point; radius?: number; matrix: Matrix; isInBox: boolean };
}

function inverse(m: Matrix): Matrix | undefined {
  const d = determinant(m);
  if (Math.abs(d) < 1e-12) return undefined;
  const [a, b, c, e, x, y] = m;
  return [e / d, -b / d, -c / d, a / d, (c * y - e * x) / d, (b * x - a * y) / d];
}

const isConvex = (region: Region): boolean => region.length === 1 && Math.abs(regionArea([hull(region[0] ?? [])]) - regionArea(region)) < 1e-3;

/** What a clip leaves of a region. One that is not convex only takes away what is all outside of its box. */
function cutBy(region: Region, clip: Region): Region {
  const [own, box] = [boxOfRegion(region), boxOfRegion(clip)];
  if (!own || !box || !touching(own, box)) return [];
  const [ring] = clip;
  return ring && isConvex(clip) ? region.map((r) => convexIntersection(r, ring)).filter((r) => r.length > 2) : region;
}

/** What each class of the drawing is, by its name in `data-id`. */
/** The ports of a connection, each one by its box and its place there. */
const portsIn = (edge: JsonObject): string[] =>
  ([['from', 'exit', 'exitAt'], ['to', 'enter', 'enterAt']] as const).flatMap(([end, side, along]) => (edge[along] === undefined ? [] : [`${String(edge[end])}:${String(edge[side])}:${String(edge[along])}`]));

interface Facts {
  parents: Map<string, string>;
  paths: Map<string, (string | number)[]>;
  frames: Set<string>;
  edgesKey: string;
  edges: JsonObject[];
  positions: Set<string>;
}

const listOf = (owner: JsonObject, key: string): JsonObject[] => {
  const list = owner[key];
  return Array.isArray(list) ? list.filter(isObject) : [];
};

function factsOf(spec: JsonObject | undefined): Facts {
  const facts: Facts = { parents: new Map(), paths: new Map(), frames: new Set(), edgesKey: 'edges', edges: [], positions: new Set() };
  if (!spec) return facts;
  const kind = typeof spec.type === 'string' ? spec.type : undefined;
  if (isGraphKind(kind)) {
    const keys: { nodes: string; zones?: string; edges: string } = GRAPH_KEYS[kind];
    const { nodes, zones, edges } = keys;
    facts.edgesKey = edges;
    facts.edges = listOf(spec, edges);
    const visit = (owner: JsonObject, path: (string | number)[], parent: string | undefined): void => {
      for (const key of new Set([nodes, ...(zones === undefined ? [] : [zones])])) {
        listOf(owner, key).forEach((item, i) => {
          const id = typeof item.id === 'string' ? item.id : undefined;
          if (id === undefined) return;
          const own = [...path, key, i];
          if (!facts.paths.has(id)) facts.paths.set(id, own);
          if (parent !== undefined) facts.parents.set(id, parent);
          const holds = [nodes, zones].some((inner) => inner !== undefined && listOf(item, inner).length > 0);
          if (key === zones && (key !== nodes || holds)) facts.frames.add(id);
          visit(item, own, id);
        });
      }
    };
    visit(spec, [], undefined);
  } else facts.edges = listOf(spec, kind === 'sankey' ? 'links' : 'edges');
  if (kind === 'sankey') facts.edgesKey = 'links';
  for (const [key, inside] of [['lanes', 'nodes'], ['namespaces', 'classes']] as const) {
    listOf(spec, key).forEach((holder, i) => {
      if (typeof holder.id !== 'string') return;
      facts.frames.add(holder.id);
      facts.paths.set(`${key}:${holder.id}`, [key, i]);
      const members = holder[inside];
      if (Array.isArray(members)) for (const id of members) if (typeof id === 'string') facts.parents.set(id, holder.id);
    });
  }
  listOf(spec, 'shapes').forEach((shape, i) => typeof shape.id === 'string' && facts.paths.set(`shape:${shape.id}`, ['shapes', i]));
  if (isObject(spec.positions)) for (const id of Object.keys(spec.positions)) facts.positions.add(id);
  return facts;
}

/** `steps.0.steps.1` as a path. */
const pathOf = (written: string | undefined): (string | number)[] | undefined => (written === undefined || written === '' ? undefined : written.split('.').map((part) => (/^\d+$/.test(part) ? Number(part) : part)));

const colorIn = (style: Style, name: Inked): string | undefined => {
  const written = style.get(name);
  return written === 'currentColor' || written === 'currentcolor' ? style.get('color') ?? '#000' : written;
};

const amount = (style: Style, name: string, usual: number): number => {
  const v = parseFloat(style.get(name) ?? '');
  return Number.isFinite(v) ? (style.get(name)?.endsWith('%') ? v / 100 : v) : usual;
};

class Reader {
  readonly nodes = new Map<string, NodeItem & { hasBody?: boolean; /** The drawing does not say where it is. */ isLost?: boolean }>();
  readonly routes = new Map<string, RouteItem>();
  readonly labels = new Map<string, LabelItem>();
  readonly paints: PaintItem[] = [];
  readonly broken: Broken[] = [];
  readonly markers = new Map<string, MarkerShape>();
  private readonly gradients = new Map<string, GradientShape>();
  /** What each thing says when it is pointed. */
  readonly titles = new Map<string, string[]>();
  private readonly clips = new Map<string, MarkupElement>();
  private readonly reads = new Map<MarkupElement, Read>();
  /** The paths already read, by what they say: the same one is checked, measured and painted. */
  private readonly shapes = new Map<string, Readonly<PathShape>>();
  private readonly plates = new Map<string, Region[]>();
  /** How many texts each thing has. */
  private readonly texts = new Map<string, number>();
  legend: LegendItem | undefined;
  private z = 0;
  private count = 0;

  constructor(
    private readonly type: string,
    private readonly facts: Facts,
    private readonly sheet: Sheet,
    private readonly scale: number,
  ) {}

  /** Each element is read once: `define` and `walk` go through the same ones. */
  private readOf(el: MarkupElement, above: Host, before: Host | undefined, styleAbove: () => Style): Read {
    const known = this.reads.get(el);
    if (known) return known;
    const host = hostOf(el, above, before);
    let own: Style | undefined;
    const read: Read = { host, style: () => (own ??= styleOf(host, this.sheet, styleAbove())) };
    this.reads.set(el, read);
    return read;
  }

  private outlineOf(d: string): Readonly<PathShape> {
    let read = this.shapes.get(d);
    if (!read) this.shapes.set(d, (read = readPath(d)));
    return read;
  }

  /** The definitions of a tree, wherever they are. */
  define(el: MarkupElement, above: Read): void {
    let before: Host | undefined;
    for (const child of el.children) {
      if (!isElement(child)) continue;
      const read = this.readOf(child, above.host, before, above.style);
      const { host } = read;
      before = host;
      const id = host.attrs.get('id');
      if (child.name === 'marker' && id !== undefined) this.markers.set(id, this.markerOf(child, read));
      else if (child.name === 'clipPath' && id !== undefined) this.clips.set(id, child);
      else if (/Gradient$/.test(child.name) && id !== undefined) {
        const stops = child.children.filter(isElement).map((stop) => {
          const style = styleOf(hostOf(stop, host), this.sheet, read.style());
          const color = readColor(style.get('stop-color') ?? '#000');
          return color && faded(color, amount(style, 'stop-opacity', 1));
        });
        if (stops.length > 0 && stops.every((c) => c !== undefined)) this.gradients.set(id, this.gradientOf(child, stops));
      }
      this.define(child, read);
    }
  }

  private gradientOf(el: MarkupElement, colors: Rgba[]): GradientShape {
    const share = (written: string): number => parseFloat(written) / (written.trim().endsWith('%') ? 100 : 1);
    let least = 0;
    // Each stop is at least where the one before it is.
    const offsets = el.children.filter(isElement).map((stop) => (least = Math.max(least, Math.min(1, share(attributeOf(stop, 'offset') ?? '0') || 0))));
    const isInBox = attributeOf(el, 'gradientUnits') !== 'userSpaceOnUse';
    const isRound = el.name === 'radialGradient';
    const names = isRound ? ['cx', 'cy', 'r'] : ['x1', 'y1', 'x2', 'y2'];
    const written = names.map((name, i) => attributeOf(el, name) ?? (isRound ? '50%' : i === 2 ? '100%' : '0%'));
    const [a = 0, b = 0, c = 0, d = 0] = written.map(share);
    const isKnown = [a, b, c, d].every(Number.isFinite) && (isInBox || written.every((v) => !v.endsWith('%') || parseFloat(v) === 0)) && !['fx', 'fy', 'fr', 'href', 'xlink:href'].some((name) => attributeOf(el, name) !== undefined) && (attributeOf(el, 'spreadMethod') ?? 'pad') === 'pad';
    if (!isKnown) return { colors, offsets };
    return { colors, offsets, at: { from: { x: a, y: b }, ...(isRound ? { radius: c } : { to: { x: c, y: d } }), matrix: matrixOf(attributeOf(el, 'gradientTransform')), isInBox } };
  }

  /** Where the colours of a gradient fall on a shape. */
  private rampOf({ offsets, at }: GradientShape, shape: Region, place: Matrix): Ramp | undefined {
    if (!at) return undefined;
    const box = at.isInBox ? boxOfRegion(shape) : undefined;
    if (at.isInBox && !box) return undefined;
    const matrix = inverse(times(box ? times(place, [box.width, 0, 0, box.height, box.x, box.y]) : place, at.matrix));
    return matrix && { matrix, offsets, from: at.from, ...(at.to ? { to: at.to } : {}), ...(at.radius === undefined ? {} : { radius: at.radius }) };
  }

  private markerOf(el: MarkupElement, { host: own, style: ownStyle }: Read): MarkerShape {
    const number = (name: string, usual: number): number => {
      const v = Number(attributeOf(el, name) ?? usual);
      return Number.isFinite(v) ? v : usual;
    };
    const [x, y, width, height] = numbersIn(attributeOf(el, 'viewBox') ?? '');
    const region: Region[] = [];
    let before: Host | undefined;
    for (const child of el.children.filter(isElement)) {
      const host = hostOf(child, own, before);
      before = host;
      const style = styleOf(host, this.sheet, ownStyle());
      const matrix = matrixOf(host.attrs.get('transform'));
      const shape = this.shapeOf(child, host);
      if (!shape) continue;
      const isFilled = style.get('fill') !== 'none' && shape.region.length > 0;
      // An open head takes the triangle between its ends: that is what must stay free for it to read as a head.
      const ring = isFilled || shape.lines.some((l) => l.points.length > 2) ? shape.region.length > 0 ? shape.region : shape.lines.map((l) => l.points) : shape.lines.map((l) => ringOfBox(boxOf(l.points) ?? { x: 0, y: 0, width: 0, height: 0 }));
      region.push(moveRegion(matrix, ring));
    }
    const orient = attributeOf(el, 'orient') ?? '0';
    return {
      viewBox: width !== undefined && height !== undefined ? { x: x ?? 0, y: y ?? 0, width, height } : undefined,
      width: number('markerWidth', 3),
      height: number('markerHeight', 3),
      refX: number('refX', 0),
      refY: number('refY', 0),
      isUser: attributeOf(el, 'markerUnits') === 'userSpaceOnUse',
      turnsStart: orient === 'auto-start-reverse',
      region: region.flat(),
    };
  }

  /** The outline of an element, in its own units: the rings that its fill takes, and its lines. */
  private shapeOf(el: MarkupElement, host: Host): { region: Region; lines: Subpath[]; cuts?: RouteItem['cuts']; corners?: Point[][] } | undefined {
    const n = (name: string, usual = 0): number => {
      const v = parseFloat(host.attrs.get(name) ?? '');
      return Number.isFinite(v) ? v : usual;
    };
    switch (el.name) {
      case 'rect': {
        const [rx, ry] = [host.attrs.get('rx'), host.attrs.get('ry')];
        const ring = ringOfRect(n('x'), n('y'), Math.max(0, n('width')), Math.max(0, n('height')), rx === undefined ? n('ry') : n('rx'), ry === undefined ? n('rx') : n('ry'));
        return { region: [ring], lines: [{ points: [...ring], closed: true }] };
      }
      case 'circle':
      case 'ellipse': {
        const [rx, ry] = el.name === 'circle' ? [n('r'), n('r')] : [n('rx'), n('ry')];
        if (rx <= 0 || ry <= 0) return undefined;
        const ring = ringOfEllipse(n('cx'), n('cy'), rx, ry);
        return { region: [ring], lines: [{ points: [...ring], closed: true }] };
      }
      case 'line':
        return { region: [], lines: [{ points: [{ x: n('x1'), y: n('y1') }, { x: n('x2'), y: n('y2') }], closed: false }] };
      case 'polygon':
      case 'polyline': {
        const flat = numbersIn(host.attrs.get('points') ?? '');
        const points = flat.flatMap((x, i) => (i % 2 === 0 && flat[i + 1] !== undefined ? [{ x, y: flat[i + 1] as number }] : []));
        return points.length < 2 ? undefined : { region: points.length > 2 ? [points] : [], lines: [{ points, closed: el.name === 'polygon' }] };
      }
      case 'path': {
        const read = this.outlineOf(host.attrs.get('d') ?? '');
        if (read.broken) return undefined;
        const lines = read.subpaths.filter((s) => s.points.length > 1 || s.closed);
        return { region: lines.filter((s) => s.points.length > 2).map((s) => s.points), lines, cuts: read.cuts, corners: read.corners };
      }
      case 'image':
      case 'use':
        return { region: regionOfBox({ x: n('x'), y: n('y'), width: n('width'), height: n('height') }), lines: [] };
      default:
        return undefined;
    }
  }

  private report(host: Host, owner: Owner | undefined, what: Broken['what'], attribute: string, value: string): void {
    const id = owner?.id ?? `${host.name}#${this.broken.length}`;
    const path = this.pathOfOwner(owner);
    this.broken.push({ id, what, attribute, value, ...(path ? { path } : {}) });
  }

  private pathOfOwner(owner: Owner | undefined): readonly (string | number)[] | undefined {
    if (!owner) return undefined;
    return this.nodes.get(owner.id)?.path ?? this.routes.get(owner.id)?.path;
  }

  /** Whether all the numbers of an element are numbers, and none that must not be negative is. */
  private check(el: MarkupElement, host: Host, owner: Owner | undefined): boolean {
    let isSound = true;
    for (const name of LENGTHS[el.name] ?? []) {
      const written = host.attrs.get(name);
      if (written === undefined || written.trim().endsWith('%')) continue;
      const value = Number(written.replace(/px$/, ''));
      if (!Number.isFinite(value)) this.report(host, owner, 'number', name, written);
      else if (value < 0 && NEVER_NEGATIVE.has(name)) this.report(host, owner, 'negative', name, written);
      else continue;
      isSound = false;
    }
    const d = el.name === 'path' ? host.attrs.get('d') : undefined;
    if (d !== undefined && this.outlineOf(d).broken) {
      this.report(host, owner, 'number', 'd', d.slice(0, 60));
      isSound = false;
    }
    const transform = host.attrs.get('transform');
    if (transform !== undefined && /nan|infinity|undefined/i.test(transform)) {
      this.report(host, owner, 'number', 'transform', transform);
      isSound = false;
    }
    return isSound;
  }

  private ownerOf(host: Host, place: Place): Owner | undefined {
    const { classes, attrs } = host;
    const own = attrs.get('data-id');
    const index = attrs.get('data-index');
    if (classes.has('oak-edge') || classes.has('oak-msg')) return { kind: 'route', id: `edge:${index ?? this.routes.size}` };
    if (classes.has('oak-elabel')) return { kind: 'edge-label', id: `edge:${index ?? ''}` };
    if (classes.has('oak-eend') || classes.has('oak-ecard')) return { kind: 'end-label', id: `edge:${index ?? ''}` };
    if (classes.has('oak-frame') && attrs.get('data-frame') === 'heat') return { kind: 'legend', id: 'legend' };
    if (classes.has('oak-lane') || classes.has('oak-zone')) return own === undefined ? undefined : { kind: 'frame', id: `frame:${own}` };
    if (classes.has('oak-shape')) return own === undefined ? undefined : { kind: 'shape', id: `shape:${own}` };
    if (classes.has('oak-node')) {
      // A piece of a piece (the row of an endpoint, a control of a screen) belongs to the one that holds it.
      if (place.owner?.kind === 'node' && GRAPHS.has(this.type)) return undefined;
      return { kind: 'node', id: `node:${own ?? attrs.get('data-path') ?? this.nodes.size}` };
    }
    return undefined;
  }

  private open(owner: Owner, host: Host, place: Place): void {
    const { attrs } = host;
    const dataBox = ['data-x', 'data-y', 'data-w', 'data-h'].map((name) => Number(attrs.get(name)));
    const [x = NaN, y = NaN, width = NaN, height = NaN] = dataBox;
    const isBox = dataBox.every(Number.isFinite);
    if (owner.kind === 'node' || owner.kind === 'frame' || owner.kind === 'shape') {
      if (this.nodes.has(owner.id)) return;
      const name = owner.id.slice(owner.id.indexOf(':') + 1);
      const isPart = owner.kind === 'node' && (!GRAPHS.has(this.type) || host.classes.has('sq-step'));
      const isFrame = owner.kind === 'frame' || this.facts.frames.has(name);
      const path = pathOf(attrs.get('data-path')) ?? this.facts.paths.get(owner.kind === 'shape' ? owner.id : name) ?? this.facts.paths.get(`lanes:${name}`) ?? this.facts.paths.get(`namespaces:${name}`);
      const parent = this.facts.parents.get(name);
      // The turn of a box is on its inner group: until its body is found, the box itself stands for it.
      const turn = Number(attrs.get('data-rotate') ?? 0);
      const isSound = isBox && width >= 0 && height >= 0;
      const base = isSound ? { x, y, width, height } : { x: 0, y: 0, width: 0, height: 0 };
      const c = center(base);
      const matrix = turn === 0 ? place.matrix : times(place.matrix, matrixOf(`rotate(${turn} ${c.x} ${c.y})`));
      const body = moveRegion(matrix, regionOfBox(base));
      this.nodes.set(owner.id, {
        id: owner.id,
        name,
        kind: owner.kind === 'shape' ? 'shape' : isFrame ? 'frame' : isPart ? 'part' : 'node',
        body,
        box: boxOfRegion(body) ?? base,
        z: this.z,
        opacity: place.opacity,
        border: 0,
        ...(isSound ? {} : { isLost: true }),
        ...(path ? { path } : {}),
        ...(parent === undefined || parent === name ? {} : { parent: `${this.facts.frames.has(parent) ? 'frame' : 'node'}:${parent}` }),
        ...(this.facts.positions.has(name) ? { isPinned: true } : {}),
      });
      if (isBox && [width, height].some((v) => v < 0)) this.report(host, owner, 'negative', width < 0 ? 'data-w' : 'data-h', String(Math.min(width, height)));
      return;
    }
    if (owner.kind === 'route' && !this.routes.has(owner.id)) {
      const index = Number(attrs.get('data-index') ?? this.routes.size);
      const edge = this.facts.edges[index];
      const [from, to] = [attrs.get('data-from'), attrs.get('data-to')];
      const isMessage = host.classes.has('oak-msg');
      const written = edge?.route;
      const contract: Contract = isMessage ? 'free' : this.type === 'sankey' ? 'band' : written === 'curved' || written === 'straight' ? written : edge ? 'ortho' : 'free';
      let step: Host | undefined = host;
      while (step && step.attrs.get('data-path') === undefined) step = step.parent;
      const path = isMessage ? pathOf(step?.attrs.get('data-path')) : edge ? [this.facts.edgesKey, index] : undefined;
      this.routes.set(owner.id, {
        id: owner.id,
        index,
        contract,
        isManual: edge !== undefined && ['via', 'exit', 'enter'].some((key) => edge[key] !== undefined),
        corners: [],
        cuts: new Map(),
        subpaths: [],
        width: 0,
        isDashed: false,
        markers: [],
        box: { x: 0, y: 0, width: 0, height: 0 },
        z: this.z,
        ...(from === undefined ? {} : { from }),
        ...(to === undefined ? {} : { to }),
        ...(path ? { path } : {}),
        ...(edge && portsIn(edge).length > 0 ? { ports: portsIn(edge) } : {}),
      });
    }
    if (owner.kind === 'legend') this.legend = { id: 'legend', region: [], box: { x: 0, y: 0, width: 0, height: 0 }, z: this.z, required: true };
  }

  private clipOf(style: Style, place: Place): Region | undefined {
    const id = /url\(["']?#([^)"']+)/.exec(style.get('clip-path') ?? '')?.[1];
    const el = id === undefined ? undefined : this.clips.get(id);
    if (!el) return undefined;
    return el.children.filter(isElement).flatMap((child) => {
      const host = hostOf(child);
      const shape = this.shapeOf(child, host);
      return shape ? moveRegion(times(place.matrix, matrixOf(host.attrs.get('transform'))), shape.region) : [];
    });
  }

  walk(el: MarkupElement, above: Place, before?: Host): Host | undefined {
    let last = before;
    for (const child of el.children) {
      if (!isElement(child)) continue;
      const read = this.readOf(child, above.host, last, () => above.style);
      const { host } = read;
      last = host;
      if (child.name === 'title' && above.owner) {
        const text = unescapeXml(child.children.filter((c) => !isElement(c)).join(''));
        this.titles.set(above.owner.id, [...(this.titles.get(above.owner.id) ?? []), text]);
      }
      if (HIDDEN.has(child.name)) continue;
      const style = read.style();
      if (style.get('display') === 'none' || style.get('visibility') === 'hidden') continue;
      const opacity = above.opacity * amount(style, 'opacity', 1);
      let matrix = times(above.matrix, matrixOf(host.attrs.get('transform')));
      if (child.name === 'svg') {
        const n = (name: string): number => parseFloat(host.attrs.get(name) ?? '') || 0;
        const [vx = 0, vy = 0, vw = 0, vh = 0] = numbersIn(host.attrs.get('viewBox') ?? '');
        const [w, h] = [n('width') || vw, n('height') || vh];
        const k = vw > 0 && vh > 0 ? Math.min(w / vw, h / vh) : 1;
        matrix = times(matrix, [k, 0, 0, k, n('x') + (vw > 0 ? (w - vw * k) / 2 : 0) - vx * k, n('y') + (vh > 0 ? (h - vh * k) / 2 : 0) - vy * k]);
      }
      const place: Place = { matrix, style, host, opacity, ...(above.owner ? { owner: above.owner } : {}), ...(above.clip ? { clip: above.clip } : {}) };
      if (isHelper((name) => host.classes.has(name))) {
        if (host.classes.has('oak-hit') && above.owner?.kind === 'route') this.hit(child, place, above.owner);
        continue;
      }
      this.z++;
      const owner = this.ownerOf(host, above);
      if (owner) {
        place.owner = owner;
        this.open(owner, host, place);
      }
      const clip = this.clipOf(style, place);
      if (clip) place.clip = above.clip ? cutBy(clip, above.clip) : clip;
      if (!this.check(child, host, place.owner)) continue;
      if (child.name === 'g' || child.name === 'svg' || child.name === 'a') this.walk(child, place);
      else if (child.name === 'text') this.text(child, place);
      else this.paint(child, place);
    }
    return last;
  }

  /** The whole line of a connection, from body to body. */
  private hit(el: MarkupElement, place: Place, owner: Owner): void {
    const route = this.routes.get(owner.id);
    const read = this.outlineOf(attributeOf(el, 'd') ?? '');
    if (!route || read.broken) return;
    route.corners = read.corners.map((line) => line.map((p) => apply(place.matrix, p)));
    route.cuts = read.cuts;
  }

  private paint(el: MarkupElement, place: Place): void {
    const { style, host, matrix, opacity, owner } = place;
    const shape = this.shapeOf(el, host);
    if (!shape) return;
    const whole = moveRegion(matrix, shape.region);
    const lines = shape.lines.map((s) => ({ ...s, points: s.points.map((p) => apply(matrix, p)) }));
    const [big] = stretch(matrix);
    const strokeWidth = amount(style, 'stroke-width', 1) * big;
    const [fillText, strokeText] = [colorIn(style, 'fill') ?? '#000', colorIn(style, 'stroke') ?? 'none'];
    const gradientId = /url\(["']?#([^)"']+)/.exec(fillText)?.[1];
    const gradient = gradientId === undefined ? undefined : this.gradients.get(gradientId);
    const plain = gradientId === undefined ? readColor(fillText) : undefined;
    const fillOpacity = opacity * amount(style, 'fill-opacity', 1);
    const isIcon = el.name === 'use' || el.name === 'image';
    const stroke = readColor(strokeText);
    const isRoute = owner?.kind === 'route';
    const own = boxOf([...whole.flat(), ...lines.flatMap((l) => l.points)]);
    if (!own) return;
    // A piece keeps its whole body, also what a clip hides.
    if (owner && owner.kind !== 'route' && owner.kind !== 'edge-label' && owner.kind !== 'legend') this.body(whole, stroke && stroke.a > 0 ? strokeWidth : 0, host, owner);
    const region = place.clip ? cutBy(whole, place.clip) : whole;
    const clipBox = place.clip && boxOfRegion(place.clip);
    if (place.clip && (!clipBox || !touching(own, clipBox) || (whole.length > 0 && region.length === 0))) return;
    const box = place.clip && region.length > 0 ? (boxOfRegion(region) ?? own) : own;
    const item: PaintItem = {
      id: `paint:${this.count++}`,
      box,
      z: this.z,
      classes: host.classes,
      region: isRoute && this.type !== 'sankey' ? [] : region,
      // A line painted with a gradient has a width too, though its colour is not known.
      strokeWidth: (stroke && stroke.a > 0) || /url\(/.test(strokeText) ? strokeWidth : 0,
      isDashed: !/^(?:none|0)?$/.test(style.get('stroke-dasharray') ?? ''),
      line: lines,
      ...(owner ? { owner: owner.id } : {}),
      ...(isIcon ? { isIcon } : {}),
      ...(stroke && stroke.a > 0 ? { stroke: faded(stroke, opacity * amount(style, 'stroke-opacity', 1)) } : {}),
    };
    if (!isIcon) {
      if (gradient) {
        const ramp = this.rampOf(gradient, shape.region, matrix);
        item.fill = { gradient: gradient.colors.map((c) => faded(c, fillOpacity)), ...(ramp ? { ramp } : {}) };
      }
      else if (plain) {
        if (plain.a > 0) item.fill = faded(plain, fillOpacity);
      } else item.isUnread = true;
    }
    this.paints.push(item);
    if (!owner) return;
    if (owner.kind === 'route') this.line(item, place, lines, owner);
    else if (owner.kind === 'edge-label') this.plates.set(owner.id, [...(this.plates.get(owner.id) ?? []), region]);
    else if (owner.kind === 'legend' && this.legend) this.legend.region = [...this.legend.region, ...regionOfBox(box)];
  }

  /** The body of a piece is what says so; without a mark, its box stays. */
  private body(region: Region, border: number, host: Host, owner: Owner): void {
    const node = this.nodes.get(owner.id);
    if (!node || node.hasBody) return;
    const isFrame = node.kind === 'frame' && region.length > 0 && [...host.classes].some((c) => /^(?:z-|cls-ns$|sm-comp)/.test(c));
    if (!host.attrs.has('data-body') && !isFrame) return;
    if (region.length === 0 || regionArea(region) <= 0) return;
    node.hasBody = true;
    node.body = region;
    node.box = boxOfRegion(region) ?? node.box;
    node.border = border;
  }

  private line(item: PaintItem, { style, matrix }: Place, lines: Subpath[], { id }: Owner): void {
    const route = this.routes.get(id);
    if (!route || lines.length === 0 || (route.subpaths.length > 0 && route.contract !== 'band')) return;
    if (route.contract === 'band') route.region = [...(route.region ?? []), ...item.region];
    route.subpaths = [...route.subpaths, ...lines];
    if (route.corners.length === 0) {
      const read = readPath(attributeOfPath(lines));
      route.corners = read.corners;
    }
    route.width = item.strokeWidth;
    route.isDashed = item.isDashed;
    route.z = item.z;
    if (item.stroke) route.color = item.stroke;
    const own = lines[0]?.points ?? [];
    const last = lines.at(-1)?.points ?? [];
    for (const at of ['start', 'end'] as const) {
      const ref = /url\(["']?#([^)"']+)/.exec(style.get(`marker-${at}`) ?? '')?.[1];
      if (ref === undefined) continue;
      const line = at === 'start' ? own : last;
      const marker = this.markerAt(ref, line, at, route, matrix);
      if (marker) route.markers.push(marker);
      else if (line.length > 0 && lengthOf(line) === 0) this.broken.push({ id, what: 'tangent', attribute: `marker-${at}`, value: '0', ...(route.path ? { path: route.path } : {}) });
    }
    route.box = unionOf([...route.subpaths.flatMap((s) => boxOf(s.points) ?? []), ...route.markers.map((m) => m.box)]) ?? route.box;
  }

  private markerAt(ref: string, line: readonly Point[], at: LineEnd, route: RouteItem, matrix: Matrix): MarkerItem | undefined {
    const tip = at === 'start' ? line[0] : line.at(-1);
    const from = tip && (at === 'start' ? line : [...line].reverse()).find((p) => apart(p, tip) > 1e-6);
    if (!tip || !from) return undefined;
    const way = unit(sub(tip, from));
    const shape = this.markers.get(ref);
    const base = { id: `${route.id}@${at}`, route: route.id, at, tip, way, z: route.z };
    if (!shape) {
      const half = 5;
      const ring = [tip, { x: tip.x - way.x * 10 - way.y * half, y: tip.y - way.y * 10 + way.x * half }, { x: tip.x - way.x * 10 + way.y * half, y: tip.y - way.y * 10 - way.x * half }];
      return { ...base, region: [ring], box: boxOf(ring) as Box, half, isEstimated: true };
    }
    const unitScale = shape.isUser ? stretch(matrix)[0] : route.width;
    const view = shape.viewBox ?? { x: 0, y: 0, width: shape.width, height: shape.height };
    const k = Math.min(shape.width / view.width, shape.height / view.height) * unitScale;
    // At the start, a marker that does not turn there goes along the line and not against it.
    const [cos, sin] = at === 'start' && !shape.turnsStart ? [-way.x, -way.y] : [way.x, way.y];
    const place: Matrix = [cos * k, sin * k, -sin * k, cos * k, tip.x - (cos * shape.refX - sin * shape.refY) * k, tip.y - (sin * shape.refX + cos * shape.refY) * k];
    const region = moveRegion(place, shape.region);
    const box = boxOfRegion(region);
    if (!box) return undefined;
    const across = region.flat().map((p) => Math.abs((p.x - tip.x) * -way.y + (p.y - tip.y) * way.x));
    return { ...base, region, box, half: Math.max(0, ...across) };
  }

  private text(el: MarkupElement, place: Place): void {
    const { host, owner, matrix } = place;
    const [x = 0] = numbersIn(host.attrs.get('x') ?? '0');
    const [y = 0] = numbersIn(host.attrs.get('y') ?? '0');
    const runs: { text: string; style: Style; x?: number; y?: number; dy: number; dx: number }[] = [];
    const keeps = host.attrs.get('xml:space') === 'preserve';
    const visit = (from: MarkupElement, style: Style, up: Host, start: { x?: number; y?: number; dy: number; dx: number }): void => {
      let own = start;
      let before: Host | undefined;
      for (const child of from.children) {
        if (!isElement(child)) {
          const text = unescapeXml(child.replace(/<!--[\s\S]*?-->/g, ''));
          if (text !== '') runs.push({ text: keeps ? text : text.replace(/\s+/g, ' '), style, ...own });
          own = { dy: 0, dx: 0 };
          continue;
        }
        if (child.name !== 'tspan') continue;
        const inner = hostOf(child, up, before);
        before = inner;
        const look = styleOf(inner, this.sheet, style);
        const size = parseFloat(look.get('font-size') ?? '16');
        const by = (name: string): number => {
          const v = inner.attrs.get(name);
          return v === undefined ? 0 : parseFloat(v) * (v.endsWith('em') ? size : 1) || 0;
        };
        const at = (name: string): number | undefined => (inner.attrs.has(name) ? parseFloat(inner.attrs.get(name) ?? '') : undefined);
        const [tx, ty] = [at('x'), at('y')];
        visit(child, look, inner, { dy: by('dy') + own.dy, dx: by('dx') + own.dx, ...(tx === undefined ? {} : { x: tx }), ...(ty === undefined ? {} : { y: ty }) });
        own = { dy: 0, dx: 0 };
      }
    };
    visit(el, place.style, host, { x, y, dy: 0, dx: 0 });
    // The runs without a place of their own go one after the other, and the anchor holds the whole line. A `dy` only moves them down.
    const lines: (typeof runs)[] = [];
    for (const run of runs) {
      if (run.x !== undefined || run.y !== undefined || lines.length === 0) lines.push([run]);
      else (lines.at(-1) as typeof runs).push(run);
    }
    const done: TextRun[] = [];
    let [cx, cy] = [x, y];
    for (const line of lines) {
      const [first] = line;
      if (!first) continue;
      cx = first.x ?? cx;
      cy = first.y ?? cy;
      if (!keeps) {
        first.text = first.text.trimStart();
        const last = line.at(-1);
        if (last) last.text = last.text.trimEnd();
      }
      const widths = line.map((run) => lengthOfText(run.text, run.style));
      const total = widths.reduce((sum, w, i) => sum + w + (line[i]?.dx ?? 0), 0);
      const anchor = first.style.get('text-anchor');
      let at = cx - (anchor === 'middle' ? total / 2 : anchor === 'end' ? total : 0);
      line.forEach((run, i) => {
        const width = widths[i] ?? 0;
        at += run.dx;
        cy += run.dy;
        if (run.text.trim() !== '') done.push(this.run(run.text, run.style, at, cy, width, matrix, place));
        at += width;
      });
      cx = at;
    }
    if (place.clip) {
      const room = boxOfRegion(place.clip);
      const seen = done.filter((run) => room !== undefined && touching(run.box, room));
      done.splice(0, done.length, ...seen);
    }
    if (done.length === 0) return;
    const role: LabelRole = !owner ? 'loose' : owner.kind === 'route' || owner.kind === 'edge-label' ? 'edge' : owner.kind === 'end-label' ? 'end' : owner.kind === 'legend' ? 'legend' : owner.kind === 'frame' ? 'frame' : 'node';
    if (owner?.kind === 'legend' && this.legend) this.legend.region = [...this.legend.region, ...done.flatMap((run) => regionOfBox(run.box))];
    // The lines of the name of a connection are one label; at its ends and in a piece each text is apart.
    // They count inside what they name: a text more in another piece must not change the id of this one.
    const base = `label:${owner?.id ?? 'loose'}${role === 'end' ? ':end' : ''}`;
    const nth = this.texts.get(base) ?? 0;
    this.texts.set(base, nth + 1);
    const key = role === 'edge' ? base : `${base}:${nth}`;
    const known = this.labels.get(key);
    const runsOf = [...(known?.runs ?? []), ...done];
    const path = this.pathOfOwner(owner);
    const edge = role === 'edge' && owner ? this.facts.edges[this.routes.get(owner.id)?.index ?? -1] : undefined;
    this.labels.set(key, {
      id: key,
      role,
      runs: runsOf,
      box: unionOf(runsOf.map((run) => run.box)) as Box,
      z: this.z,
      isPinned: edge?.labelAt !== undefined,
      ...(owner ? { owner: owner.id } : {}),
      ...(path ? { path } : {}),
    });
  }

  private run(text: string, style: Style, x: number, baseline: number, width: number, matrix: Matrix, { opacity, clip }: Place): TextRun {
    const size = parseFloat(style.get('font-size') ?? '16');
    const base = style.get('dominant-baseline');
    const y = base === 'central' || base === 'middle' ? baseline + size * 0.35 : baseline;
    const ink = moveRegion(matrix, inkOf(text, style, { x, y }, width));
    const [start, end] = [apply(matrix, { x, y }), apply(matrix, { x: x + width, y })];
    const [, thin] = stretch(matrix);
    const along = Math.hypot(matrix[0], matrix[1]);
    const fill = readColor(colorIn(style, 'fill') ?? '#000');
    const stroke = readColor(colorIn(style, 'stroke') ?? 'none');
    const halo = stroke && stroke.a > 0 && /^stroke/.test(style.get('paint-order') ?? '') ? { color: faded(stroke, opacity), width: amount(style, 'stroke-width', 1) * along } : undefined;
    const weight = style.get('font-weight') ?? '400';
    return {
      id: `text:${this.count++}`,
      text: text.trim(),
      start,
      end,
      ink,
      box: boxOfRegion(ink) as Box,
      size,
      shown: along === 0 ? 0 : (size * Math.abs(determinant(matrix)) * this.scale) / along,
      thinnest: size * thin * this.scale,
      weight: weight === 'bold' ? 700 : weight === 'normal' ? 400 : Number(weight) || 400,
      family: familyOf(style),
      opacity,
      z: this.z,
      confidence: 'estimated',
      ...(fill ? { color: faded(fill, opacity * amount(style, 'fill-opacity', 1)) } : {}),
      ...(halo ? { halo } : {}),
      ...(clip ? { clip } : {}),
    };
  }

  /** What each label hides under it. */
  masks(): void {
    for (const label of this.labels.values()) {
      if (label.role !== 'edge' && label.role !== 'end') continue;
      const plates = (label.owner !== undefined && label.role === 'edge' ? this.plates.get(label.owner) : undefined) ?? [];
      const halos = label.runs.flatMap(({ halo, box }) => (halo && halo.color.a > 0.5 ? [{ x: box.x - halo.width / 2, y: box.y - halo.width / 2, width: box.width + halo.width, height: box.height + halo.width }] : []));
      const all = [...plates.flatMap((p) => boxOfRegion(p) ?? []), ...halos];
      const whole = unionOf(all);
      if (whole) label.mask = regionOfBox(whole);
    }
  }
}

/** What a piece draws around one of its texts (a chip, a bar for its title) is the room of that text, and not the whole piece. */
function giveRooms(labels: Iterable<LabelItem>, paints: readonly PaintItem[], nodes: ReadonlyMap<string, NodeItem>): void {
  const byOwner = new Map<string, { item: PaintItem; area: number }[]>();
  for (const item of paints) {
    if (item.owner === undefined || item.isIcon || item.region.length === 0 || !(item.fill || item.stroke)) continue;
    const own = byOwner.get(item.owner) ?? [];
    own.push({ item, area: regionArea(item.region) });
    byOwner.set(item.owner, own);
  }
  for (const label of labels) {
    const node = label.owner === undefined ? undefined : nodes.get(label.owner);
    if (!node) continue;
    const at = center(label.box);
    const most = regionArea(node.body) * 0.9;
    const around = (byOwner.get(node.id) ?? []).filter(({ item, area }) => item.z < label.z && area > 0 && area < most && insideRegion(at, item.region));
    const nearest = around.reduce<(typeof around)[number] | undefined>((a, b) => (!a || b.area < a.area ? b : a), undefined);
    if (nearest) label.room = nearest.item.box;
  }
}

/** All the room of a legend: a line between its samples is over it too. */
function legendOf(legend: LegendItem): LegendItem {
  const box = boxOfRegion(legend.region) as Box;
  return { ...legend, box, region: regionOfBox(box) };
}

/** The points of lines written again as a path of straight parts. */
const attributeOfPath = (lines: readonly Subpath[]): string => lines.map((l) => l.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join('')).join('');

function hostOf(el: MarkupElement, parent?: Host, before?: Host): Host {
  const attrs = attrsOf(el.open);
  // The engine writes this mark without a value, and only the ones with a value are read.
  if (isBody(el)) attrs.set('data-body', attrs.get('data-body') ?? '');
  return { name: el.name, attrs, classes: new Set(classesOf(el)), ...(parent ? { parent } : {}), ...(before ? { before } : {}) };
}

let defs: { text: string; tree: MarkupElement } | undefined;
/** The definitions of the theme, which are the same ones for each drawing. Nothing here changes the tree. */
function defsOf(text: string): MarkupElement {
  if (defs?.text !== text) defs = { text, tree: readMarkup(text) };
  return defs.tree;
}

export function snapshotOf(drawn: RenderedDiagram, spec: unknown, options: SnapshotOptions = {}): Snapshot {
  const theme = options.theme ?? 'light';
  const tree = readMarkup(drawn.svg);
  const root = tree.children.filter(isElement).filter((el) => el.name === 'svg');
  const broken: Broken[] = root.length === 1 ? [] : [{ id: 'drawing', what: 'root', attribute: 'svg', value: String(root.length) }];
  const [svg] = root;
  const type = (svg && attributeOf(svg, 'data-oak')) ?? 'unknown';
  const view = numbersIn((svg && attributeOf(svg, 'viewBox')) ?? '');
  const [x = 0, y = 0, width = drawn.width, height = drawn.height] = view;
  if (view.length !== 4 || !(width > 0) || !(height > 0)) broken.push({ id: 'drawing', what: 'viewBox', attribute: 'viewBox', value: (svg && attributeOf(svg, 'viewBox')) ?? '' });
  const canvas = { x, y, width: width > 0 ? width : 1, height: height > 0 ? height : 1 };
  const natural = drawn.width / canvas.width || 1;
  const fit = options.width === undefined ? natural : options.width / canvas.width;
  const scale = options.enlarge ? fit : Math.min(natural, fit);
  const files = themeFiles();
  const styles = svg ? [...svgStyles(svg)] : [];
  const sheet = readSheet([options.css ?? files.css, ...styles].join('\n'));
  const page: Host = { name: 'html', attrs: new Map(), classes: new Set(lookClasses({ theme })) };
  const facts = factsOf(isObject(spec) ? spec : undefined);
  const reader = new Reader(type, facts, sheet, scale);
  const above: Place = { matrix: IDENTITY, host: page, style: styleOf(page, sheet), opacity: 1 };
  reader.define(defsOf(files.defs), { host: page, style: () => above.style });
  let background = options.background ?? readColor(above.style.get('--paper') ?? '#fff') ?? WHITE;
  if (svg) {
    const host = hostOf(svg, page);
    const place: Place = { ...above, host, style: styleOf(host, sheet, above.style), matrix: IDENTITY };
    // The page of a diagram can have its own background, which changes the paper for all.
    if (hasClass(svg, 'oak-page')) background = over(readColor(place.style.get('--paper') ?? '') ?? CLEAR, background);
    reader.define(svg, { host, style: () => place.style });
    reader.walk(svg, place);
  }
  reader.masks();
  giveRooms(reader.labels.values(), reader.paints, reader.nodes);
  tellWhole([...reader.labels.values()], spec, reader.titles);
  const legend = options.legend ? { id: 'legend', region: regionOfBox(options.legend.box), box: options.legend.box, z: Infinity, required: true } : reader.legend && reader.legend.region.length > 0 ? legendOf(reader.legend) : undefined;
  // One without a place would stand in the corner of the page for all the rules.
  const nodes = [...reader.nodes.values()].filter((node) => node.hasBody || !node.isLost).map(({ hasBody: _hasBody, isLost: _isLost, ...node }) => node);
  const ids = new Set(nodes.map((n) => n.id));
  for (const node of nodes) if (node.parent !== undefined && !ids.has(node.parent)) node.parent = ids.has(node.parent.replace(/^\w+/, 'frame')) ? node.parent.replace(/^\w+/, 'frame') : node.parent.replace(/^\w+/, 'node');
  for (const node of nodes) if (node.parent !== undefined && !ids.has(node.parent)) delete node.parent;
  return {
    context: { theme, scale, timeMs: options.timeMs ?? 0, ...(options.width === undefined ? {} : { width: options.width }), ...(options.scenario === undefined ? {} : { scenario: options.scenario }), ...(options.page === undefined ? {} : { page: options.page }) },
    type,
    canvas,
    nodes,
    routes: [...reader.routes.values()].filter((r) => r.subpaths.length > 0),
    labels: [...reader.labels.values()],
    paints: reader.paints,
    broken: [...broken, ...reader.broken],
    reserves: options.reserves ?? [],
    background,
    isTransparent: false,
    unread: sheet.unread,
    confidence: 'estimated',
    ...(legend ? { legend } : {}),
  };
}

function* svgStyles(el: MarkupElement): Generator<string> {
  for (const child of el.children) {
    if (!isElement(child)) {
      for (const m of child.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/g)) yield (m[1] ?? '').replace(/<!\[CDATA\[|\]\]>/g, '');
    } else yield* svgStyles(child);
  }
}
