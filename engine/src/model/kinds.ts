export const FLOW_KINDS = [
  'start', 'end', 'action', 'decision', 'fork', 'note',
  'terminator', 'data', 'document', 'multi-document', 'predefined', 'database', 'manual-input',
  'manual-operation', 'preparation', 'connector', 'off-page', 'delay', 'display', 'annotation',
  'loop-limit', 'internal-storage', 'stored-data', 'direct-data', 'sequential-data', 'sort', 'collate', 'merge',
  'extract', 'or', 'summing-junction', 'punched-card', 'paper-tape', 'parallel-mode',
  'dfd-process', 'dfd-external', 'dfd-store',
  'call-behavior', 'object-node', 'pin', 'send-signal', 'accept-event', 'accept-time', 'flow-final',
  'bpmn-task', 'bpmn-subprocess', 'bpmn-call', 'bpmn-event', 'bpmn-gateway', 'bpmn-data-object', 'bpmn-data-store',
] as const;
export type FlowKind = (typeof FLOW_KINDS)[number];

export const ARCH_KINDS = ['box', 'person', 'external-person', 'system', 'external-system', 'container', 'database', 'component', 'queue', 'webapp', 'mobile'] as const;
export type ArchKind = (typeof ARCH_KINDS)[number];

export const ARCH_VARIANTS = ['default', 'soft', 'dark', 'ext', 'prop', 'risk'] as const;
export type ArchVariant = (typeof ARCH_VARIANTS)[number];

export const COLUMN_KEYS = ['pk', 'fk', 'uk'] as const;
export type ColumnKey = (typeof COLUMN_KEYS)[number];

export const STATUSES = ['exist', 'prop', 'risk', 'open'] as const;

/** The note of a state has a box of its own, with the id of the state and this. */
export const NOTE_SUFFIX = '__note';

export const DIRECTIONS = ['right', 'down'] as const;
export type Direction = (typeof DIRECTIONS)[number];

export const CLASS_KINDS = [
  'class', 'object', 'package', 'component', 'node', 'actor', 'usecase', 'note',
  'artifact', 'device', 'execution-environment', 'provided-interface', 'required-interface',
] as const;
export type ClassKind = (typeof CLASS_KINDS)[number];

export const SPEC_ZONE_KINDS = [
  'gcp', 'country', 'store', 'plain', 'boundary',
  'enterprise-boundary', 'system-boundary', 'container-boundary', 'deployment-node',
] as const;
export type SpecZoneKind = (typeof SPEC_ZONE_KINDS)[number];

/** What a tile of the palette adds without the catalogue: a part of the kinds of each type. */
export const FLOW_TILES = ['action', 'decision', 'start', 'end', 'fork', 'note'] as const satisfies readonly FlowKind[];
export const ZONE_TILES = ['gcp', 'country', 'store', 'plain'] as const satisfies readonly SpecZoneKind[];
export const CLASS_TILES = ['class', 'interface'] as const;
export const STATE_TILES = ['state', 'start', 'end', 'choice', 'fork', 'composite'] as const;

export const STATE_KINDS = ['state', 'start', 'end', 'choice', 'fork', 'join', 'history', 'junction', 'deep-history', 'entry-point', 'exit-point', 'terminate'] as const;
export type StateKind = (typeof STATE_KINDS)[number];

export const ER_KINDS = [
  'entity', 'weak-entity', 'associative', 'attribute', 'key-attribute', 'multivalued', 'derived', 'relationship', 'identifying-relationship', 'view', 'routine',
] as const;
export type ErKind = (typeof ER_KINDS)[number];

/** Database objects drawn as a table card that says what it is. */
export type ErObjectKind = Extract<ErKind, 'view' | 'routine'>;
export const ER_STEREOTYPES = ['view', 'materialized view', 'procedure', 'function', 'routine'] as const;
export type ErStereotype = (typeof ER_STEREOTYPES)[number];

export const ER_CARDINALITIES = ['one', 'zero-one', 'many', 'zero-many', 'none'] as const;
export type Cardinality = (typeof ER_CARDINALITIES)[number];

