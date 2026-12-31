import type { Box, Point, LineEnd } from '../render/geometry.js';
import type { ExportTheme } from '../theme.js';
import type { TextEdit } from '../analysis/types.js';
import type { Matrix, Region, Subpath } from '../geometry.js';
import type { Rgba } from './color.js';

export const SCHEMA = 'oak-visual/1';

export const PROFILES = ['draft', 'standard', 'presentation', 'strict'] as const;
export type Profile = (typeof PROFILES)[number];

export type Severity = 'critical' | 'high' | 'medium' | 'info';

/** Where a snapshot was taken: one drawing gives a different one for each theme, width and moment. */
export interface Context {
  theme: ExportTheme;
  /** The width of the place where it is seen, in CSS pixels; missing means at its own size. */
  width?: number;
  /** CSS pixels for each unit of the drawing. */
  scale: number;
  scenario?: string;
  timeMs: number;
  /** Which page of a document of pages it is, counted from 0. */
  page?: number;
}

/** How sure a measure is: `estimated` text has the widths of `measure`, and `measured` the ones of a browser. */
export type Confidence = 'verified' | 'measured' | 'estimated';

interface Item {
  /** One of a kind in the snapshot, and the same one while the logic of the file does not change. */
  id: string;
  /** Where the file says it, as a path of its data. */
  path?: readonly (string | number)[];
  box: Box;
  /** Its place in the order of painting: a bigger one is over a smaller one. */
  z: number;
}

export type NodeKind = 'node' | 'frame' | 'shape' | 'part';

/**
 * `frame` holds others and lines go through it; `part` is a piece of a drawing that is not a graph (the bar of a chart, the row of
 * a plan), which stands on others on purpose.
 */
export interface NodeItem extends Item {
  kind: NodeKind;
  /** The name that the file gives it. */
  name: string;
  /** What is painted of its body, before any clip. */
  body: Region;
  /** The frame that holds it, by id. */
  parent?: string;
  opacity: number;
  /** The width of its border. */
  border: number;
  /** Its place was written by hand. */
  isPinned?: boolean;
}

export interface MarkerItem extends Item {
  route: string;
  at: LineEnd;
  region: Region;
  tip: Point;
  /** The way it points to. */
  way: Point;
  /** Half of what it takes across the line. */
  half: number;
  isEstimated?: boolean;
}

/** What the line promises: `ortho` has only right angles, `band` is a filled shape, and `free` promises nothing. */
export type Contract = 'ortho' | 'curved' | 'straight' | 'free' | 'band';

export interface RouteItem extends Item {
  index: number;
  from?: string;
  to?: string;
  contract: Contract;
  /** A person chose its way: nobody changes it without asking. */
  isManual: boolean;
  /** Lines that share a run on purpose. */
  bundle?: string;
  /** The ports it is joined to: the lines of a port open from it, or come together to it. */
  ports?: readonly string[];
  /** The corners of the whole line, from border to border, without its round parts. */
  corners: Point[][];
  cuts: ReadonlyMap<string, { before: number; after: number }>;
  /** The line as it is painted, in straight parts. */
  subpaths: Subpath[];
  width: number;
  color?: Rgba;
  isDashed: boolean;
  markers: MarkerItem[];
  /** The ink of a `band`. */
  region?: Region;
}

export interface TextRun {
  id: string;
  text: string;
  /** Its baseline, from where the letters start to where they end. */
  start: Point;
  end: Point;
  ink: Region;
  box: Box;
  /** The size in units of the drawing, and the ones the screen shows for its height and for its thinnest way. */
  size: number;
  shown: number;
  thinnest: number;
  weight: number;
  family: string;
  color?: Rgba;
  /** The line around the letters, painted under them. */
  halo?: { color: Rgba; width: number };
  opacity: number;
  z: number;
  confidence: Confidence;
  /** The page asked for this family and got another one. */
  isSubstituted?: boolean;
  /** What cuts the letters: they are only seen inside it. */
  clip?: Region;
}

export type LabelRole = 'edge' | 'end' | 'node' | 'frame' | 'legend' | 'loose';

/** The lines of text that go together. */
export interface LabelItem extends Item {
  role: LabelRole;
  /** The route or the node that it names. */
  owner?: string;
  runs: TextRun[];
  /** What it paints under its letters and hides what is below: a plate, or the halo of the letters. */
  mask?: Region;
  /** A person chose its place along the line. */
  isPinned: boolean;
  anchor?: Point;
  /** A line joins it to what it names. */
  hasGuide?: boolean;
  /** The text of the file, when the drawing can show less. */
  whole?: string;
  /** The drawing says the whole text in another place: on it when it is pointed, or in another text. */
  isToldElsewhere?: true;
  /** Where the text must stay. */
  room?: Box;
}

/** Where the colours of a gradient are, to know the one at a point. */
export interface Ramp {
  /** From the drawing to the units of the gradient. */
  matrix: Matrix;
  from: Point;
  /** The end of a straight one; one that is round goes out from `from` up to `radius`. */
  to?: Point;
  radius?: number;
  /** The place of each colour, from 0 to 1. */
  offsets: number[];
}

