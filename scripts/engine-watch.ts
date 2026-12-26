/**
 * Keeps the engine that other projects have installed equal to `engine/`, at each change:
 * `npm run engine:watch -- ../open-arch-kit ../open-arch-kit/cloud`
 */
import { existsSync, watch } from 'node:fs';
import { cp, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { ENGINE } from '../build/engine.ts';
import { LIB_FILES, LIB_SETTINGS, copyLibFiles } from '../build/lib.ts';
import { watchTsc } from '../build/tsc.ts';

const projects = process.argv.slice(2);
if (projects.length === 0) throw new Error('Say the folder of each project: npm run engine:watch -- ../open-arch-kit');

const libs = projects.map((project) => join(resolve(project), 'node_modules/oak-format/lib'));
const absent = libs.filter((lib) => !existsSync(lib));
if (absent.length > 0) throw new Error(`Install oak-format there first. These folders do not exist: ${absent.join(', ')}`);

async function copyChange(path: string): Promise<void> {
  const from = join(ENGINE, path);
  try {
    await Promise.all(libs.map((lib) => (existsSync(from) ? cp(from, join(lib, path), { recursive: true }) : rm(join(lib, path), { recursive: true, force: true }))));
  } catch (error) {
    console.error(`${path} was not copied:`, error);
  }
}

await Promise.all(libs.map(copyLibFiles));
watch(ENGINE, { recursive: true }, (_event, name) => {
  const path = name?.replaceAll('\\', '/');
  if (path !== undefined && LIB_FILES.includes(path.split('/')[0] ?? '')) void copyChange(path);
});

const compilers = libs.map((lib) => watchTsc(LIB_SETTINGS, lib));
for (const compiler of compilers) compiler.on('exit', (code) => process.exit(code ?? 1));
process.on('exit', () => compilers.forEach((compiler) => compiler.kill()));
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => process.exit());
