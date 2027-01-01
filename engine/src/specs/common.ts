import { dslTexts } from '../i18n/dsl.js';
import { z } from 'zod';
import { LOCAL_ICONS, isIconName } from '../icons.js';
import { lookTexts } from '../i18n/look.js';
import { sceneTexts } from '../i18n/scene.js';
import { serverTexts } from '../i18n/server.js';
import { NOT_PIECES, allDocIds } from '../model/doc-ids.js';
import { CHART_KINDS } from '../model/parts/chart.js';
import { isOwnIcon } from '../model/icons/own.js';
import { SHADOW_DETAILS, isBoxMotion } from '../model/look/table.js';
import { suggest } from '../suggest.js';
import { TECH, isTech } from '../tech.js';
import './zod-locale.js';
import { AnimateSchema } from '../motion/types.js';
import {
  DIRECTIONS,
  EDGE_KINDS,
  FREE_SHAPE_KINDS,
  LIST_STYLES,
  NODE_SIDE_MAX,
  RECT_SIDES,
  type EdgeKind,
  type EdgeMarker,
  type FreeShapeKind, DRAW_LANGS } from '../model/kinds.js';
import { HEX_COLOR } from './color.js';
import { CommentSchema } from './comment.js';
import { LineDataShape, QuerySchema, RootDataShape, TableRowsSchema, TableShape } from './data.js';
import { FONT_SIZE_MAX, FONT_SIZE_MIN } from './font-size.js';
import { FourBaseShape } from './four.js';
import { Id } from './id.js';
import { IconsSchema, MotionsSchema, PacketsSchema } from './look.js';
import {
  BoxMotionSchema,
  CargoShape,
  DashSchema,
  EdgeLineSchema,
  EdgeMarkerSchema,
  EdgeMotionShape,
  EdgeRouteSchema,
  EdgeSideSchema,
  EdgeWeightSchema,
  EffectsShape,
  FreeDirectionSchema,
  GradientAngleSchema,
  HeadSizeSchema,
  HexColorSchema,
  OpacitySchema,
  PaintSchema,
  RadiusSchema,
  TextStyleShape,
  ZSchema,
  type Cargo,
  type EdgeMotion,
  type EdgeRoute,
  type EdgeLine,
  type EdgeSide,
  type EdgeWeight,
  type HexColor,
  type Paint,
} from './style.js';

export * from './comment.js';
export * from './style.js';
export { HEX_COLOR, Id };

/** An icon of the catalogue, or `own:name`, one of the file: whether the file has it is checked apart (`lookIssues`). */
export const IconSchema = z.string().refine((name) => isOwnIcon(name) || isIconName(name), {
  error: ({ input }) => `${dslTexts().spec.unknownIcon(String(input))}${suggest(String(input), LOCAL_ICONS)}`,
});
export type Icon = z.infer<typeof IconSchema>;

export const TechKeySchema = z.string().refine(isTech, { error: ({ input }) => `${dslTexts().spec.unknownTech(String(input))}${suggest(String(input), TECH.keys())}` });

export const DirectionSchema = z.enum(DIRECTIONS);
export type Direction = z.infer<typeof DirectionSchema>;

export const EdgeKindSchema = z.enum(EDGE_KINDS);
export type { EdgeKind };
export { EdgeMarkerSchema, FreeDirectionSchema } from './style.js';

/** Connector look. Each field is optional: `kind` gives the defaults (ortho route, its own line, weight and colour). */
export const EdgeStyleShape = {
  route: EdgeRouteSchema.optional(),
  line: EdgeLineSchema.optional(),
  weight: EdgeWeightSchema.optional(),
  opacity: OpacitySchema.optional(),
  color: PaintSchema.optional(),
  start: EdgeMarkerSchema.optional(),
  end: EdgeMarkerSchema.optional(),
  dash: DashSchema.optional(),
  headSize: HeadSizeSchema.optional(),
  fromCard: z.string().optional(),
  toCard: z.string().optional(),
  fromRole: z.string().optional(),
  toRole: z.string().optional(),
  ...EdgeMotionShape,
  ...CargoShape,
};
export interface EdgeStyle extends EdgeMotion, Cargo {
  route?: EdgeRoute;
  line?: EdgeLine;
  weight?: EdgeWeight;
  opacity?: number;
  color?: Paint;
  start?: EdgeMarker;
  end?: EdgeMarker;
  /** Wins over `line`. */
  dash?: number[];
  /** How many times bigger its ends are. */
  headSize?: number;
  fromCard?: string;
  toCard?: string;
  fromRole?: string;
  toRole?: string;
}

