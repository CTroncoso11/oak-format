import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DIST, OWN_NOTICE } from './bundle.ts';
import { ROOT } from './engine.ts';
import { tsc } from './tsc.ts';

const RELATIVE_IMPORT = /from '\.\/([\w-]+)\.tsx?'/g;
/** What an entry runs before the rest has no types. */
const BARE_IMPORT = /^import '[^']+';\n/gm;

/** The `outDir` of tsconfig.types.json. */
const OUT = join(ROOT, 'node_modules/.cache/oak-format/types');

/** Writes the declarations of the public entries and of what they mention. Fails if one mentions the engine: its types are not part of the public ones. */
export async function writeTypes(): Promise<void> {
  await rm(OUT, { recursive: true, force: true });
  // Its complaints are about declarations of the engine that nobody reads; `npm run typecheck` checks the types.
  tsc('tsconfig.types.json', 'ignore');

  const wanted = ['index', 'react', 'embedded', 'editor'];
  for (const name of wanted) {
    const text = await readFile(join(OUT, 'src', `${name}.d.ts`), 'utf8');
    if (/@engine|@openedges|virtual:/.test(text)) throw new Error(`${name}.d.ts mentions the engine.`);
    for (const [, next] of text.matchAll(RELATIVE_IMPORT)) if (next && !wanted.includes(next)) wanted.push(next);
    await mkdir(DIST, { recursive: true });
    await writeFile(join(DIST, `${name}.d.ts`), `${OWN_NOTICE}\n${text.replace(BARE_IMPORT, '').replace(RELATIVE_IMPORT, "from './$1.js'")}`);
  }
}
