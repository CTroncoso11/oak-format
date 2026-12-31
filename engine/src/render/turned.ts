import { z } from 'zod';
import { rotatedCorners } from '../geometry-rotation.js';
import type { GeometryParams, ShapeGeometry } from '../model/kinds.js';
import type { Effects } from '../specs/style.js';
import { unescapeXml } from '../motion/markup.js';
import { angleOf } from './effects.js';
import { boxAround, overlaps, type Box, type Point, type Size } from './geometry.js';
import { outlineLines } from './geometry/outline.js';
import { rectD } from './geometry/paths.js';
import { drawGeometry } from './shape-geometry.js';
import type { FittedLabel } from './text-fit.js';
import type { Turn, Turns } from './turn.js';
import { PathPointSchema } from '../specs/common.js';

/** What draws the outline of an element, as its metrics hold it. */
export interface TurnedFigure {
  geom?: ShapeGeometry;
  params?: GeometryParams;
  fit?: FittedLabel;
  /** How round the corners of its body are, when it says it. */
  corner?: number;
}

/** From here on, a line that ends by a corner would stop before the body: it follows the outline instead. */
const ROUND_CORNER = 10;

const BOX_GEOMETRIES: ReadonlySet<ShapeGeometry> = new Set<ShapeGeometry>(['rect', 'rounded']);

const share = (v: number, size: number): number => Math.round((v / size) * 1000) / 1000;

const boxLine = (b: Box): Point[] => [...rotatedCorners(b, 0), { x: b.x, y: b.y }];

/** Whether the text of a figure goes under it, where it is part of what a line may touch. */
const isTextUnder = ({ figure, textBox }: FittedLabel): boolean => textBox.width > 0 && textBox.height > 0 && !overlaps(figure, textBox);

const isClosed = (line: readonly Point[]): boolean => line[0]?.x === line.at(-1)?.x && line[0]?.y === line.at(-1)?.y;

/** The turn of an element drawn at `size`, with its outline when it is not its box; undefined when it is not turned, holds its text and has no very round corners. */
export function turnOf(e: Effects, size: Size, figure: TurnedFigure = {}): Turn | undefined {
  const angle = angleOf(e);
  const { geom, params, fit, corner = 0 } = figure;
  const round = corner >= ROUND_CORNER;
  const label = geom && fit && isTextUnder(fit) ? fit : undefined;
  if (angle === 0 && !round && !label) return undefined;
  const { width, height } = size;
  if ((!round && (!geom || BOX_GEOMETRIES.has(geom))) || width <= 0 || height <= 0) return { angle };
  const inShares = (p: Point): Point => ({ x: share(p.x, width), y: share(p.y, height) });
  const body = outlineLines(geom ? drawGeometry(geom, fit?.figure ?? { x: 0, y: 0, width, height }, { params }).outline : rectD(0, 0, width, height, corner));
  if (!label) return { angle, outline: body.map((line) => line.map(inShares)) };
  if (angle !== 0) return { angle, outline: [...body, boxLine(label.textBox)].map((line) => line.map(inShares)) };
  // A figure of open lines, as a person, is touched at its box, and the text under it at the edge of the element.
  const lines = body.every(isClosed) ? body : [boxLine(label.figure)];
  const around = boxAround(lines.flat());
  const { y } = label.textBox;
  return { angle, outline: [...lines, boxLine({ x: 0, y, width, height: height - y })].map((line) => line.map(inShares)), figure: { ...inShares(around), width: share(around.width, width), height: share(around.height, height) } };
}

/** The outline of an element that is not a box, as a diamond, when `turnOf` gives none: a line that ends off the middle of its side stops before it. */
function outlineTurn({ width, height }: Size, { geom, params, fit }: TurnedFigure): Turn | undefined {
  if (!geom || BOX_GEOMETRIES.has(geom) || width <= 0 || height <= 0) return undefined;
  const lines = outlineLines(drawGeometry(geom, fit?.figure ?? { x: 0, y: 0, width, height }, { params }).outline);
  return lines.length > 0 && lines.every(isClosed) ? { angle: 0, outline: lines.map((line) => line.map((p) => ({ x: share(p.x, width), y: share(p.y, height) }))) } : undefined;
}

export const outlinesOf = (metrics: ReadonlyMap<string, Size & TurnedFigure>): Turns =>
  Object.fromEntries([...metrics].flatMap(([id, m]) => {
    const turn = outlineTurn(m, m);
    return turn ? [[id, turn]] : [];
  }));

export const TurnsSchema = z.record(
  z.string(),
  z.object({ angle: z.number(), outline: z.array(z.array(PathPointSchema)).optional(), figure: PathPointSchema.extend({ width: z.number(), height: z.number() }).optional() }),
) satisfies z.ZodType<Turns>;

const ROUTE_META = /<metadata class="oak-route">([^<]*)<\/metadata>/;
const TurnedContextSchema = z.object({ turns: TurnsSchema.optional() });

/** The turns of the nodes of a drawing, from the route context it carries. */
export function turnsIn(svg: string): Turns {
  const raw = ROUTE_META.exec(svg)?.[1];
  if (raw === undefined) return {};
  const context: unknown = JSON.parse(unescapeXml(raw));
  return TurnedContextSchema.parse(context).turns ?? {};
}