/** What a relation of er and class takes of that look: its line and its ends are part of the notation. */
export const RelationLookShape = {
  color: PaintSchema.optional(),
  weight: EdgeWeightSchema.optional(),
  opacity: OpacitySchema.optional(),
  headSize: HeadSizeSchema.optional(),
  ...CargoShape,
};

/** A place farther than this is an error of who wrote it: with much larger numbers the boxes lose their sizes. */
const FARTHEST = 10_000_000;
const PlaceSchema = z.number().min(-FARTHEST).max(FARTHEST);

export const PathPointSchema = z.object({ x: PlaceSchema, y: PlaceSchema });
export type PathPoint = z.infer<typeof PathPointSchema>;

/** The place of a label along its line. */
export const LabelAtSchema = z.number().min(0, { error: () => dslTexts().spec.labelAtRange }).max(1, { error: () => dslTexts().spec.labelAtRange });

/** Manual routing set in the editor; without it the edge is routed automatically. */
export const EdgePathShape = {
  via: z.array(PathPointSchema).max(64, { error: () => dslTexts().spec.tooManyPoints }).optional(),
  exit: EdgeSideSchema.optional(),
  enter: EdgeSideSchema.optional(),
  labelAt: LabelAtSchema.optional(),
  /** Where on its side the line touches the box, from 0 to 1: the place of a port. */
  exitAt: z.number().min(0).max(1).optional().catch(undefined),
  enterAt: z.number().min(0).max(1).optional().catch(undefined),
};
export interface EdgePath {
  via?: PathPoint[];
  exit?: EdgeSide;
  enter?: EdgeSide;
  labelAt?: number;
  exitAt?: number;
  enterAt?: number;
}

/** Free colours, border and opacity of a node body, which override the look of its kind, variant and status, and its own animation. */
export const NodePaintShape = {
  fill: HexColorSchema.optional(),
  fillTo: HexColorSchema.optional(),
  fillAngle: GradientAngleSchema.optional(),
  stroke: HexColorSchema.optional(),
  line: EdgeLineSchema.optional(),
  dash: DashSchema.optional(),
  weight: EdgeWeightSchema.optional(),
  radius: RadiusSchema.optional(),
  opacity: OpacitySchema.optional(),
  motion: BoxMotionSchema.optional(),
};
export interface NodePaint {
  fill?: HexColor;
  /** Second colour of a gradient that starts in `fill`, or in the usual colour of the box. */
  fillTo?: HexColor;
  /** `GRADIENT_ANGLE` when it is not set. */
  fillAngle?: number;
  stroke?: HexColor;
  line?: EdgeLine;
  /** Wins over `line`. */
  dash?: number[];
  weight?: EdgeWeight;
  /** Only for the outlines with corners; the others leave it out. */
  radius?: number;
  opacity?: number;
  /** `none` or the name of an animation of the file. */
  motion?: string;
}

export const NodeSizeShape = {
  w: z.number().positive().max(NODE_SIDE_MAX, { error: () => dslTexts().spec.widthMax(NODE_SIDE_MAX) }).optional(),
  h: z.number().positive().max(NODE_SIDE_MAX, { error: () => dslTexts().spec.heightMax(NODE_SIDE_MAX) }).optional(),
};
export interface NodeSize {
  w?: number;
  h?: number;
}

