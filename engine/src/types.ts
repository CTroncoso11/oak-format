import { dslTexts } from './i18n/dsl.js';
import { z } from 'zod';
import { ARCH_KINDS, ARCH_VARIANTS, BPMN_MARKERS, FLOW_KINDS, SPEC_ZONE_KINDS, type ArchKind, type FlowKind, type SpecZoneKind } from './model/kinds.js';
import {
  Base,
  EdgeSchema,
  EffectsShape,
  IconSchema,
  Id,
  NodePaintShape,
  NodeSizeShape,
  StackShape,
  PositionsSchema,
  ShapeColorSchema,
  StatusSchema,
  
  TechKeySchema,
  TextStyleShape,
} from './specs/common.js';
import { PLAN_SPAN, SHORT_PLAN_SPAN } from './model/duration.js';
import { PLAN_SPAN_MAX } from './model/limits.js';
import { withTech } from './tech.js';
import { ChartSpecSchema } from './specs/chart.js';
import { ClassSpecSchema } from './specs/class.js';
import { BoxDataShape } from './specs/data.js';
import { ErSpecSchema } from './specs/er.js';
import { AsShape, TransitionsShape } from './specs/four.js';
import { GitGraphSpecSchema } from './specs/gitgraph.js';
import { MindmapSpecSchema } from './specs/mindmap.js';
import { SankeySpecSchema } from './specs/sankey.js';
import { SequenceSpecSchema } from './specs/sequence.js';
import { StateSpecSchema } from './specs/state.js';
import { TopicSpecSchema } from './specs/topic.js';
import { WireframeSpecSchema } from './specs/wireframe.js';

export * from './specs/common.js';
export * from './specs/chart.js';
export * from './specs/class.js';
export * from './specs/data.js';
export * from './specs/er.js';
export * from './specs/gitgraph.js';
export * from './specs/mindmap.js';
export * from './specs/pages.js';
export * from './specs/sankey.js';
export * from './specs/sequence.js';
export * from './specs/state.js';
export * from './specs/topic.js';
export * from './specs/wireframe.js';

/* ---------- Flow (UML activity) ---------- */

export const FlowNodeKindSchema = z.enum(FLOW_KINDS);
export type FlowNodeKind = FlowKind;
export type { FlowKind };

export const FlowNodeSchema = z
  .object({
    id: Id,
    kind: FlowNodeKindSchema.default('action'),
    label: z.string().optional(),
    marker: z.enum(BPMN_MARKERS).optional(),
    tech: TechKeySchema.optional(),
    sub: z.string().optional(),
    icon: IconSchema.optional(),
    status: StatusSchema.optional(),
    ...AsShape,
    ...NodePaintShape,
    ...NodeSizeShape,
    ...StackShape,
    ...EffectsShape,
    ...TextStyleShape,
  })
  .transform(({ tech, ...n }) => {
    const { title, icon } = withTech({ title: n.label, icon: n.icon }, tech);
    return { ...n, label: title, icon };
  });
export type FlowNode = z.infer<typeof FlowNodeSchema>;

export const FlowLaneSchema = z.object({
  id: Id,
  title: z.string(),
  nodes: z.array(Id),
});
export type FlowLane = z.infer<typeof FlowLaneSchema>;

export const FlowSpecSchema = Base.extend({
  type: z.literal('flow'),
  ...TransitionsShape,
  nodes: z.array(FlowNodeSchema).default([]),
  edges: z.array(EdgeSchema),
  lanes: z.array(FlowLaneSchema).optional(),
  positions: PositionsSchema.optional(),
});
export type FlowSpec = z.infer<typeof FlowSpecSchema>;

/* ---------- Architecture ---------- */

export const ArchVariantSchema = z.enum(ARCH_VARIANTS);
export type ArchVariant = z.infer<typeof ArchVariantSchema>;

export const ArchKindSchema = z.enum(ARCH_KINDS);
export type { ArchKind };

