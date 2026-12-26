/**
 * A worker thread that runs ELK layouts, so a big graph does not stall the server's main thread.
 * From src/ Node reads this file without a loader: what it imports needs its real extension.
 */
import { parentPort } from 'node:worker_threads';
import type { ElkNode } from '@openedges/elk-layout';
import { loadElk } from './elk-engine.ts';
import { orderWith } from './rust-elk.ts';

export interface ElkJob {
  id: number;
  graph: ElkNode;
}

/** The error travels as an Error, which keeps the RangeError class of a stack overflow. */
export type ElkAnswer = { id: number; out: ElkNode } | { id: number; error: Error };

const elk = loadElk();
const port = parentPort;

function answer({ id, graph }: ElkJob): ElkAnswer {
  try {
    return { id, out: orderWith(elk, graph) };
  } catch (err) {
    return { id, error: err instanceof Error ? err : new Error(String(err)) };
  }
}

port?.on('message', (job: ElkJob) => port.postMessage(answer(job)));