/** Paint order of a box among the boxes that can overlap (nodes and free shapes share one stack); unset is 0, higher is in front. */
export const StackShape = {
  z: ZSchema.optional(),
};
export interface Stack {
  z?: number;
}

export { FONT_SIZE_MIN, FONT_SIZE_MAX };

export const EdgeSchema = z.object({
  from: Id,
  to: Id,
  label: z.string().optional(),
  kind: EdgeKindSchema.default('flow'),
  ...EdgeStyleShape,
  ...EdgePathShape,
  ...LineDataShape,
});
export type Edge = z.infer<typeof EdgeSchema>;

/** Reports every repeated `id` of a list, on the repeated item. */
export function uniqueIds(what: 'repeatedShape' | 'repeatedComment' | 'repeatedPage'): (items: { id: string }[], ctx: z.RefinementCtx) => void {
  return (items, ctx) => {
    const seen = new Set<string>();
    items.forEach((item, i) => {
      if (seen.has(item.id)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [i, 'id'], message: dslTexts().spec[what](item.id) });
      seen.add(item.id);
    });
  };
}

/* ---------- Free shapes and comments (any diagram) ---------- */

export const ShapeKindSchema = z.enum(FREE_SHAPE_KINDS);
export type ShapeKind = FreeShapeKind;

export const ShapeSchema = z
  .object({
    id: Id,
    kind: ShapeKindSchema,
    x: PlaceSchema,
    y: PlaceSchema,
    width: z.number().positive().optional(),
    height: z.number().positive().optional(),
    x2: z.number().optional(),
    y2: z.number().optional(),
    /** Element an arrow leaves from and goes to: that end sits on its side and follows it; `x, y` and `x2, y2` are used without them. */
    from: Id.optional(),
    to: Id.optional(),
    /** Side of its element a tied end uses; unset, the router picks it. */
    exit: EdgeSideSchema.optional(),
    enter: EdgeSideSchema.optional(),
    text: z.string().optional(),
    color: PaintSchema.optional(),
    route: EdgeRouteSchema.optional(),
    fill: z.boolean().default(false),
    radius: z.number().min(0).max(999).optional(),
    line: EdgeLineSchema.optional(),
    dash: DashSchema.optional(),
    weight: EdgeWeightSchema.optional(),
    opacity: OpacitySchema.optional(),
    start: EdgeMarkerSchema.optional(),
    end: EdgeMarkerSchema.optional(),
    headSize: HeadSizeSchema.optional(),
    direction: FreeDirectionSchema.optional(),
    fixed: z.boolean().optional(),
    icon: IconSchema.optional(),
    rows: z.array(z.array(z.string()).max(50)).max(500).optional(),
    header: z.boolean().optional(),
    colWidths: z.array(z.number().positive()).max(50).optional(),
    rowHeights: z.array(z.number().positive()).max(500).optional(),
    listStyle: z.enum(LIST_STYLES).optional(),
    sides: z.array(z.enum(RECT_SIDES)).max(4).optional(),
    ...TextStyleShape,
    ...StackShape,
    ...EffectsShape,
    ...EdgeMotionShape,
    group: z.string().min(1).optional(),
    /** Only in a `chart`: which one, and what it asks of its dataset. */
    chart: z.enum(CHART_KINDS).optional(),
    data: QuerySchema.optional(),
    ...TableShape,
    /** Rows of a live table that are seen at once; `rows` are the cells of a table by hand. */
    tableRows: TableRowsSchema.optional(),
  })
  .refine((s) => s.kind !== 'arrow' || (s.x2 !== undefined && s.y2 !== undefined), {
    error: () => dslTexts().spec.arrowEnd,
    path: ['x2'],
  })
  .refine((s) => s.route === undefined || s.kind === 'arrow', {
    error: () => dslTexts().spec.routeOnlyArrows,
    path: ['route'],
  })
  .refine((s) => (s.from === undefined && s.to === undefined) || s.kind === 'arrow', {
    error: () => dslTexts().spec.endsOnlyArrows,
    path: ['from'],
  })
  .refine((s) => (s.shadow === undefined && s.rotate === undefined) || s.kind !== 'arrow', {
    error: () => dslTexts().spec.effectsNotArrows,
    path: ['shadow'],
  })
  .superRefine((s, ctx) => {
    const wrong = s.kind === 'arrow' ? SHADOW_DETAILS.find((key) => s[key] !== undefined) : undefined;
    if (wrong) ctx.addIssue({ code: 'custom', path: [wrong], message: lookTexts().onlyBoxes(wrong) });
  })
  .refine((s) => ((s.motion === undefined || isBoxMotion(s.motion)) && s.speed === undefined) || s.kind === 'arrow', {
    error: () => dslTexts().spec.motionOnlyArrows,
    path: ['motion'],
  })
  .refine((s) => s.headSize === undefined || s.kind === 'arrow', {
    error: () => lookTexts().onlyArrows('headSize'),
    path: ['headSize'],
  })
  .refine((s) => s.travel === undefined || s.kind === 'arrow', {
    error: () => dslTexts().spec.motionOnlyArrows,
    path: ['travel'],
  })
  .refine((s) => s.kind !== 'icon' || s.icon !== undefined, {
    error: () => dslTexts().spec.missingIcon,
    path: ['icon'],
  })
  .superRefine((s, ctx) => {
    const issue = (path: string, message: string): void => ctx.addIssue({ code: 'custom', path: [path], message });
    if (s.kind === 'chart') {
      if (s.chart === undefined || s.data === undefined) issue(s.chart === undefined ? 'chart' : 'data', sceneTexts().data.chartData);
      return;
    }
    for (const key of ['chart', 'data'] as const) if (s[key] !== undefined) issue(key, sceneTexts().data.onlyInChart(key));
  });
