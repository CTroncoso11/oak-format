import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { brotliCompressSync, constants } from 'node:zlib';
import type { Plugin } from 'rolldown';
import { tsImport } from 'tsx/esm/api';
import type { IconShard } from '../engine/src/model/icons/shards.ts';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));

/** The Oak engine: the source that this package is built from. */
export const ENGINE = join(ROOT, 'engine');

/** The folder where Node finds a package for the code of the engine. */
export function findPackage(name: string): string | undefined {
  for (let folder = ENGINE; ; folder = dirname(folder)) {
    const found = join(folder, 'node_modules', name);
    if (existsSync(found)) return found;
    if (dirname(folder) === folder) return undefined;
  }
}

export function packageOf(name: string): string {
  const found = findPackage(name);
  if (found === undefined) throw new Error(`The engine (${ENGINE}) needs the package ${name}: run \`npm install\` there.`);
  return found;
}

const PLATFORM = join(ENGINE, 'src/platform/index.ts');
export const ELK = packageOf('@openedges/elk-layout');
export const ELK_WASM = join(ELK, 'dist/wasm/org_eclipse_elk_wasm_bg.wasm');
const ALIAS = '@engine/';
const VIRTUAL = /^virtual:oak-/;
const ICON_SHARD = /^virtual:oak-icons\/(\d+)$/;

/** The engine has folders with the name of a module beside them, so only a file counts. */
function sourceFile(path: string): string {
  const candidates = [path.replace(/\.js$/, '.ts'), `${path}.ts`, path];
  return candidates.find((candidate) => statSync(candidate, { throwIfNoEntry: false })?.isFile()) ?? path;
}

