import { Worker } from 'node:worker_threads';
import type { ElkNode } from '@openedges/elk-layout';
import { serverTexts } from '../i18n/server.js';
import { loadElk } from './elk-engine.js';
import type { ElkAnswer, ElkJob } from './elk-worker.js';
import { hasStopped, orderWith, type RustElk } from './rust-elk.js';

/** Says what does not work: the reason alone ("Cannot find module...") tells a person nothing. Its first line is enough. */
function engineFailure(cause: unknown): Error {
  const [reason = ''] = (cause instanceof Error ? cause.message : String(cause)).split('\n');
  return new Error(serverTexts().render.layoutBroken(reason), { cause });
}

let mainElk: RustElk | undefined;

/** ELK on the main thread, loaded on first use so importing the platform does not read its WebAssembly. */
function elk(): RustElk {
  try {
    return (mainElk ??= loadElk());
  } catch (err) {
    throw engineFailure(err);
  }
}

/** ELK in a worker thread, started on first use; idle, it does not keep the process alive. */
class ElkWorker {
  private worker: Worker | undefined;
  private next = 0;
  private readonly pending = new Map<number, { ok: (out: ElkNode) => void; fail: (err: Error) => void }>();

  layout(graph: ElkNode): Promise<ElkNode> {
    const worker = this.start();
    const id = this.next++;
    return new Promise((ok, fail) => {
      this.pending.set(id, { ok, fail });
      worker.ref();
      worker.postMessage({ id, graph } satisfies ElkJob);
    });
  }

  stop(): void {
    void this.worker?.terminate();
    this.worker = undefined;
    this.failAll(new Error(serverTexts().render.layoutStopped));
  }

  private start(): Worker {
    if (this.worker) return this.worker;
    const file = new URL(import.meta.url.endsWith('.ts') ? './elk-worker.ts' : './elk-worker.js', import.meta.url);
    const worker = new Worker(file);
    worker.unref();
    worker.on('message', (answer: ElkAnswer) => {
      const job = this.pending.get(answer.id);
      this.pending.delete(answer.id);
      if (this.pending.size === 0) worker.unref();
      if (!job) return;
      if ('out' in answer) job.ok(answer.out);
      else job.fail(answer.error);
    });
    worker.on('error', (err: unknown) => {
      this.worker = undefined;
      this.failAll(engineFailure(err));
    });
    this.worker = worker;
    return worker;
  }

  private failAll(err: Error): void {
    for (const job of this.pending.values()) job.fail(err);
    this.pending.clear();
  }
}

const elkWorker = new ElkWorker();
let workerUsers = 0;

/**
 * Runs ELK in a worker thread until the returned function is called (one call per use): a server that must keep
 * answering (saves, events, presence) while a big diagram is ordered calls it once at start.
 */
export function useLayoutWorker(): () => void {
  workerUsers++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--workerUsers === 0) elkWorker.stop();
  };
}

/** ELK on the main thread, or in the worker while a server keeps it alive. */
export async function nodeElk(graph: ElkNode): Promise<ElkNode> {
  try {
    return await (workerUsers > 0 ? elkWorker.layout(graph) : orderWith(elk(), graph));
  } catch (err) {
    throw hasStopped(err) ? new Error(serverTexts().render.layoutStopped, { cause: err }) : err;
  }
}
