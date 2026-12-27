const READY_TIMEOUT_MS = 30_000;

/** The whole address. Next.js gives the ones of its files without the server. */
export const wholeUrl = ({ href }: URL): URL => new URL(href, typeof location === 'undefined' ? 'file:///' : location.href);

/** Waits until the worker says it is ready; a file that is missing, blocked or broken rejects. */
function ready(worker: Worker): Promise<Worker> {
  return new Promise((resolve, reject) => {
    const done = (error?: Error): void => {
      clearTimeout(timer);
      worker.onmessage = null;
      worker.onerror = null;
      if (!error) return resolve(worker);
      worker.terminate();
      reject(error);
    };
    const timer = setTimeout(() => done(new Error('The worker did not answer.')), READY_TIMEOUT_MS);
    worker.onmessage = () => done();
    worker.onerror = (event) => {
      event.preventDefault();
      done(new Error('The worker did not start.'));
    };
  });
}

/** A page may not start a worker from another origin (a CDN), but it may start one of its own that imports that file. */
async function borrowed(url: URL, name: string): Promise<Worker> {
  const own = URL.createObjectURL(new Blob([`import ${JSON.stringify(url.href)};`], { type: 'text/javascript' }));
  try {
    return await ready(new Worker(own, { type: 'module', name }));
  } finally {
    URL.revokeObjectURL(own);
  }
}

/** Starts a module worker. Rejects where that is not possible: no workers, a strict content policy, a file that did not load. */
export async function startWorker(file: URL, name: string): Promise<Worker> {
  if (typeof Worker === 'undefined') throw new Error('There are no workers here.');
  const url = wholeUrl(file);
  const isOwn = url.protocol === 'blob:' || url.origin === location.origin;
  return isOwn ? ready(new Worker(url, { type: 'module', name })) : borrowed(url, name);
}