/** The engine's stylesheet, in the order the engine itself joins it, without indentation or comments. The marks around the rules that only some drawings carry (`look:start`, `own:end`…) stay. */
function themeCss(): string {
  const types = join(ENGINE, 'assets/types');
  const files = readdirSync(types).filter((file) => file.endsWith('.css')).sort().map((file) => join(types, file));
  return [join(ENGINE, 'assets/theme.css'), ...files]
    .map((file) => readFileSync(file, 'utf8'))
    .join('\n')
    .replace(/\/\*(\s*[\w-]+:(?:start|end)\b)?[\s\S]*?\*\//g, (_comment, mark: string | undefined) => (mark ? `/*${mark} */` : ''))
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}

const themeDefs = (): string => readFileSync(join(ENGINE, 'assets/defs.svg'), 'utf8').replace(/>\s+</g, '><').trim();

export const WASM_BESIDE = "module_or_path = new URL('org_eclipse_elk_wasm_bg.wasm', import.meta.url);";
export const NO_WASM_BESIDE = "throw new Error('No WebAssembly file.');";

const { version }: { version: string } = JSON.parse(readFileSync(join(ELK, 'package.json'), 'utf8'));
export const ELK_SOURCE = `https://github.com/openedges/elk-rs/tree/v${version}`;
export const ELK_CREDIT = `elk-rs ${version}, EPL-2.0. Source code: ${ELK_SOURCE}`;

/** The code that joins ELK's WebAssembly to JavaScript, without the address of a file that this package does not have: a bundler would look for it. */
function elkGlue(): string {
  const code = readFileSync(join(ELK, 'dist/wasm/org_eclipse_elk_wasm.js'), 'utf8');
  if (!code.includes(WASM_BESIDE)) throw new Error('The WebAssembly code of @openedges/elk-layout has changed: see elkGlue.');
  return code.replace(WASM_BESIDE, NO_WASM_BESIDE);
}

/** Below 2 MiB: tools that prepare a site for use without a connection refuse a script bigger than that. */
export const elkNodeModule = (): string =>
  `/*! ${ELK_CREDIT} */
export default ${JSON.stringify(brotliCompressSync(readFileSync(ELK_WASM), { params: { [constants.BROTLI_PARAM_QUALITY]: 9, [constants.BROTLI_PARAM_LGWIN]: 24 } }).toString('base64'))};\n`;

const elkModule = (): string =>
  `import * as glue from 'virtual:oak-elk-glue';
const module = { exports: {} };
(function (module) {
${readFileSync(join(ELK, 'js/wasm-stack-guard.js'), 'utf8')}
})(module);
export const start = glue.default;
export const rust = module.exports(glue);
export const whenReady = module.exports.whenReady;`;

let icons: Promise<IconShard[]> | undefined;

/** Every icon of the engine, spread over the files the engine decides. */
function engineIcons(): Promise<IconShard[]> {
  icons ??= (async () => {
    const source: { iconShards(): IconShard[] } = await tsImport(pathToFileURL(join(ENGINE, 'src/icon-shards.ts')).href, import.meta.url);
    return source.iconShards();
  })();
  return icons;
}

const shardModule = (shard: IconShard): string => `export default ${JSON.stringify(shard)};\n`;

/** The files of icons, one module each. */
export const iconShards = async (): Promise<string[]> => (await engineIcons()).map(shardModule);

/** Only the names of those icons, and the titles of the brands. */
async function iconNames(): Promise<string> {
  const names: Record<string, string[]> = {};
  const brands: [slug: string, title: string][] = [];
  const entries = (await engineIcons()).flatMap((shard) => Object.entries(shard)).sort(([a], [b]) => (a < b ? -1 : 1));
  for (const [name, { icon }] of entries) {
    const [, family, own] = /^([^:\s]+):(\S+)$/.exec(name) ?? [];
    if (family === undefined || own === undefined) throw new Error(`The name of an icon is not like the others: ${name}`);
    (names[family] ??= []).push(own);
    if (icon.kind === 'brand') brands.push([own, icon.title]);
  }
  const lists = Object.fromEntries(Object.entries(names).map(([family, own]) => [family, own.join(' ')]));
  return `export const names = ${JSON.stringify(lists)};\nexport const brands = ${JSON.stringify(brands)};`;
}

export const iconTable = (count: number, pathOf: (shard: number) => string): string =>
  `export const shards = [\n${Array.from({ length: count }, (_, n) => `() => import(${JSON.stringify(pathOf(n))})`).join(',\n')}\n];\n`;

/** Reads the engine from its source and puts a platform of this package in the place of the engine's Node one. */
export function engine(platform: 'platform.ts' | 'editor-platform.ts' = 'platform.ts'): Plugin {
  return {
    name: 'oak-engine',
    resolveId: {
      order: 'pre',
      handler(id, importer) {
        if (VIRTUAL.test(id)) return `\0${id}`;
                const from = importer?.split('?')[0];
        const path = id.startsWith(ALIAS) ? join(ENGINE, 'src', id.slice(ALIAS.length)) : id.startsWith('.') && from ? resolve(dirname(from), id) : undefined;
        if (path === undefined) return null;
        if (path === join(ROOT, 'src/icons.js')) return '\0virtual:oak-icons';
        if (path === join(ROOT, 'src/elk-node.js')) return '\0virtual:oak-elk-node';
        const file = sourceFile(path);
        if (file === PLATFORM) return join(ROOT, 'src', platform);
        return existsSync(file) && /\.[cm]?[jt]s$/.test(file) ? file : null;
      },
    },
    async load(id) {
      if (id === '\0virtual:oak-theme') return `export const css = ${JSON.stringify(themeCss())};\nexport const defs = ${JSON.stringify(themeDefs())};`;
      if (id === '\0virtual:oak-elk') return elkModule();
      if (id === '\0virtual:oak-elk-glue') return elkGlue();
      if (id === '\0virtual:oak-elk-node') return elkNodeModule();
      if (id === '\0virtual:oak-icon-names') return iconNames();
      if (id === '\0virtual:oak-icons') return iconTable((await engineIcons()).length, (n) => `virtual:oak-icons/${n}`);
      const [, number] = ICON_SHARD.exec(id.slice(1)) ?? [];
      const shard = number === undefined ? undefined : (await engineIcons())[Number(number)];
      return shard ? shardModule(shard) : null;
    },
  };
}
