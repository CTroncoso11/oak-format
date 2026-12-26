import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { join } from 'node:path';
import { ROOT } from './engine.ts';

const TSC = join(ROOT, 'node_modules/typescript/bin/tsc');

const command = (config: string, options: readonly string[]): string[] => [TSC, '-p', join(ROOT, config), ...options];

/** Runs TypeScript with one of the settings files of this package. Returns its exit code. */
export const tsc = (config: string, stdio: 'inherit' | 'ignore' = 'inherit'): number => spawnSync(process.execPath, command(config, []), { stdio, cwd: ROOT }).status ?? 1;

/** Runs TypeScript again at each change, until its process ends. */
export const watchTsc = (config: string, outDir: string): ChildProcess =>
  spawn(process.execPath, command(config, ['--outDir', outDir, '--watch', '--preserveWatchOutput']), { stdio: 'inherit', cwd: ROOT });
