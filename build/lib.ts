import { cp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { ENGINE, ROOT } from './engine.ts';
import { tsc } from './tsc.ts';

export const LIB = join(ROOT, 'lib');
export const LIB_SETTINGS = 'tsconfig.lib.json';

/** What the engine reads by its path, and the licences of other people's work. They keep their places beside `src`. */
export const LIB_FILES = ['assets', 'notices', 'examples', 'THIRD_PARTY.md'];

export async function copyLibFiles(lib: string): Promise<void> {
  await Promise.all(LIB_FILES.map((path) => cp(join(ENGINE, path), join(lib, path), { recursive: true })));
}

/** Writes in `lib` the engine as one module per file, for the editor of Oak: `oak-format/engine/*`. */
export async function buildLib(): Promise<void> {
  await rm(LIB, { recursive: true, force: true });
  if (tsc(LIB_SETTINGS) !== 0) throw new Error('TypeScript did not build the engine.');
  await copyLibFiles(LIB);
}
