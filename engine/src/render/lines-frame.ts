import { classList, tags, unescapeXml, type Tag } from '../motion/markup.js';
import { linePoints } from '../scene/line.js';
import { EDGE_TEXT, reframe, viewBoxOf } from '../svg.js';
import { measure } from '../text.js';
import type { RenderedDiagram } from '../types.js';
import { TEXT_OVER } from './edges.js';
import { boxAround, grown, wholeBox, type Box, type Point, type Size, type LineEnd } from './geometry.js';
import { bounds } from './graph.js';
import { WEIGHT_WIDTH } from './paint.js';

const strokeOf = ({ attrs }: Tag): number => {
  const own = /stroke-width:([\d.]+)/.exec(attrs.get('style') ?? '')?.[1];
  return own === undefined ? WEIGHT_WIDTH[classList(attrs).includes('ew-thick') ? 'thick' : 'normal'] : Number(own);
};

/** The ids of the heads that a line says, its own ones before the one of its look. */
function headIds({ raw, attrs }: Tag): Record<LineEnd, string | undefined> {
  const own = new Map([...raw.matchAll(/marker-(start|end)(?:="|:)(?:url\(#([^)]+)\)|none)/g)].map(([, at = '', id]) => [at, id]));
  const usual = /--em:url\(#([^)]+)\)/.exec(raw)?.[1];
  return { start: own.has('start') ? own.get('start') : classList(attrs).includes('e-both') ? usual : undefined, end: own.has('end') ? own.get('end') : usual };
}

/** What a marker takes along a line as wide as this, and across it. */
function markerSize({ attrs }: Tag, stroke: number): Size {
  const unit = attrs.get('markerUnits') === 'userSpaceOnUse' ? 1 : stroke;
  return { width: Number(attrs.get('markerWidth')) * unit, height: Number(attrs.get('markerHeight')) * unit };
}

/** The box of a head with its tip at `tip`, on a line that comes from `from`. */
function headBox({ width, height }: Size, tip: Point, from: Point): Box {
  const length = Math.hypot(tip.x - from.x, tip.y - from.y) || 1;
  const [x, y] = [(tip.x - from.x) / length, (tip.y - from.y) / length];
  return boxAround([0, width].flatMap((back) => [height / 2, -height / 2].map((side) => ({ x: tip.x - x * back - y * side, y: tip.y - y * back + x * side }))));
}

/** A line with its width and its heads. */
function lineBoxes(points: readonly Point[], seen: Tag | undefined, markers: ReadonlyMap<string, Tag>): Box[] {
  if (!seen) return [boxAround(points)];
  const stroke = strokeOf(seen);
  const { start, end } = headIds(seen);
  const ends: [string | undefined, Point | undefined, Point | undefined][] = [[start, points[0], points[1]], [end, points.at(-1), points.at(-2)]];
  const heads = ends.flatMap(([id, tip, from]) => {
    const marker = id === undefined ? undefined : markers.get(id);
    return marker && tip && from ? [headBox(markerSize(marker, stroke), tip, from)] : [];
  });
  return [grown(boxAround(points), stroke / 2), ...heads];
}

const END_TEXTS = /<g class="oak-e(?:end|card)"[^>]*>(.*?)<\/g>/gs;
const TEXT = /<text x="([-\d.]+)" y="([-\d.]+)" class="([^"]*)"([^>]*)>([^<]*)</g;
/** The size of the multiplicities, `.cls-mult` in class.css. */
const CARD_SIZE = 10.5;

/** The texts at the ends of the connections. */
const endTexts = (svg: string): Box[] =>
  [...svg.matchAll(END_TEXTS)].flatMap(([, texts = '']) =>
    [...texts.matchAll(TEXT)].map(([, x, y, classes = '', rest = '', content = '']) => {
      const size = classes.includes('cls-mult') ? CARD_SIZE : EDGE_TEXT.size;
      const width = measure(unescapeXml(content), { size }) * TEXT_OVER;
      return { x: Number(x) - (rest.includes('end') ? width : 0), y: Number(y) - size, width, height: size * 1.25 };
    }),
  );

/** The room of each connection, of its label and of the texts at its ends. */
function linesIn(svg: string): Box[] {
  const out = endTexts(svg);
  const markers = new Map<string, Tag>();
  let seen: Tag | undefined;
  for (const tag of tags(svg)) {
    if (tag.close) continue;
    const classes = classList(tag.attrs);
    if (tag.name === 'marker') markers.set(tag.attrs.get('id') ?? '', tag);
    else if (classes.includes('oak-edge')) seen = undefined;
    else if (classes.includes('oak-hit')) {
      const points = linePoints(tag.attrs.get('d') ?? '');
      if (points.length > 0) out.push(...lineBoxes(points, seen, markers));
    } else if (tag.name === 'path') seen = tag;
    else if (classes.includes('oak-elabel')) {
      const [x, y, width, height] = ['data-x', 'data-y', 'data-w', 'data-h'].map((name) => Number(tag.attrs.get(name)));
      if (x !== undefined && y !== undefined && width && height) out.push({ x, y, width, height });
    }
  }
  return out;
}

const holds = (frame: Box, b: Box): boolean => b.x >= frame.x && b.y >= frame.y && b.x + b.width <= frame.x + frame.width && b.y + b.height <= frame.y + frame.height;

/** The frame grown until it holds the connections with their heads and their texts: a layout only counts its boxes. The same object when they are in it. */
export function withLinesFrame(drawn: RenderedDiagram): RenderedDiagram {
  const frame = viewBoxOf(drawn.svg);
  const out = frame ? linesIn(drawn.svg).filter((b) => !holds(frame, b)) : [];
  if (!frame || out.length === 0) return drawn;
  const held = bounds([frame, wholeBox(bounds(out))], 0);
  return { ...drawn, svg: reframe(drawn.svg, held), width: held.width, height: held.height };
}
