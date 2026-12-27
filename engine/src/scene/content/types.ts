import type { DataPlace } from '../../model/data/scenario-rules.js';
import type { Cell, Dataset } from '../../model/data/types.js';
import type { PacketDefinition } from '../../model/scene/data.js';
import type { DrawLang } from '../../model/kinds.js';
import type { CameraView, SceneProperty, SceneValue, TrackPoint } from '../types.js';

/*
 * Content over time. A slot is a part of a piece: `title`, `subtitle`, or the element with `data-slot="<name>"` inside its group.
 * A table, a meter or a chart takes part in a scene in three steps:
 *   1. its still drawing puts its group in `<g data-slot="rows">…</g>`, with the starting data;
 *   2. it gives a `ContentSource`: its piece, that slot, the datasets and metrics that it reads, and `draw`, a pure function
 *      from the state of the data to the SVG that goes inside the group (already escaped, in the units of the drawing);
 *   3. it adds the function that finds its sources in a diagram to `CONTENT_MAKERS` (content/makers.ts).
 * The compiler calls `draw` only when what it reads changes, and every output plays what it gives: nothing else is needed.
 */

export type Content = { text: string; /** Its digits turn from those of this text. */ rollFrom?: string } | { svg: string };

/** `fade` and `flip` take away the one before first; `over` covers it. Without one, it changes at once. */
export type ContentEnter = 'fade' | 'flip' | 'over';

export interface ContentFrame {
  atMs: number;
  content: Content;
  enter?: ContentEnter;
  /** How long it takes to come in, or its digits to turn. */
  overMs?: number;
  /** It is on the way to another one: with less motion it is not seen. */
  isPassing?: true;
  /** When it is seen with less motion: where what goes to it starts. */
  calmAtMs?: number;
}

/** What a slot shows from its first frame on; before it, what is drawn. */
export interface SceneContent {
  piece: number;
  slot: string;
  frames: readonly ContentFrame[];
  /** With less motion the still drawing stays: what these frames tell of does not move then. */
  isStillWhenCalm?: true;
}

export interface SeenRows {
  set: Dataset;
  /** The indexes of the rows that `select` marks; the others fade. Missing when nothing is selected. */
  marked?: readonly number[];
}

export interface RowsTrack {
  data: string;
  /** The first one is at 0. */
  points: readonly { atMs: number; rows: SeenRows; /** What the change takes. */ overMs: number }[];
}
/** One metric of one piece. */
export interface MetricTrack {
  piece: string;
  name: string;
  points: readonly TrackPoint[];
  /** The values that were seen before the round, the last one at the end. */
  history?: readonly number[];
}
export interface SceneData {
  rows: readonly RowsTrack[];
  metrics: readonly MetricTrack[];
}

/** The data at one instant, as a drawing reads it. */
export interface DataState {
  rows: (data: string) => SeenRows | undefined;
  /** Of the piece of the source. */
  metric: (name: string) => number | undefined;
  /** The values that the metric goes between in the round. */
  written: (name: string) => readonly number[];
}

export interface ContentSource {
  /** The id of the piece, as an action names it. */
  piece: string;
  slot: string;
  reads: { data?: readonly string[]; metrics?: readonly string[] };
  draw: (state: DataState) => string;
  isStillWhenCalm?: true;
  /** Part of the way from one state of its rows to another, `share` from 0 to 1; without it a change is another drawing over the one before. */
  between?: (from: DataState, to: DataState, share: number) => string;
  /**
   * For what is more than one drawing after another: all of its frames. `still` is what the drawing has before the round. In the
   * order of the time, and without the frames that do not change anything.
   */
  frames?: (data: SceneData, still: DataState) => readonly ContentFrame[];
}

export interface StartMetric {
  piece: string;
  name: string;
  value: number;
  /** Those that a line shows, and `value` is the last one. */
  history?: readonly number[];
}

export interface StartData {
  /** It writes the numbers: that of the diagram, `es` without one. */
  lang?: DrawLang;
  sets?: ReadonlyMap<string, Dataset>;
  metrics?: readonly StartMetric[];
  sources?: readonly ContentSource[];
  /** An action of the diagram writes over the text of a piece. */
  writes?: true;
}

/** What `data` did last with each field of a packet. */
export interface PacketState {
  packet: PacketDefinition;
  marks: ReadonlyMap<string, 'new' | 'other' | 'gone'>;
}

/** A datum of a case and all that it has been, the last one at the end. */
export interface StartDatum {
  name: string;
  place?: DataPlace;
  values: readonly Cell[];
}

/** What is seen at one instant of a scene, for another one that goes on from there. */
export interface SceneStart {
  looks: readonly { piece: number; property: SceneProperty; value: SceneValue }[];
  sets: ReadonlyMap<string, Dataset>;
  metrics: readonly StartMetric[];
  packets: ReadonlyMap<string, PacketState>;
  /** The data of the case that was playing. */
  data?: readonly StartDatum[];
  contents: readonly { piece: number; slot: string; content: Content }[];
  camera?: CameraView;
}
