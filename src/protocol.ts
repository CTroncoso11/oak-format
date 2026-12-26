import type { IconShard } from '@engine/model/icons/shards';
import type { ElkNode } from '@openedges/elk-layout';
import type { OakLang, OakMotion, OakProblem, RenderOptions, RenderResult } from './types.ts';

export const DRAW_WORKER = 'oak-draw';
export const LAYOUT_WORKER = 'oak-layout';

/** `preset` is missing when the file decides how it moves. */
export interface Motion {
  preset?: OakMotion;
}

export interface DrawJob extends Pick<RenderOptions, 'theme' | 'background' | 'page'> {
  kind: 'draw';
  text: string;
  lang: OakLang;
  motion?: Motion;
}

export interface CheckJob {
  kind: 'check';
  text: string;
  lang: OakLang;
}

export type Job = DrawJob | CheckJob;

export interface Drawing extends RenderResult {
  title: string;
  /** The title block and the legend, which are not part of the SVG. */
  header: string;
  legend: string;
  /** The styles of the whole sheet, and the classes that apply its theme. */
  css: string;
  classes: string[];
  /** The file says how to animate it. */
  animates: boolean;
}

/** `problems` are the reasons why there is no drawing; a check without problems gives an empty list. */
export type Answer = { drawing: Drawing } | { problems: OakProblem[] };

/** What drawing needs and does not carry with it: both parts are big and most diagrams do not use them. */
export interface Supply {
  icons(shard: number): Promise<IconShard>;
  layout(graph: ElkNode): Promise<ElkNode>;
}

export type Need = { need: 'icons'; shard: number } | { need: 'layout'; graph: ElkNode };

export type ToDraw =
  | { type: 'job'; id: number; job: Job }
  | { type: 'icons'; id: number; shard: IconShard }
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
