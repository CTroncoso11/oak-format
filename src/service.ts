import type { ElkNode } from '@openedges/elk-layout';
import { OakError } from './errors.ts';
import { parts } from './parts-module.ts';
import { Pending } from './pending.ts';
import { DRAW_WORKER, LAYOUT_WORKER, NOT_LOADED, messageOf, type Answer, type DrawJob, type Drawing, type FromDraw, type FromLayout, type Job, type Need, type Scenery, type Supply, type ToDraw, type ToLayout } from './protocol.ts';
import { TEXTS, langOf } from './texts.ts';
import type { RenderOptions } from './types.ts';
import { startWorker, wholeUrl } from './workers.ts';

const JOB_TIMEOUT_MS = 60_000;
const CACHE_SIZE = 60;

/** Something that does its work here or in a worker; `stop` ends a worker, also in the middle of its work. */
interface Engine<In, Out> {
  run(input: In): Promise<Out>;
  stop(reason: Error): void;
}

const notLoaded = (): never => {
  throw new Error(NOT_LOADED);
};

const stopNothing = (): void => undefined;

class Stopped extends Error {}

function remoteLayout(worker: Worker, wasm: string, broken: () => void): Engine<ElkNode, ElkNode> {
  const layouts = new Pending<ElkNode>();
  const post = (message: ToLayout): void => worker.postMessage(message);
  worker.onmessage = ({ data }: MessageEvent<FromLayout>) => {
    if (data.type === 'answer') layouts.settle(data.id, data.graph);
    if (data.type === 'failed') layouts.fail(data.id, new Error(data.message));
  };
  const stop = (reason: Error): void => {
    worker.terminate();
    layouts.failAll(reason);
  };
  worker.onerror = () => {
    stop(new Stopped());
    broken();
  };
  return { run: (graph) => layouts.open((id) => post({ id, wasm, graph })), stop };
}

function remoteDraw(worker: Worker, broken: () => void): Engine<Job, Answer> {
  const answers = new Pending<Answer>();
  const post = (message: ToDraw): void => worker.postMessage(message);
  const give = (need: Need, id: number): Promise<void> =>
    need.need === 'icons'
      ? supply.icons(need.shard).then((shard) => post({ type: 'icons', id, shard }))
      : supply.layout(need.graph).then((graph) => post({ type: 'layout', id, graph }));
  worker.onmessage = ({ data }: MessageEvent<FromDraw>) => {
    if (data.type === 'answer') answers.settle(data.id, data.answer);
    if (data.type === 'failed') answers.fail(data.id, new Error(data.message));
    if (data.type === 'need') {
      const { id, need } = data;
      give(need, id).catch((error: unknown) => post({ type: 'failed', need: need.need, id, message: messageOf(error) }));
    }
  };
  const stop = (reason: Error): void => {
    worker.terminate();
    answers.failAll(reason);
  };
  worker.onerror = () => {
    stop(new Stopped());
    broken();
  };
  return { run: (job) => answers.open((id) => post({ type: 'job', id, job })), stop };
}

/** An engine that starts on first use and again after `forget`. */
interface Slot<In, Out> {
  current?: Promise<Engine<In, Out>>;
  /** `broken` is for an engine that fails by itself. */
  start(broken: () => void): Promise<Engine<In, Out>>;
}

async function newLayout(broken: () => void): Promise<Engine<ElkNode, ElkNode>> {
  const wasm = wholeUrl(await parts.wasmUrl()).href;
  const worker = await startWorker(await parts.layoutUrl(), LAYOUT_WORKER).catch(() => undefined);
  if (worker) return remoteLayout(worker, wasm, broken);
  const { layout } = await parts.layout().catch(notLoaded);
  return { run: (graph) => layout(graph, wasm), stop: stopNothing };
}

let isLoadingLayout = false;

const layoutEngine: Slot<ElkNode, ElkNode> = {
  start: async (broken) => {
    isLoadingLayout = true;
    try {
      const engine = await newLayout(broken);
      const load = engine.run({ id: 'empty' });
      await load.catch(engine.stop);
      await load;
      return engine;
    } finally {
      isLoadingLayout = false;
    }
  },
};

