import type { IconShard } from '@engine/model/icons/shards';
import type { Body, TapHint } from '@engine/model/data/types';
import type { PlayedTimeline } from '@engine/motion/types';
import type { CaseResult, PlayableCase } from '@engine/player/programs';
import type { SceneStart } from '@engine/scene/index';
import type { PageTurn } from '@engine/scene/page-turn';
import type { ElkNode } from '@openedges/elk-layout';
import type { OakLang, OakMotion, OakProblem, RenderOptions, RenderResult } from './types.ts';

export const DRAW_WORKER = 'oak-draw';
export const LAYOUT_WORKER = 'oak-layout';

/** `preset` is missing when the file decides how it moves. */
export interface Motion {
  preset?: OakMotion;
}

/** What is on the screen when a tap starts: the end of another tap, or an instant of a scenario or of the animation. */
export type Seen = { start: SceneStart } | { scenario: string; ms: number } | { motion: Motion; ms: number };

/** What a person asks a file to do. */
export type Program = { scenario: string } | { tap: string; after?: Seen };

/** What is shown of a text: the still drawing when it is empty. */
export interface Scenery {
  motion?: Motion;
  /** It wins over `motion`. */
  program?: Program;
  /** The number of a moment of a heat map. Without it, the last one. */
  moment?: number;
}

export interface DrawJob extends Pick<RenderOptions, 'theme' | 'background' | 'page'>, Scenery {
  kind: 'draw';
  text: string;
  lang: OakLang;
}

export interface CheckJob {
  kind: 'check';
  text: string;
  lang: OakLang;
}

export type Job = DrawJob | CheckJob;

/** What a person can do in a drawing. */
export interface Playable {
  taps: { id: string; hint?: TapHint }[];
  /** Their steps stay in the drawing side. */
  scenarios: PlayableCase[];
  moments?: { column: string; names: string[] };
}

/** What a drawing plays, for who follows it. */
export interface Round {
  timeline: PlayedTimeline;
  result?: CaseResult;
  /** How a tap leaves the drawing. */
  end?: SceneStart;
}

export interface Bodies {
  byName: Record<string, Body>;
  /** The body of each row of endpoints that has one. */
  rows: Record<string, string>;
}

export interface Drawing extends RenderResult {
  title: string;
  /** The id of its page, and how another page of the file takes its place. */
  page: string;
  turn?: PageTurn;
  /** The title block and the legend, which are not part of the SVG. */
  header: string;
  legend: string;
  /** The styles of the whole sheet, and the classes that apply its theme. */
  css: string;
  classes: string[];
  /** Some icons did not come, so it is worth drawing it again later. */
  hasStandIns?: boolean;
  /** The file says how to animate it. */
  animates: boolean;
  play?: Playable;
  round?: Round;
  bodies?: Bodies;
}

/** `problems` are the reasons why there is no drawing; a check without problems gives an empty list. */
export type Answer = { drawing: Drawing } | { problems: OakProblem[] };

/** What drawing needs and does not carry with it: both parts are big and most diagrams do not use them. */
export interface Supply {
  /** Undefined where a drawing may go on without them. */
  icons(shard: number): Promise<IconShard | undefined>;
  layout(graph: ElkNode): Promise<ElkNode>;
}

export type Need = { need: 'icons'; shard: number } | { need: 'layout'; graph: ElkNode };

export type ToDraw =
  | { type: 'job'; id: number; job: Job }
  | { type: 'icons'; id: number; shard: IconShard | undefined }
  | { type: 'layout'; id: number; graph: ElkNode }
  | { type: 'failed'; need: Need['need']; id: number; message: string };

export type FromDraw =
  | { type: 'ready' }
  | { type: 'need'; id: number; need: Need }
  | { type: 'answer'; id: number; answer: Answer }
  | { type: 'failed'; id: number; message: string };

export interface ToLayout {
  id: number;
  /** Address of `elk.wasm`: a bundler can move it away from the file of the worker, and only the page knows where. */
  wasm: string;
  graph: ElkNode;
}

export type FromLayout = { type: 'ready' } | { type: 'answer'; id: number; graph: ElkNode } | { type: 'failed'; id: number; message: string };

interface WorkerScope<In, Out> {
  name: string;
  onmessage: ((event: MessageEvent<In>) => void) | null;
  postMessage(message: Out): void;
}

const inWorker = <In, Out>(scope: object, name: string): scope is WorkerScope<In, Out> => typeof document === 'undefined' && 'name' in scope && scope.name === name;

/** The global scope of a worker started with this name; undefined on a page, on a server and in any other worker. */
export const workerScope = <In, Out>(name: string): WorkerScope<In, Out> | undefined => {
  const scope: object = globalThis;
  return inWorker<In, Out>(scope, name) ? scope : undefined;
};

/** The message of the error of a file that did not load. It crosses the workers, so each side knows it by its text. */
export const NOT_LOADED = 'oak-format: a file of the package did not load';

export const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));