export const ArchNodeSchema = z
  .object({
    id: Id,
    kind: ArchKindSchema.optional(),
    title: z.string().optional(),
    tech: TechKeySchema.optional(),
    stereotype: z.string().optional(),
    lines: z.array(z.string()).default([]),
    icon: IconSchema.optional(),
    variant: ArchVariantSchema.default('default'),
    box3d: z.boolean().default(false),
    status: StatusSchema.optional(),
    width: z.number().positive().optional(),
    /** Where the box comes from in the code: a repo path (`src/render`) or a package (`npm:pg`). Set by `discover`. */
    source: z.string().optional(),
    ...BoxDataShape,
    ...AsShape,
    ...NodePaintShape,
    ...NodeSizeShape,
    ...StackShape,
    ...EffectsShape,
    ...TextStyleShape,
  })
  .refine((n) => n.title !== undefined || n.tech !== undefined, { error: () => dslTexts().spec.archNodeName })
  .transform(({ tech, ...n }) => ({ ...n, ...withTech(n, tech) }));
export type ArchNode = z.infer<typeof ArchNodeSchema>;

export const ZoneKindSchema = z.enum(SPEC_ZONE_KINDS);
export type ZoneKind = z.infer<typeof ZoneKindSchema>;
export type { SpecZoneKind };

export interface ArchZone {
  id: string;
  title: string;
  kind: ZoneKind;
  note?: string;
  nodes: ArchNode[];
  zones: ArchZone[];
}

type ArchZoneInput = {
  id: string;
  title: string;
  kind?: ZoneKind;
  note?: string;
  nodes?: z.input<typeof ArchNodeSchema>[];
  zones?: ArchZoneInput[];
};

export const ArchZoneSchema: z.ZodType<ArchZone, ArchZoneInput> = z.lazy(() =>
  z.object({
    id: Id,
    title: z.string(),
    kind: ZoneKindSchema.default('plain'),
    note: z.string().optional(),
    nodes: z.array(ArchNodeSchema).default([]),
    zones: z.array(ArchZoneSchema).default([]),
  }),
);

export const ArchEdgeSchema = EdgeSchema.extend({
  /** Code lines that prove the connection, as `file:line`. Set by `discover`. */
  evidence: z.array(z.string()).optional(),
});

export const ArchSpecSchema = Base.extend({
  type: z.literal('architecture'),
  ...TransitionsShape,
  nodes: z.array(ArchNodeSchema).default([]),
  zones: z.array(ArchZoneSchema).default([]),
  edges: z.array(ArchEdgeSchema),
  positions: PositionsSchema.optional(),
});
export type ArchSpec = z.infer<typeof ArchSpecSchema>;

/* ---------- Gantt ---------- */

const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: () => dslTexts().spec.isoDate });
const Duration = z
  .string()
  .regex(PLAN_SPAN, { error: () => dslTexts().spec.duration, abort: true })
  .regex(SHORT_PLAN_SPAN, { error: () => dslTexts().spec.longSpan(PLAN_SPAN_MAX) });

export const GanttTaskStatusSchema = z.enum(['planned', 'active', 'done', 'prop', 'risk']);
export type GanttTaskStatus = z.infer<typeof GanttTaskStatusSchema>;

export const GanttTaskSchema = z
  .object({
    id: Id,
    name: z.string(),
    start: IsoDate.optional(),
    after: z.union([Id, z.array(Id).min(1)]).optional(),
    /** Gap after the latest predecessor ends ('2d', '1w'), counted like a duration. Ignored without `after`. */
    lag: Duration.optional(),
    duration: Duration.optional(),
    end: IsoDate.optional(),
    milestone: z.boolean().default(false),
    status: GanttTaskStatusSchema.default('planned'),
    progress: z.number().min(0).max(100).optional(),
    owner: z.string().optional(),
    /** Hue of the bar, its milestone and the arrows leaving it; overrides the section's. The status still sets the style. */
    color: ShapeColorSchema.optional(),
    /** Short text drawn on the bar (or beside it when it does not fit). */
    label: z.string().optional(),
  })
  .refine((t) => t.start !== undefined || t.after !== undefined, { error: () => dslTexts().spec.taskStart })
  .refine((t) => t.milestone || t.duration !== undefined || t.end !== undefined, {
    error: () => dslTexts().spec.taskEnd,
  });
