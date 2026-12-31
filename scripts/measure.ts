import { readFileSync } from 'node:fs';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { DIST } from '../build/bundle.ts';
import { hasPlaywright, openChrome } from '../build/chrome.ts';
import { ROOT } from '../build/engine.ts';
import { lint } from '../engine/src/visual-lint/lint.ts';
import { engineExamples } from '../test/engine-examples.ts';
import { medianOf, timings, type NamedText, type Timings } from './timings.ts';

const OUT = join(ROOT, 'docs-data/measurements.json');
const BIG = 200;
const ICON = /^icons\/\d+\.js$/;

interface Size {
  bytes: number;
  gzip: number;
}

const sizeOf = (code: Buffer): Size => ({ bytes: code.length, gzip: gzipSync(code, { level: 9 }).length });
const added = (sizes: readonly Size[]): Size => sizes.reduce((a, b) => ({ bytes: a.bytes + b.bytes, gzip: a.gzip + b.gzip }), { bytes: 0, gzip: 0 });

async function measureSizes(): Promise<{ files: Record<string, Size>; icons: { files: number; all: Size; largest: Size } }> {
  const names = (await readdir(DIST, { recursive: true })).map((name) => name.replaceAll('\\', '/')).filter((name) => /\.(?:js|wasm)$/.test(name));
  const sizes = new Map(names.sort().map((name) => [name, sizeOf(readFileSync(join(DIST, name)))]));
  const icons = [...sizes].filter(([name]) => ICON.test(name)).map(([, size]) => size);
  return {
    files: Object.fromEntries([...sizes].filter(([name]) => !ICON.test(name))),
    icons: { files: icons.length, all: added(icons), largest: icons.reduce((a, b) => (b.bytes > a.bytes ? b : a)) },
  };
}

/** A chain with branches, to see how the time grows. */
function bigFlow(): string {
  const nodes = Array.from({ length: BIG }, (_, n) => `n${n} "Step ${n}"`);
  const edges = Array.from({ length: BIG - 1 }, (_, n) => `n${Math.floor(n / 2)} -> n${n + 1}`);
  return ['flow down', ...nodes, ...edges].join('\n');
}

async function measureChrome(texts: readonly NamedText[]): Promise<({ version: string } & Record<string, unknown>) | undefined> {
  if (!hasPlaywright) return undefined;
  const page = `<!doctype html><link rel="icon" href="data:,"><script type="module">
import { timings } from './timings.js';
timings(() => import('./dist/index.js'), ${JSON.stringify(texts).replaceAll('<', '\\u003c')}).then((times) => (window.times = times), (error) => (window.times = { error: String(error) }));
</script>`;
  const chrome = await openChrome({ '/': page, '/timings.js': stripTypeScriptTypes(readFileSync(new URL('./timings.ts', import.meta.url), 'utf8')) });
  try {
    const tab = await chrome.browser.newPage();
    await tab.goto(`${chrome.origin}/`);
    const times = await (await tab.waitForFunction('window.times')).jsonValue();
    return { version: chrome.browser.version(), ...(typeof times === 'object' ? times : {}) };
  } finally {
    await chrome.close();
  }
}

/** Median time to draw each text and to say what is wrong in it. Only here: the review is not in the player that a page loads. */
async function lintTimes(texts: readonly NamedText[]): Promise<Record<string, number>> {
  const times: Record<string, number> = {};
  for (const [name, text] of texts) times[name] = await medianOf(() => lint(text));
  return times;
}

const load = (): Promise<typeof import('../dist/index.js')> => import('../dist/index.js');
const texts: NamedText[] = [...engineExamples((await load()).stringify), [`flow of ${BIG} nodes`, bigFlow()]];

const sizes = await measureSizes();
const node: { version: string; lintMs: Record<string, number> } & Timings = { version: process.version, ...(await timings(load, texts)), lintMs: await lintTimes(texts) };
const chrome = await measureChrome(texts);

await mkdir(join(ROOT, 'docs-data'), { recursive: true });
await writeFile(OUT, `${JSON.stringify({ measuredOn: { date: new Date().toLocaleDateString('sv'), cpu: cpus()[0]?.model.trim(), system: process.platform }, sizes, node, chrome }, null, 2)}\n`);
console.log(OUT);
if (!chrome) console.log('Chrome was not measured: playwright is not installed in the engine.');
process.exit();
