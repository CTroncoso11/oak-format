/**
 * Writes `engine/`: the part of the engine of Oak that this package is built from, and nothing more.
 * It comes from the folder of the whole engine: `OAK_ENGINE`, or `../diagram-kit`.
 */
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, relative, sep } from 'node:path';

process.env.OAK_ENGINE ??= '../diagram-kit';
const { ENGINE, ENGINE_COPY } = await import('../build/engine.ts');
const { OWN_CODE, filesRead, inEngine } = await import('../build/tsc.ts');
const { isUsedExample } = await import('../test/engine-examples.ts');

if (ENGINE === ENGINE_COPY || !existsSync(join(ENGINE, 'src'))) throw new Error(`The whole engine is not in ${ENGINE}: put its folder in OAK_ENGINE.`);

/** The build loads these by their path, so no import names them. */
const LOADED = ['src/icon-shards.ts', 'src/icon-libs.ts', 'src/model/icons/withheld.ts'];
/** Records of how the icons were made, and the player of the pages that the editor exports: this package has its own. */
const NOT_READ = new Set(['skipped.json', 'README.md', 'page-player.js']);

const inside = (file: string): string | undefined => {
  const path = relative(ENGINE, file);
  return path.startsWith('..') || path.includes('node_modules') || path === file ? undefined : path;
};
const read = await filesRead('engine', { files: LOADED.map(inEngine), include: OWN_CODE });
const code = read.map(inside).filter((path) => path !== undefined);
const examples = readdirSync(join(ENGINE, 'examples')).filter(isUsedExample).map((file) => join('examples', file));

rmSync(ENGINE_COPY, { recursive: true, force: true });
for (const path of [...code, ...examples, 'THIRD_PARTY.md', 'notices/Apache-2.0.txt', 'notices/icons/si.md']) cpSync(join(ENGINE, path), join(ENGINE_COPY, path));
cpSync(join(ENGINE, 'assets'), join(ENGINE_COPY, 'assets'), { recursive: true, filter: (path) => !NOT_READ.has(basename(path)) });

const { version }: { version: string } = JSON.parse(readFileSync(join(ENGINE, 'package.json'), 'utf8'));
writeFileSync(
  join(ENGINE_COPY, 'README.md'),
  `# The part of the engine of Oak that reads \`.oak\` and draws it

This folder is a copy, made by \`npm run engine\` from version ${version} of the engine of Oak. It has only the files that oak-format
needs. They have the licence of this repository: see \`../LICENSE\` and \`../NOTICE\`. The rest of Oak is not here and has another licence.

Do not change the files here: the next copy writes over them. To propose a change, open an issue or a pull request, and it goes
first into the engine.

\`THIRD_PARTY.md\` is the one of the whole engine, so it also names some files that are not here. The npm package has its own, with
the licences of the libraries inside it.
`,
);
const folders = new Map<string, number>();
for (const path of code) {
  const folder = path.split(sep).slice(0, 2).join('/');
  folders.set(folder, (folders.get(folder) ?? 0) + 1);
}
console.log(`${code.length} files of code and ${examples.length} examples: ${[...folders].map(([folder, count]) => `${folder} ${count}`).join(', ')}`);
