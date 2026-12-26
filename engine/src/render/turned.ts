import { z } from 'zod';
import { rotatedCorners } from '../geometry-rotation.js';
import type { GeometryParams, ShapeGeometry } from '../model/kinds.js';
import type { Effects } from '../specs/style.js';
import { unescapeXml } from './boxes.js';
import { angleOf } from './effects.js';
import { overlaps, type Point, type Size } from './geometry.js';
import { outlineLines } from './geometry/outline.js';
import { rectD } from './geometry/paths.js';
import { drawGeometry } from './shape-geometry.js';
import type { FittedLabel } from './text-fit.js';
import type { Turn, Turns } from './turn.js';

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

/** The text under a figure is part of what a line may touch. */
function captionLine({ figure, textBox }: FittedLabel): Point[][] {
  if (textBox.width <= 0 || textBox.height <= 0 || overlaps(figure, textBox)) return [];
  const corners = rotatedCorners(textBox, 0);
  return [[...corners, corners[0]]];
}

/** The turn of an element drawn at `size`, with its outline when it is not its box; undefined when it is not turned nor has very round corners. */
export function turnOf(e: Effects, size: Size, figure: TurnedFigure = {}): Turn | undefined {
  const angle = angleOf(e);
  const { geom, params, fit, corner = 0 } = figure;
  const round = corner >= ROUND_CORNER;
  if (angle === 0 && !round) return undefined;
  const { width, height } = size;
  if ((!round && (!geom || BOX_GEOMETRIES.has(geom))) || width <= 0 || height <= 0) return { angle };
  const outline = geom ? drawGeometry(geom, fit?.figure ?? { x: 0, y: 0, width, height }, { params }).outline : rectD(0, 0, width, height, corner);
  return { angle, outline: [...outlineLines(outline), ...(fit ? captionLine(fit) : [])].map((line) => line.map((p) => ({ x: share(p.x, width), y: share(p.y, height) }))) };
}

export const TurnsSchema = z.record(
  z.string(),
  z.object({ angle: z.number(), outline: z.array(z.array(z.object({ x: z.number(), y: z.number() }))).optional() }),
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