export const COMPONENT_PORTS = ['provided', 'required', 'both'] as const;

export const BPMN_MARKERS = [
  'user', 'service', 'script', 'manual', 'send', 'receive', 'rule',
  'start', 'start-message', 'start-timer', 'start-signal', 'start-conditional',
  'intermediate', 'catch-message', 'throw-message', 'catch-timer', 'catch-error', 'catch-signal', 'throw-signal', 'catch-link', 'throw-link',
  'end', 'end-message', 'end-error', 'end-terminate', 'end-signal',
  'exclusive', 'parallel', 'inclusive', 'event-based', 'complex',
  'input', 'output',
] as const;
export type BpmnMarker = (typeof BPMN_MARKERS)[number];

export const FREE_SHAPE_KINDS = [
  'rect', 'ellipse', 'diamond', 'text', 'arrow',
  'triangle', 'right-triangle', 'pentagon', 'hexagon', 'octagon', 'star', 'cross', 'parallelogram', 'trapezoid',
  'cloud', 'cylinder', 'cube', 'document', 'note', 'card', 'callout', 'callout-oval', 'callout-cloud', 'tape',
  'heart', 'lightning', 'donut', 'no-symbol', 'frame', 'stick-figure', 'person', 'brace', 'bracket', 'swimlane',
  'group-box', 'block-arrow', 'block-arrow-double', 'step', 'process-arrow',
  'subject', 'expansion-region', 'lifeline', 'activation', 'destroy', 'fragment', 'interaction-frame', 'gate',
  'icon', 'table', 'list', 'container', 'partial-rect', 'chart',
] as const;
export type FreeShapeKind = (typeof FREE_SHAPE_KINDS)[number];

/** Language of the words a drawing writes by itself (legends, status tags, the gantt header). */
export const DRAW_LANGS = ['es', 'en'] as const;
export type DrawLang = (typeof DRAW_LANGS)[number];

/** Free shapes whose outline is their box: an arrow may touch any point of a side, not only its middle. */
export const BOXY_SHAPES: ReadonlySet<string> = new Set<FreeShapeKind>(['rect', 'text', 'table', 'list', 'container', 'partial-rect', 'icon', 'note', 'card', 'frame', 'swimlane', 'group-box', 'chart']);

export const LIST_STYLES = ['none', 'bullet', 'number'] as const;

export const RECT_SIDES = ['top', 'right', 'bottom', 'left'] as const;
export type RectSide = (typeof RECT_SIDES)[number];

export const DRAW_TOOL_KINDS = ['rect', 'ellipse', 'diamond', 'text', 'arrow'] as const satisfies readonly FreeShapeKind[];
export type DrawToolKind = (typeof DRAW_TOOL_KINDS)[number];

export const FREE_DIRECTIONS = ['right', 'left', 'up', 'down'] as const;
export type FreeDirection = (typeof FREE_DIRECTIONS)[number];

export const EDGE_KINDS = ['flow', 'both', 'ret', 'prop', 'risk', 'sync', 'async', 'plain', 'message', 'association'] as const;
export type EdgeKind = (typeof EDGE_KINDS)[number];

export const EDGE_LINES = ['solid', 'dashed', 'dotted'] as const;
export type EdgeLine = (typeof EDGE_LINES)[number];

/** The widths with a name; a line can also have a number of pixels. */
export const EDGE_WEIGHTS = ['thin', 'normal', 'thick'] as const;
export type EdgeWeightName = (typeof EDGE_WEIGHTS)[number];
export const WEIGHT_MIN = 0.5;
export const WEIGHT_MAX = 24;

export const EDGE_ROUTES = ['ortho', 'curved', 'straight'] as const;
export const FONTS = ['sans', 'serif', 'mono', 'hand'] as const;
export const TEXT_ALIGNS = ['left', 'center', 'right'] as const;
export const TEXT_VALIGNS = ['top', 'middle', 'bottom'] as const;

/** Outlines that a style gives to a box, whatever the one of its type is. */
export const FIGURES = ['rect', 'pill', 'ellipse', 'cut', 'hexagon', 'slant', 'tag', 'ticket', 'diamond'] as const;
export type Figure = (typeof FIGURES)[number];

