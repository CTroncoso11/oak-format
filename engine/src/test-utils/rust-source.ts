import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The mark of the code of rust/: another one when any of its files changes. */
export function rustSource(folder: string): string {
  const hash = createHash('sha256');
  for (const file of ['Cargo.lock', 'Cargo.toml', ...readdirSync(join(folder, 'src')).sort().map((name) => `src/${name}`)]) hash.update(`${file}\n${readFileSync(join(folder, file), 'utf8').replaceAll('\r\n', '\n')}\n`);
  return hash.digest('hex');
}