/** Anything painted, for the rules that look at what is behind. */
export interface PaintItem extends Item {
  owner?: string;
  classes: ReadonlySet<string>;
  region: Region;
  /** `gradient` holds the colours that the paint goes through. */
  fill?: Rgba | { gradient: Rgba[]; /** Missing when it is not known where each colour is. */ ramp?: Ramp };
  /** The fill has a paint that could not be read. */
  isUnread?: boolean;
  stroke?: Rgba;
  strokeWidth: number;
  isDashed: boolean;
  line?: Subpath[];
  /** An icon, or another picture. */
  isIcon?: boolean;
}

export interface Broken {
  id: string;
  path?: readonly (string | number)[];
  what: 'number' | 'negative' | 'viewBox' | 'root' | 'cycle' | 'tangent' | 'flat';
  attribute: string;
  value: string;
}

export interface LegendItem extends Item {
  region: Region;
  required: boolean;
}

export interface Reserve {
  id: string;
  box: Box;
}

export interface Snapshot {
  context: Context;
  type: string;
  /** The viewBox, in units of the drawing like everything else. */
  canvas: Box;
  nodes: NodeItem[];
  routes: RouteItem[];
  labels: LabelItem[];
  paints: PaintItem[];
  broken: Broken[];
  legend?: LegendItem;
  /** The file asked for a legend and the drawing has none. */
  isLegendMissing?: boolean;
  /** The controls that a page puts over the drawing. */
  reserves: Reserve[];
  background: Rgba;
  /** The page shows something of its own under the drawing. */
  isTransparent: boolean;
  /** Selectors of the theme that were not understood. */
  unread: string[];
  confidence: Confidence;
}

/* ---------- Report ---------- */

export type RuleId =
  | 'G01' | 'G02' | 'G03' | 'G04' | 'G05' | 'G06'
  | 'R01' | 'R02' | 'R03' | 'R04' | 'R05' | 'R06' | 'R07' | 'R08' | 'R09' | 'R10' | 'R11' | 'R12'
  | 'T01' | 'T02' | 'T03' | 'T04'
  | 'C01' | 'C02' | 'C03' | 'C04' | 'C05'
  | 'P01' | 'P02' | 'P03' | 'P04' | 'P05'
  | 'M01' | 'M02' | 'M03' | 'M04' | 'M05' | 'M06';

export type Family = 'G' | 'R' | 'T' | 'C' | 'P' | 'M';

/** Every value is what was calculated: only the messages round. One that does not exist is `null`. */
export interface Measurement {
  value: number | null;
  unit: string;
  operator: '>=' | '<=' | '=' | '<' | '>';
  threshold: number | null;
  [detail: string]: number | string | boolean | null | readonly (number | string)[];
}

export interface Evidence {
  /** In units of the drawing. */
  point?: [number, number];
  box?: [x: number, y: number, width: number, height: number];
  /** The run or the shape at fault. */
  line?: [number, number][];
  confidence: Confidence;
}

export interface SourceSpot {
  uri?: string;
  from: number;
  to: number;
  line: number;
  col: number;
  endCol: number;
}

export interface Suggestion {
  kind: string;
  candidate?: string | number | [number, number];
  requiresRecheck: true;
}

export interface Finding {
  /** The same one while the logic of the file does not change. */
  key: string;
  id: RuleId;
  rule: string;
  severity: Severity;
  blocking: boolean;
  /** The elements at fault, by the names of the file. */
  subject: string[];
  paths: (readonly (string | number)[])[];
  context: { theme: string; width: number | null; scenario: string; timeMs: number; page?: number };
  measurement: Measurement;
  source?: SourceSpot;
  evidence: Evidence;
  message: string;
  suggestions: Suggestion[];
  /** The other contexts where the same cause fails, besides the worst one that is told. */
  occurrences: Finding['context'][];
  suppressed?: { reason: string };
  /** It was there when the baseline was made, and it is not worse. */
  isKnown?: true;
}

export interface Counts {
  pass: number;
  fail: number;
  unknown: number;
  suppressed: number;
  na: number;
}

export interface Pending {
  id: RuleId;
  reason: string;
  count: number;
}

export interface Exception {
  rule: RuleId;
  subject: string[];
  reason: string;
  /** The last day it is valid, as `2027-01-31`. */
  until?: string;
}

export type Status = 'pass' | 'fail' | 'incomplete';

export interface Report {
  schema: typeof SCHEMA;
  profile: Profile;
  revision: string;
  status: Status;
  ok: boolean;
  valid: boolean;
  complete: boolean;
  /** From 0 to 100, to compare two versions of the same diagram; `null` when something was left unmeasured. */
  score: number | null;
  scope: { rules: RuleId[]; themes: string[]; widths: (number | null)[]; pages: number };
  coverage: Counts & { ratio: number | null };
  byRule: Partial<Record<RuleId, Counts>>;
  findings: Finding[];
  pending: Pending[];
  metrics: Record<string, number>;
}

/** A change of the text that puts something right, already checked. */
export interface Patch {
  id: string;
  revision: string;
  edits: TextEdit[];
  findings: string[];
}
