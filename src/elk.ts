import { orderWith } from '@engine/platform/rust-elk';
import type { ElkNode } from '@openedges/elk-layout';
import { rust, start, whenReady } from 'virtual:oak-elk';
import { LAYOUT_WORKER, NOT_LOADED, messageOf, workerScope, type FromLayout, type ToLayout } from './protocol.ts';

const DOWNLOAD_TIMEOUT_MS = 300_000;

/** Node cannot fetch a file of its disk, and a bundler for servers loses it. There the same bytes come as code. */
async function wasmAt(url: string): Promise<Response | BufferSource> {
  const zlib = globalThis.process?.getBuiltinModule?.('node:zlib');
  if (zlib && !url.startsWith('blob:')) return zlib.brotliDecompressSync(Buffer.from((await import('./elk-node.js')).default, 'base64'));
  const response = await fetch(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response;
}

let started: Promise<unknown> | undefined;

/** Loads the WebAssembly the first time, and again if it failed: a file that is missing or that is another thing, or a page that does not allow it. */
function ready(url: string): Promise<unknown> {
  started ??= wasmAt(url)
    .then((file) => start({ module_or_path: file }))
    .catch(() => {
      started = undefined;
      throw new Error(NOT_LOADED);
    });
  return started;
}

/** `wasm` is the address of `elk.wasm`. */
export async function layout(graph: ElkNode, wasm: string): Promise<ElkNode> {
  await ready(wasm);
  return whenReady(rust, (engine) => orderWith(engine, graph));
}

const scope = workerScope<ToLayout, FromLayout>(LAYOUT_WORKER);
if (scope) {
  scope.onmessage = ({ data: { id, wasm, graph } }) => {
    layout(graph, wasm).then(
      (placed) => scope.postMessage({ type: 'answer', id, graph: placed }),
      (error: unknown) => scope.postMessage({ type: 'failed', id, message: messageOf(error) }),
    );
  };
  scope.postMessage({ type: 'ready' });
}