const drawEngine: Slot<Job, Answer> = {
  start: async (broken) => {
    const worker = await startWorker(await parts.drawUrl(), DRAW_WORKER).catch(() => undefined);
    return worker ? remoteDraw(worker, broken) : { run: (await parts.draw().catch(notLoaded)).createDrawer(supply), stop: stopNothing };
  },
};

const supply: Supply = {
  icons: (shard) => parts.icons(shard).catch(notLoaded),
  layout: async (graph) => (await engineOf(layoutEngine)).run(graph),
};

function engineOf<In, Out>(slot: Slot<In, Out>): Promise<Engine<In, Out>> {
  if (!slot.current) {
    // An engine that was already put aside can still fail, and the one in its place is good.
    const leave = (): void => {
      if (slot.current === starting) delete slot.current;
    };
    const starting = slot.start(leave);
    slot.current = starting;
    starting.catch(leave);
  }
  return slot.current;
}

function forget<In, Out>(slot: Slot<In, Out>, reason: Error): void {
  const current = slot.current;
  delete slot.current;
  current?.then((engine) => engine.stop(reason), stopNothing);
}

/** What is being drawn fails; the next drawing starts the engines again. */
export function stopEngines(): void {
  forget(drawEngine, new Stopped());
  forget(layoutEngine, new Stopped());
}

class TooLong extends Error {}

/** The layout engine is a big file: on a slow connection, the time that it takes to arrive is not time of the drawing. */
async function work(job: Job): Promise<Answer> {
  const engine = await engineOf(drawEngine);
  const startLimit = (): ReturnType<typeof setTimeout> =>
    setTimeout(() => {
      if (isLoadingLayout) {
        timer = startLimit();
        return;
      }
      forget(drawEngine, new TooLong());
      forget(layoutEngine, new TooLong());
    }, JOB_TIMEOUT_MS);
  let timer = startLimit();
  try {
    return await engine.run(job);
  } finally {
    clearTimeout(timer);
  }
}

let last: Promise<unknown> = Promise.resolve();

/** One job at a time, so that the time limit counts only the work of that job. */
export function enqueue(job: Job): Promise<Answer> {
  const answer = last.then(() => work(job));
  last = answer.catch(() => undefined);
  return answer.catch((error: unknown) => {
    const texts = TEXTS[job.lang];
    if (error instanceof TooLong) throw new OakError([], texts.tooLong);
    if (error instanceof Stopped) throw new OakError([], texts.stopped);
    const message = messageOf(error);
    throw new OakError([], message === NOT_LOADED ? texts.notLoaded : `${texts.failed}: ${message}`);
  });
}

const cache = new Map<string, Promise<Drawing>>();

async function drawJob(job: DrawJob): Promise<Drawing> {
  const answer = await enqueue(job);
  if ('problems' in answer) throw new OakError(answer.problems);
  return answer.drawing;
}

/** What is on the screen when a tap starts is not text, so it is no part of a key. */
const startsFromSeen = ({ program }: Scenery): boolean => program !== undefined && 'tap' in program && program.after !== undefined;

/** The drawing of a text. The same text with the same options is drawn once. */
export function draw(text: string, options: RenderOptions, scenery: Scenery): Promise<Drawing> {
  const { theme, background, page } = options;
  const job: DrawJob = { kind: 'draw', text: String(text), lang: langOf(options.lang), theme, background, page, ...scenery };
  if (startsFromSeen(scenery)) return drawJob(job);
  const key = JSON.stringify(job);
  const drawing = cache.get(key) ?? drawJob(job);
  cache.delete(key);
  cache.set(key, drawing);
  const drop = (): void => {
    if (cache.get(key) === drawing) cache.delete(key);
  };
  drawing.then(
    ({ hasStandIns }) => hasStandIns && drop(),
    (error: unknown) => !(error instanceof OakError && error.errors.length > 0) && drop(),
  );
  const oldest = cache.size > CACHE_SIZE ? cache.keys().next().value : undefined;
  if (oldest !== undefined) cache.delete(oldest);
  return drawing;
}
