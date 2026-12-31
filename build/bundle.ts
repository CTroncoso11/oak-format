import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { copyFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { join, normalize } from 'node:path';
import { gzipSync } from 'node:zlib';
import { rolldown, type InputOptions, type OutputOptions, type RolldownOutput } from 'rolldown';
import { ELK_CREDIT, ELK_WASM, ROOT, elkNodeModule, engine, iconShards, iconTable } from './engine.ts';
import { librariesIn, writeNotices } from './notices.ts';

export const DIST = join(ROOT, 'dist');

const [, COPYRIGHT = ''] = readFileSync(join(ROOT, 'NOTICE'), 'utf8').split(/\r?\n/);

/** It goes at the start of each file with code of Oak, so that a file that is copied alone still says whose it is. The `!` tells the tools that make files smaller to keep it. */
export const OWN_NOTICE = `/*! oak-format
${COPYRIGHT}
SPDX-License-Identifier: Apache-2.0
The parts made by other people keep their own licence: see THIRD_PARTY.md */`;

/** `elk.js` has the two JavaScript files of elk-rs inside. */
export const ELK_NOTICE = `${OWN_NOTICE.replace('Apache-2.0', 'Apache-2.0 AND EPL-2.0').replace(/ \*\/$/, '')}
It has code of ${ELK_CREDIT} */`;

const LAZY = /^\.\/(?:draw|elk|elk-node|icons|play|body)\.js$/;
const OWN_CODE = join(ROOT, 'src');

/** Files of the package that the others load by name, never inside them. The engine has files with some of these names. */
const isLazy = (id: string, importer = ''): boolean => LAZY.test(id) && normalize(importer).startsWith(OWN_CODE);

/** Engine code that reads or writes other formats: this package only knows .oak. */
const IMPORTERS = /[\\/]src[\\/](?:convert|discover|drawio-import)[\\/]/;

export interface Built {
  name: string;
  output: RolldownOutput['output'];
}

const source = (file: string): string => join(ROOT, 'src', file);

async function bundle(name: string, input: InputOptions, output: OutputOptions): Promise<Built> {
  const build = await rolldown({
    platform: 'browser',
    tsconfig: false,
    transform: { jsx: 'react-jsx', target: 'es2022' },
    checks: { eval: false },
    ...input,
  });
  try {
    return { name, output: (await build.write({ dir: DIST, minify: true, chunkFileNames: '[name].js', postBanner: OWN_NOTICE, ...output })).output };
  } finally {
    await build.close();
  }
}

/** The builds that do not reach the lazy files by module path have their own way in `file`. */
const instead = (file: string) => ({ name: 'oak-other-parts', resolveId: { order: 'pre' as const, handler: (id: string) => (id === './parts-module.ts' ? source(file) : null) } });

const pack = (content: string | Uint8Array): string => gzipSync(content, { level: 9 }).toString('base64');

/** Gives the files that are already in `dist` to the build that carries them, all but the icons. */
const embeddedFiles = {
  name: 'oak-embedded-files',
  resolveId: { order: 'pre' as const, handler: (id: string) => (id === 'virtual:oak-embedded' ? `\0${id}` : null) },
  async load(id: string): Promise<string | null> {
    if (id !== '\0virtual:oak-embedded') return null;
    const { version }: { version: string } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
    const hashes = (await iconShards()).map((code) => createHash('sha256').update(code).digest('hex'));
    const files = { drawCode: 'draw.js', layoutCode: 'elk.js', wasm: 'elk.wasm' };
    return [
      ...Object.entries(files).map(([name, file]) => `export const ${name} = ${JSON.stringify(pack(readFileSync(join(DIST, file))))};`),
      `export const iconFolder = ${JSON.stringify(`https://cdn.jsdelivr.net/npm/oak-format@${version}/dist/icons/`)};`,
      `export const iconHashes = ${JSON.stringify(hashes)};`,
    ].join('\n');
  },
};

/** A classic script is read in the encoding of its page, which may not be UTF-8. */
const asciiOnly = {
  name: 'oak-ascii-only',
  generateBundle(_options: unknown, output: Record<string, { type: string; code?: string }>): void {
    for (const file of Object.values(output)) {
      if (file.code !== undefined) file.code = file.code.replace(/[^\0-\x7f]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
    }
  },
};

async function writeIcons(): Promise<void> {
  const shards = await iconShards();
  await mkdir(join(DIST, 'icons'), { recursive: true });
  await Promise.all(shards.map((code, n) => writeFile(join(DIST, 'icons', `${n}.js`), code)));
  await writeFile(join(DIST, 'icons.js'), iconTable(shards.length, (n) => `./icons/${n}.js`));
}

export async function buildAll(): Promise<Built[]> {
  await rm(DIST, { recursive: true, force: true });
  await mkdir(DIST, { recursive: true });
  const [built] = await Promise.all([
    Promise.all([
      bundle('page', { input: { index: source('index.ts'), react: source('react.tsx') }, external: (id, importer) => isLazy(id, importer) || /^react(?:\/|$)/.test(id), plugins: [engine()] }, { format: 'es' }),
      bundle('draw', { input: { draw: source('draw.ts') }, plugins: [engine()] }, { format: 'es' }),
      bundle('parts', { input: { play: source('play.ts'), body: source('body.ts') }, plugins: [engine()] }, { format: 'es' }),
      bundle('elk', { input: { elk: source('elk.ts') }, external: isLazy, plugins: [engine()] }, { format: 'es', postBanner: ELK_NOTICE }),
      bundle('editor', { input: { editor: source('editor.ts') }, plugins: [engine('editor-platform.ts')] }, { format: 'es', codeSplitting: false }),
      bundle('script', { input: { 'oak-format': source('script.ts') }, plugins: [instead('parts-script.ts'), engine(), asciiOnly] }, { format: 'iife', name: 'oak' }),
    ]),
    copyFile(ELK_WASM, join(DIST, 'elk.wasm')),
    writeFile(join(DIST, 'elk-node.js'), elkNodeModule()),
    writeIcons(),
  ]);
  const embedded = await bundle('embedded', { input: { embedded: source('embedded.ts') }, plugins: [embeddedFiles, instead('parts-embedded.ts'), engine()] }, { format: 'es', codeSplitting: false, postBanner: ELK_NOTICE });
  built.push(embedded);
  const chunks = built.flatMap(({ output }) => output).filter((file) => file.type === 'chunk');
  const importers = chunks.flatMap(({ modules }) => Object.keys(modules).filter((id) => IMPORTERS.test(id)));
  if (importers.length > 0) throw new Error(`The bundle carries importers of other formats: ${importers.join(', ')}`);
  await writeNotices(DIST, librariesIn(chunks));
  return built;
}
