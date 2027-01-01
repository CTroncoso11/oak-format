import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(SRC, '..', '..');

interface Seen {
  icons: boolean;
  /** Native code: a compiled addon that Node opened, or one that somebody asked for. */
  native: string[];
}

const NOTHING: Seen = { icons: false, native: [] };

const entry = (file: string): string => JSON.stringify(pathToFileURL(join(SRC, file)).href);

/** Runs a script in a Node of its own and reads the JSON of its last line. The worker threads import `first` too. */
function run<T>(script: string, first: string[] = []): T {
  const out = execFileSync(process.execPath, [...['tsx', ...first].flatMap((module) => ['--import', module]), '-e', script], { cwd: ROOT, encoding: 'utf8' });
  return JSON.parse(out.trim().split('\n').at(-1) ?? '') as T;
}

const loadAndUse = (): { afterImport: Seen; afterIcons: Seen } =>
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
    if (specifier.endsWith('.node')) seen.native.push(specifier);
    return nextResolve(specifier, context);
  },
});
const now = () => structuredClone(seen);
const { platform } = await import(${entry('node.ts')});
const afterImport = now();
platform.icons.resolve('si:nestjs');
const afterIcons = now();
console.log(JSON.stringify({ afterImport, afterIcons }));
`);

describe('Node platform', () => {
  it('loads simple-icons on first use, not on import, and no native code', () => {
    const seen = loadAndUse();
    expect(seen.afterImport).toEqual(NOTHING);
    expect(seen.afterIcons).toEqual({ ...NOTHING, icons: true });
  }, 20_000);
});