export type GanttTask = z.infer<typeof GanttTaskSchema>;

export const GanttMarkerSchema = z.object({
  date: IsoDate,
  label: z.string(),
  color: ShapeColorSchema.default('red'),
});
export type GanttMarker = z.infer<typeof GanttMarkerSchema>;

/** A task's agreed dates (first and last day, inclusive), saved to compare the plan against later changes. */
export const GanttBaselineSchema = z.object({ start: IsoDate, end: IsoDate });
export type GanttBaseline = z.infer<typeof GanttBaselineSchema>;

export const GanttSectionSchema = z.object({
  title: z.string(),
  /** Hue of every task in the section (a task's own color wins) and of its summary bar. */
  color: ShapeColorSchema.optional(),
  /** Hides the section's tasks and draws only its summary bar. */
  collapsed: z.boolean().default(false),
  tasks: z.array(GanttTaskSchema).min(1),
});
export type GanttSection = z.infer<typeof GanttSectionSchema>;

export const GanttSpecSchema = Base.extend({
  type: z.literal('gantt'),
  ...TransitionsShape,
  sections: z.array(GanttSectionSchema),
  today: IsoDate.optional(),
  scale: z.enum(['auto', 'day', 'week', 'month']).default('auto'),
  workdays: z.boolean().default(false),
  /** Non-working days (YYYY-MM-DD), skipped in both modes and shaded in the timeline. */
  holidays: z.array(IsoDate).default([]),
  /** Labelled vertical lines, like "Hoy": deadlines, phase limits. */
  markers: z.array(GanttMarkerSchema).default([]),
  /** Draws a summary bar on each section row, from its first start to its last end. */
  summaries: z.boolean().default(false),
  /** Highlights the critical path: tasks and arrows with no slack before the plan's end. */
  critical: z.boolean().default(false),
  /** Text on the bars: only each task's `label` (default), the owner, the name, or nothing. */
  barText: z.enum(['label', 'owner', 'name', 'none']).default('label'),
  /** Agreed dates per task id: drawn as a thin bar under each task, with the slip in days. */
  baseline: z.record(Id, GanttBaselineSchema).optional(),
  /** Adds a lane per owner that counts their overlapping tasks in each period of the timeline. */
  workload: z.boolean().default(false),
});
export type GanttSpec = z.infer<typeof GanttSpecSchema>;

/* ---------- Any diagram ---------- */

export const DiagramSpecSchema = z.discriminatedUnion('type', [
  FlowSpecSchema,
  ArchSpecSchema,
  GanttSpecSchema,
  SequenceSpecSchema,
  ErSpecSchema,
  ClassSpecSchema,
  StateSpecSchema,
  MindmapSpecSchema,
  GitGraphSpecSchema,
  ChartSpecSchema,
  WireframeSpecSchema,
  SankeySpecSchema,
  TopicSpecSchema,
]);
export type DiagramType = DiagramSpec['type'];
export { DIAGRAM_TYPES } from './model/diagram-types.js';
export type DiagramSpec = z.infer<typeof DiagramSpecSchema>;
export type DiagramSpecInput = z.input<typeof DiagramSpecSchema>;

export interface RenderedDiagram {
  svg: string;
  width: number;
  height: number;
  legend: string;
  /** Where its boxes are, by id, in the diagrams that are ordered: another drawing can stay near them. */
  places?: Readonly<Record<string, { x: number; y: number; width: number; height: number }>>;
  /** Notes for the author about how it was drawn (for example, a fast layout for a very large diagram). */
  warnings?: string[];
}

/* ---------- A diagram, or the file that holds it ---------- */

const DiagramRef = z.union([DiagramSpecSchema, z.object({ file: z.string() })]);
export type DiagramRefValue = z.infer<typeof DiagramRef>;
