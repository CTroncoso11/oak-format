import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, parse, relative } from 'node:path';
import { DIST, OWN_NOTICE } from './bundle.ts';
import { ENGINE, ROOT } from './engine.ts';
import { CACHE, inRoot, tsc } from './tsc.ts';

const RELATIVE_IMPORT = /from '\.\/([\w-]+)\.tsx?'/g;

function commonFolder(a: string, b: string): string {
  let folder = a;
  while (relative(folder, b).startsWith('..') && dirname(folder) !== folder) folder = dirname(folder);
  return folder;
}

/** Writes the declarations of the public entries and of what they mention. Fails if one mentions the engine, which users do not have. */
export async function writeTypes(): Promise<void> {
  const out = join(CACHE, 'types');
  // TypeScript has no shared root folder across drives, and then it writes the declarations beside the engine's own source.
  if (parse(ROOT).root.toLowerCase() !== parse(ENGINE).root.toLowerCase()) throw new Error(`The engine (${ENGINE}) and this package (${ROOT}) must be on the same drive.`);
  const base = commonFolder(ROOT, ENGINE);
  await rm(out, { recursive: true, force: true });
  // Its complaints are about declarations of the engine that nobody reads; `npm run typecheck` checks the types.
  await tsc(
    'types',
    { noEmit: false, declaration: true, emitDeclarationOnly: true, outDir: out, rootDir: base },
    { files: ['src/index.ts', 'src/react.tsx', 'src/virtual.d.ts'].map(inRoot), include: [] },
    'ignore',
  );

  const wanted = ['index', 'react'];
  for (const name of wanted) {
    const text = await readFile(join(out, relative(base, join(ROOT, 'src')), `${name}.d.ts`), 'utf8');
    if (/@engine|@openedges|virtual:/.test(text)) throw new Error(`${name}.d.ts mentions the engine.`);
    for (const [, next] of text.matchAll(RELATIVE_IMPORT)) if (next && !wanted.includes(next)) wanted.push(next);
    await mkdir(DIST, { recursive: true });
    await writeFile(join(DIST, `${name}.d.ts`), `${OWN_NOTICE}\n${text.replace(RELATIVE_IMPORT, "from './$1.js'")}`);
  }
}
