import type * as Oak from '../dist/index.js';

type Api = Pick<typeof Oak, 'parse' | 'render'>;
export type NamedText = readonly [name: string, text: string];

export interface Timings {
  /** The first drawing: it includes loading the renderer, the layout engine and the icons it uses. */
  firstMs: number;
  /** The same text again, from the cache. */
  repeatedMs: number;
  /** Median time of each text once all is loaded, with the search for its places. */
  renderMs: Record<string, number>;
  /** Median time to read the largest text, in the page. */
  parseLargestMs: number;
  /** All the texts asked for at the same time. */
  allTogetherMs: number;
}

const RUNS = 7;

const rounded = (ms: number): number => Math.round(ms * 100) / 100;

async function timeOf(work: () => unknown): Promise<number> {
  const start = performance.now();
  await work();
  return performance.now() - start;
}

export async function medianOf(work: (run: number) => unknown, before: () => unknown = () => undefined): Promise<number> {
  const times: number[] = [];
  for (let run = 0; run < RUNS; run++) {
    await before();
    times.push(await timeOf(() => work(run)));
  }
  return rounded(times.sort((a, b) => a - b)[RUNS >> 1] ?? 0);
}

/** A comment at the end makes a text new for the cache and draws the same. */
const renewed = (text: string, mark: string): string => `${text}\n# ${mark}\n`;

/** The engine keeps the places of the last 24 graphs. As many small ones take their place, so that the next drawing finds its places again. */
const SMALL_GRAPHS = Array.from({ length: 24 }, (_, extra) => ['flow', ...Array.from({ length: extra + 1 }, (_, n) => `n${n}`)].join('\n'));

/** Runs the same in Node and in a page. */
export async function timings(load: () => Promise<Api>, texts: readonly NamedText[]): Promise<Timings> {
  const first = texts[0]?.[1] ?? '';
  const largest = texts.map(([, text]) => text).reduce((a, b) => (b.length > a.length ? b : a));
  const firstMs = rounded(await timeOf(async () => (await load()).render(first)));
  const { parse, render } = await load();
  let flushes = 0;
  const forgetPlaces = async (): Promise<void> => {
    flushes++;
    for (const text of SMALL_GRAPHS) await render(renewed(text, `flush ${flushes}`));
  };
  const repeatedMs = await medianOf(() => render(first));
  const renderMs: Record<string, number> = {};
  for (const [name, text] of texts) {
    await render(text);
    renderMs[name] = await medianOf((run) => render(renewed(text, `run ${run}`)), forgetPlaces);
  }
  const parseLargestMs = await medianOf(() => parse(largest));
  const allTogetherMs = await medianOf((run) => Promise.all(texts.map(([, text]) => render(renewed(text, `together ${run}`)))), forgetPlaces);
  return { firstMs, repeatedMs, renderMs, parseLargestMs, allTogetherMs };
}