/** How the title of a zone is written: all in capitals, or as the file says it. */
export const TITLE_CASES = ['upper', 'plain'] as const;
export type TitleCase = (typeof TITLE_CASES)[number];
/** Where the title of a zone goes: inside it, over its top border, or above it. */
export const TITLE_PLACES = ['inside', 'border', 'above'] as const;
export type TitlePlace = (typeof TITLE_PLACES)[number];

/** What is drawn over the background of the page. */
export const PATTERNS = ['none', 'grid', 'dots', 'lines', 'cross', 'diagonal'] as const;
export type Pattern = (typeof PATTERNS)[number];
/** How the drawing or the lights of the background of the page move: they go along, or they come and go. */
export const BACK_MOTIONS = ['none', 'drift', 'pulse'] as const;
export type BackMotion = (typeof BACK_MOTIONS)[number];

/** Shadow under a box; `none` also takes away the one the theme gives it. */
export const SHADOWS = ['none', 'soft', 'deep', 'hard'] as const;
export type Shadow = (typeof SHADOWS)[number];

/** What moves along a connection; `none` keeps it still in every preset. */
export const ARROW_MOTIONS = ['none', 'dashes', 'dot', 'glow'] as const;
export type ArrowMotion = (typeof ARROW_MOTIONS)[number];
export const ARROW_SPEEDS = ['slow', 'normal', 'fast'] as const;
export type ArrowSpeed = (typeof ARROW_SPEEDS)[number];
/** Which way the dashes and the dot go along a connection; `both` goes and comes back. */
export const TRAVELS = ['forward', 'back', 'both'] as const;
export type Travel = (typeof TRAVELS)[number];

/** Whether a movement is one of Oak, and not the name of an animation of the file. */
export const isArrowMotion = (v: unknown): v is ArrowMotion => ARROW_MOTIONS.some((known) => known === v);

export const MOTION_PRESETS = ['build', 'walkthrough', 'pulse', 'scene'] as const;
export type MotionPreset = (typeof MOTION_PRESETS)[number];

/** How a change arrives to its value. */
export const EASES = ['linear', 'in', 'out', 'smooth', 'back'] as const;
export type EaseName = (typeof EASES)[number];
/** A name, or the four numbers of a `cubic-bezier`. */
export type Ease = EaseName | [number, number, number, number];

export const ACTION_KINDS = ['send', 'play', 'set', 'show', 'hide', 'count', 'write', 'camera', 'insert', 'update', 'delete', 'select', 'data', 'value', 'run'] as const;
/** The ones that `format 2` knows. */
export const FORMAT_2_ACTIONS = ['send', 'play', 'set', 'show', 'hide'] as const satisfies readonly ActionKind[];
export type ActionKind = (typeof ACTION_KINDS)[number];

/** The transitions of `show` and `hide`; `draw` is only for connections. */
export const SHOW_WITHS = ['fade', 'grow', 'draw', 'slide-left', 'slide-right', 'slide-up', 'slide-down'] as const;
export type ShowWith = (typeof SHOW_WITHS)[number];
/** The transitions between pages that the viewer knows by name. */
export const PAGE_TRANSITIONS = ['fade', 'slide', 'zoom'] as const;
export type PageTransition = (typeof PAGE_TRANSITIONS)[number];

/** The background of a packet; `none` leaves only its icon. */
export const PACKET_SHAPES = ['circle', 'square', 'diamond', 'hexagon', 'pill', 'none'] as const;
export type PacketShape = (typeof PACKET_SHAPES)[number];

export const EDGE_MARKERS = [
  'none', 'arrow', 'open', 'triangle', 'triangle-filled', 'diamond', 'diamond-filled', 'circle', 'circle-filled', 'cross', 'slash',
  'cf-one', 'cf-zero-one', 'cf-many', 'cf-zero-many',
] as const;
export type EdgeMarker = (typeof EDGE_MARKERS)[number];

