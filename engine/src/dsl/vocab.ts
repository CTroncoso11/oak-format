import type {
  ChartKind,
  CommitKind,
  EdgeSide,
  GanttTaskStatus,
  MessageKind,
  ParticipantKind,
  SeqBlockKind,
  ShapeColor,
  Status,
  WireControl,
  WireDevice,
} from '../types.js';

/*
 * Browser-safe copies of the schema enums (src/types.ts pulls Node-only modules at runtime).
 * `satisfies` keeps every value valid; dsl.test.ts checks that each list matches its schema exactly.
 */

export { DIAGRAM_TYPES } from '../model/diagram-types.js';
export {
  ARCH_KINDS,
  ARCH_VARIANTS,
  ARROW_MOTIONS,
  ARROW_SPEEDS,
  BPMN_MARKERS,
  CLASS_KINDS,
  CLASS_RELATION_KINDS,
  COLUMN_KEYS,
  COMPONENT_PORTS,
  DIRECTIONS,
  EDGE_KINDS,
  EDGE_LINES,
  EDGE_MARKERS,
  EDGE_ROUTES,
  EDGE_WEIGHTS,
  ER_CARDINALITIES as CARDINALITIES,
  ER_KINDS,
  FLOW_KINDS,
  FONTS,
  FREE_DIRECTIONS,
  FREE_SHAPE_KINDS as SHAPE_KINDS,
  LIST_STYLES,
  SHADOWS,
  SPEC_ZONE_KINDS,
  STATE_KINDS,
  TEXT_ALIGNS,
  TEXT_VALIGNS,
  FLOW_KINDS as FLOW_NODE_KINDS,
  SPEC_ZONE_KINDS as ZONE_KINDS,
} from '../model/kinds.js';
export const STATUSES = ['exist', 'prop', 'risk', 'open'] as const satisfies readonly Status[];
export const EDGE_SIDES = ['top', 'right', 'bottom', 'left'] as const satisfies readonly EdgeSide[];
export const GANTT_STATUSES = ['planned', 'active', 'done', 'prop', 'risk'] as const satisfies readonly GanttTaskStatus[];
export const GANTT_SCALES = ['auto', 'day', 'week', 'month'] as const;
export const GANTT_BAR_TEXTS = ['label', 'owner', 'name', 'none'] as const;
export const PARTICIPANT_KINDS = ['participant', 'actor', 'service', 'database', 'queue', 'external'] as const satisfies readonly ParticipantKind[];
export const MESSAGE_KINDS = ['sync', 'async', 'reply', 'create', 'destroy'] as const satisfies readonly MessageKind[];
export const BLOCK_KINDS = ['loop', 'alt', 'opt', 'par', 'critical', 'break'] as const satisfies readonly SeqBlockKind[];
export const NOTE_SIDES = ['over', 'left', 'right'] as const;
export const MINDMAP_LAYOUTS = ['both', 'right'] as const;
export const COMMIT_KINDS = ['normal', 'highlight', 'reverse'] as const satisfies readonly CommitKind[];
export { CHART_KINDS } from '../model/parts/chart.js';
/** The ones that came with `format 3`. */
export const NEW_CHART_KINDS = ['combo', 'scatter', 'radar', 'funnel', 'heatmap'] as const satisfies readonly ChartKind[];
export const WIRE_VARIANTS = ['default', 'primary', 'secondary', 'danger', 'ghost'] as const;
export const WIRE_DEVICES = ['phone', 'tablet', 'desktop'] as const satisfies readonly WireDevice[];
export const WIRE_CONTROLS = [
  'row', 'column', 'card', 'section',
  'navbar', 'sidebar', 'header', 'footer', 'tabs', 'breadcrumb', 'menu', 'pagination', 'stepper',
  'title', 'text', 'link', 'badge', 'alert', 'divider', 'spacer',
  'button', 'input', 'textarea', 'select', 'search', 'checkbox', 'radio', 'toggle', 'slider', 'datepicker',
  'image', 'avatar', 'icon', 'video', 'map', 'chart',
  'list', 'table', 'progress', 'modal',
] as const satisfies readonly WireControl[];

export const SHAPE_COLORS = ['teal', 'green', 'amber', 'red', 'gray', 'blue'] as const satisfies readonly ShapeColor[];

export const includes = <T extends string>(values: readonly T[], v: unknown): v is T => typeof v === 'string' && (values as readonly string[]).includes(v);
