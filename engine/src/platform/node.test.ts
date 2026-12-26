import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { serverTexts } from '../i18n/server.js';

const SRC = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(SRC, '..', '..');

interface Seen {
  icons: boolean;
  elk: boolean;
  /** Native code: a compiled addon that Node opened, or one that somebody asked for. */
  native: string[];
}

const NOTHING: Seen = { icons: false, elk: false, native: [] };

const entry = (file: string): string => JSON.stringify(pathToFileURL(join(SRC, file)).href);

/** Runs a script in a Node of its own and reads the JSON of its last line. The worker threads import `first` too. */
function run<T>(script: string, first: string[] = []): T {
  const out = execFileSync(process.execPath, [...['tsx', ...first].flatMap((module) => ['--import', module]), '-e', script], { cwd: ROOT, encoding: 'utf8' });
  return JSON.parse(out.trim().split('\n').at(-1) ?? '') as T;
}

const loadAndUse = (): { afterImport: Seen; afterIcons: Seen; afterElk: Seen } =>
  run(`
import { registerHooks } from 'node:module';
const seen = ${JSON.stringify(NOTHING)};
const open = process.dlopen;
process.dlopen = (module, file, ...rest) => {
  seen.native.push(file);
  return open(module, file, ...rest);
};
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'simple-icons' || specifier.startsWith('simple-icons/')) seen.icons = true;
    if (specifier.startsWith('@openedges/elk-layout/')) seen.elk = true;
    if (specifier.startsWith('@openedges/elk-layout-') || specifier.endsWith('.node')) seen.native.push(specifier);
    return nextResolve(specifier, context);
  },
});
const now = () => structuredClone(seen);
const { platform } = await import(${entry('node.ts')});
const afterImport = now();
platform.icons.resolve('si:nestjs');
const afterIcons = now();
await platform.elk({ id: 'root', children: [] });
const afterElk = now();
console.log(JSON.stringify({ afterImport, afterIcons, afterElk }));
`);

const WITHOUT_ELK = `data:text/javascript,${encodeURIComponent(`
import { registerHooks } from 'node:module';
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@openedges/')) throw new Error('no elk here\\nRequire stack');
    return nextResolve(specifier, context);
  },
});
`)}`;

describe('Node platform', () => {
  it('loads ELK and simple-icons on first use, not on import, and no native code', () => {
    const seen = loadAndUse();
    expect(seen.afterImport).toEqual(NOTHING);
    expect(seen.afterIcons).toEqual({ ...NOTHING, icons: true });
    expect(seen.afterElk).toEqual({ ...NOTHING, icons: true, elk: true });
  }, 20_000);

  it('says in clear words that ELK cannot load, on both threads', () => {
    const errors = run<string[]>(
      `
const { nodeElk, useLayoutWorker } = await import(${entry('node-elk.ts')});
const failure = () => nodeElk({ id: 'root' }).then(() => 'it drew', (err) => err.message);
const errors = [await failure()];
const release = useLayoutWorker();
errors.push(await failure());
release();
console.log(JSON.stringify(errors));
`,
      [WITHOUT_ELK],
    );
    const clear = serverTexts().render.layoutBroken('no elk here');
    expect(errors).toEqual([clear, clear]);
  }, 20_000);
});