export type Shape = z.infer<typeof ShapeSchema>;

function checkShapeIds(spec: { shapes?: readonly { id: string }[] | undefined }, ctx: z.RefinementCtx): void {
  const ids = allDocIds(spec, NOT_PIECES);
  for (const [i, shape] of (spec.shapes ?? []).entries()) {
    if (ids.has(shape.id)) ctx.addIssue({ code: 'custom', path: ['shapes', i, 'id'], message: serverTexts().render.shapeIdTaken(shape.id) });
  }
}

export const Base = z
  .object({
    /** Only in a file that has it: `readDiagram` gives it to each of its pages too. */
    format: z.number().optional(),
    title: z.string().optional(),
    kicker: z.string().optional(),
    lead: z.string().optional(),
    direction: DirectionSchema.optional(),
    aspect: z.number().positive().optional(),
    iconColor: z.enum(['theme', 'brand']).default('theme'),
    /** Language of the words the drawing writes by itself; Spanish when unset. */
    lang: z.enum(DRAW_LANGS).optional(),
    legend: z.boolean().default(true),
    shapes: z.array(ShapeSchema).superRefine(uniqueIds('repeatedShape')).optional(),
    comments: z.array(CommentSchema).superRefine(uniqueIds('repeatedComment')).optional(),
    animate: AnimateSchema.optional(),
    /** What `resolveLook` leaves for the drawing: the definitions that this diagram sees, with final colours. A bad one is an issue of `readDiagram`, not of this copy. */
    motions: MotionsSchema.optional().catch(undefined),
    packets: PacketsSchema.optional().catch(undefined),
    icons: IconsSchema.optional().catch(undefined),
    ...FourBaseShape,
    ...RootDataShape,
  })
  .superRefine(checkShapeIds);

/** Manual box corner per id; `locked` keeps the box where it is when it is dragged, aligned or distributed. */
export const PositionSchema = z.object({ x: PlaceSchema, y: PlaceSchema, locked: z.boolean().optional() });
export type Position = z.infer<typeof PositionSchema>;
export const PositionsSchema = z.record(z.string(), PositionSchema);
export type Positions = z.infer<typeof PositionsSchema>;

export { TECH };