export const CLASS_RELATION_KINDS = [
  'inheritance', 'implementation', 'composition', 'aggregation', 'association', 'dependency',
  'directed-association', 'usage', 'include', 'extend', 'anchor',
] as const;
export type ClassRelationKind = (typeof CLASS_RELATION_KINDS)[number];

export const CORE_GEOMETRIES = ['rect', 'rounded', 'ellipse', 'diamond', 'circle', 'circle-solid', 'circle-end', 'bar', 'note', 'zone', 'composite', 'text', 'line', 'icon'] as const;
export const GENERAL_GEOMETRIES = [
  'triangle', 'right-triangle', 'pentagon', 'octagon', 'star', 'cross', 'trapezoid', 'cloud', 'card',
  'callout', 'callout-oval', 'callout-cloud', 'tape', 'step', 'process-arrow', 'heart', 'lightning', 'donut', 'no-symbol', 'frame',
  'person-silhouette', 'brace', 'bracket', 'swimlane', 'group-box', 'block-arrow', 'block-arrow-double',
] as const;
export const FLOWCHART_GEOMETRIES = [
  'stadium', 'parallelogram', 'document', 'multi-document', 'predefined', 'cylinder', 'manual-input',
  'manual-operation', 'hexagon', 'off-page', 'delay', 'display', 'annotation', 'loop-limit', 'internal-storage', 'stored-data',
  'direct-data', 'sequential-data', 'sort', 'collate', 'merge', 'extract', 'or', 'summing-junction', 'punched-card', 'paper-tape',
  'parallel-mode', 'data-store-open',
] as const;
export const UML_STRUCTURE_GEOMETRIES = ['class-box', 'package', 'component', 'cube', 'actor', 'artifact', 'lollipop', 'socket', 'subject'] as const;
export const UML_BEHAVIOR_GEOMETRIES = [
  'call-behavior', 'pin', 'send-signal', 'accept-event', 'accept-time', 'circle-x', 'x-mark', 'history',
  'lifeline', 'activation', 'fragment', 'interaction-frame', 'gate', 'expansion-region',
] as const;
export const C4_GEOMETRIES = ['person', 'boundary', 'c4-component', 'c4-database', 'c4-queue', 'c4-webapp', 'c4-mobile', 'c4-deployment'] as const;
export const ER_GEOMETRIES = ['entity', 'double-rect', 'associative', 'double-ellipse', 'double-diamond'] as const;
export const BPMN_GEOMETRIES = ['bpmn-task', 'bpmn-event', 'bpmn-gateway', 'bpmn-data-object', 'bpmn-data-store'] as const;
export const ADVANCED_GEOMETRIES = ['table', 'list', 'container', 'partial-rect'] as const;

export type CoreGeometry = (typeof CORE_GEOMETRIES)[number];
export type GeneralGeometry = (typeof GENERAL_GEOMETRIES)[number];
export type FlowchartGeometry = (typeof FLOWCHART_GEOMETRIES)[number];
export type UmlStructureGeometry = (typeof UML_STRUCTURE_GEOMETRIES)[number];
export type UmlBehaviorGeometry = (typeof UML_BEHAVIOR_GEOMETRIES)[number];
export type C4Geometry = (typeof C4_GEOMETRIES)[number];
export type ErGeometry = (typeof ER_GEOMETRIES)[number];
export type BpmnGeometry = (typeof BPMN_GEOMETRIES)[number];
export type AdvancedGeometry = (typeof ADVANCED_GEOMETRIES)[number];

export type ShapeGeometry =
  | CoreGeometry
  | GeneralGeometry
  | FlowchartGeometry
  | UmlStructureGeometry
  | UmlBehaviorGeometry
  | C4Geometry
  | ErGeometry
  | BpmnGeometry
  | AdvancedGeometry;

export type GeometryParamValue = string | number | boolean;
export type GeometryParams = Readonly<Record<string, GeometryParamValue>>;
/** Object fields copied into geometry params when present (node or free shape). */
export const PARAM_FIELDS = ['direction', 'ports', 'marker', 'radius', 'orient', 'header', 'listStyle', 'sides'] as const;

export const NODE_SIDE_MAX = 4000;
