import { mkdir, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { spawnSync } from 'node:child_process';
import { ENGINE, ROOT, packageOf } from './engine.ts';

export const CACHE = join(ROOT, 'node_modules/.cache/oak-format');

const TSC = join(ROOT, 'node_modules/typescript/bin/tsc');

const fromCache = (path: string): string => relative(CACHE, path).replaceAll('\\', '/');

/** Writes the settings of this package for the engine that OAK_ENGINE points at. */
async function settings(name: string, compilerOptions: Record<string, unknown>, files: Record<string, string[]>): Promise<string> {
  await mkdir(CACHE, { recursive: true });
  const engine = fromCache(ENGINE);
  const config = join(CACHE, `tsconfig.${name}.json`);
  const shared = ['@openedges/elk-layout', 'zod'].map((library) => [library, [fromCache(packageOf(library))]] as const);
  const paths = { '@engine/*': [`${engine}/src/*`], '@engine-web/*': [`${engine}/web/src/*`], ...Object.fromEntries(shared) };
  await writeFile(config, JSON.stringify({ extends: '../../../tsconfig.json', compilerOptions: { paths, typeRoots: ['../../@types'], ...compilerOptions }, ...files }));
  return config;
}

/** Runs TypeScript on the engine that OAK_ENGINE points at. Returns its exit code. */
export async function tsc(name: string, compilerOptions: Record<string, unknown>, files: Record<string, string[]>, stdio: 'inherit' | 'ignore' = 'inherit'): Promise<number> {
  const config = await settings(name, compilerOptions, files);
  return spawnSync(process.execPath, [TSC, '-p', config], { stdio, cwd: ROOT }).status ?? 1;
}

/** Each file that TypeScript reads to understand `files`: they and all that they import, also the types. */
export async function filesRead(name: string, files: Record<string, string[]>): Promise<string[]> {
  const { status, stdout, stderr } = spawnSync(process.execPath, [TSC, '-p', await settings(name, {}, files), '--listFilesOnly'], { cwd: ROOT, encoding: 'utf8' });
  if (status !== 0) throw new Error(`TypeScript could not list the files: ${stdout.slice(-500)}${stderr}`);
  return stdout.split(/\r?\n/).filter(Boolean);
}

export const inRoot = (path: string): string => `../../../${path}`;
export const inEngine = (path: string): string => fromCache(join(ENGINE, path));

/** All the code of this package. */
export const OWN_CODE = ['src', 'build', 'scripts', 'test', 'examples', 'docs/*.ts', 'vitest.config.ts'].map(inRoot);
