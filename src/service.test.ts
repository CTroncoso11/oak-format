import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { DRAW_WORKER, type ToDraw } from './protocol.ts';
import { enqueue, stopEngines } from './service.ts';

vi.mock('./parts-module.ts', () => ({ parts: { drawUrl: async () => new URL('blob:draw') } }));

/** A worker that starts at once and answers when the test says so. */
class StubWorker {
  static made: StubWorker[] = [];
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: { preventDefault: () => void }) => void) | null = null;
  jobs: number[] = [];
  isEnded = false;

  constructor(_url: URL, { name }: { name: string }) {
    expect(name).toBe(DRAW_WORKER);
    StubWorker.made.push(this);
    queueMicrotask(() => this.onmessage?.({ data: { type: 'ready' } }));
  }

  postMessage(message: ToDraw): void {
    if (message.type === 'job') this.jobs.push(message.id);
  }

  terminate(): void {
    this.isEnded = true;
  }

  answer(): void {
    this.onmessage?.({ data: { type: 'answer', id: this.jobs.at(-1), answer: { problems: [] } } });
  }

  break(): void {
    this.onerror?.({ preventDefault: () => undefined });
  }
}

const job = { kind: 'check', text: 'flow', lang: 'en' } as const;
const worker = async (index: number): Promise<StubWorker> =>
  vi.waitFor(() => {
    const made = StubWorker.made[index];
    if (!made || made.jobs.length === 0) throw new Error('It has no job yet.');
    return made;
  });

beforeEach(() => {
  StubWorker.made = [];
  vi.stubGlobal('Worker', StubWorker);
});

afterEach(() => {
  stopEngines();
  vi.unstubAllGlobals();
});

test('a worker that was put aside and fails late does not stop the one in its place', async () => {
  const first = enqueue(job).catch((error: unknown) => error);
  const old = await worker(0);
  stopEngines();
  await first;

  const second = enqueue(job);
  const current = await worker(1);
  old.break();
  await Promise.resolve();
  expect(current.isEnded).toBe(false);
  current.answer();
  await expect(second).resolves.toEqual({ problems: [] });
});

test('the worker in use that fails ends its job, and the next one starts another', async () => {
  const first = enqueue(job).catch((error: unknown) => error);
  const broken = await worker(0);
  broken.break();
  expect(await first).toBeInstanceOf(Error);
  expect(broken.isEnded).toBe(true);

  const second = enqueue(job);
  (await worker(1)).answer();
  await expect(second).resolves.toEqual({ problems: [] });
});
