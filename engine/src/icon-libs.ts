import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import {
  ICON_LIB_IDS,
  IconBodiesFileSchema,
  IconIndexFileSchema,
  IconLibMetaSchema,
  findIconRow,
  iconName,
  memoryIconCatalog,
  parseIconName,
  prepareIndex,
  type IconBodiesFile,
  type IconBody,
  type IconCatalog,
  type IconIndexFile,
  type IconLibId,
  type IconLibMeta,
  type IconManifest,
  type IconRef,
  type PreparedIndex,
} from './model/icons/index.js';
import { builtIconBody } from './icon-built.js';
import { ROOT } from './platform/root.js';

/** Names that had another icon before, or none now, and the icon that is drawn for them: a file that has one is still good. */
let movedCache: Readonly<Record<string, string>> | undefined;
let dirOverride: string | undefined;
let manifestCache: IconManifest | undefined;
let indexFileCache = new Map<IconLibId, IconIndexFile | null>();
let preparedCache = new Map<IconLibId, PreparedIndex | null>();
let shardCache = new Map<string, IconBodiesFile | null>();

const iconLibsDir = (): string => dirOverride ?? join(ROOT, 'assets', 'icons');

function resetCaches(): void {
  manifestCache = undefined;
  movedCache = undefined;
  indexFileCache = new Map();
  preparedCache = new Map();
  shardCache = new Map();
}

/** Points the adapter at another icons directory (tests); without arguments restores the default and clears caches. */
export function useIconLibsDir(dir?: string): void {
  dirOverride = dir;
  resetCaches();
}

export function movedIcons(): Readonly<Record<string, string>> {
  if (movedCache) return movedCache;
  const path = join(iconLibsDir(), 'moved.json');
  movedCache = existsSync(path) ? z.record(z.string(), z.string()).parse(JSON.parse(readFileSync(path, 'utf8'))) : {};
  return movedCache;
}

const nameNow = (name: string): string => (Object.hasOwn(movedIcons(), name) ? (movedIcons()[name] ?? name) : name);

export function iconManifest(): IconManifest {
  if (manifestCache) return manifestCache;
  const dir = iconLibsDir();
  const libs: IconLibMeta[] = [];
  if (existsSync(dir)) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const metaPath = join(dir, entry.name, 'meta.json');
      if (!existsSync(metaPath)) continue;
      libs.push(IconLibMetaSchema.parse(JSON.parse(readFileSync(metaPath, 'utf8'))));
    }
  }
  const order: ReadonlyMap<string, number> = new Map(ICON_LIB_IDS.map((id, i) => [id, i]));
  libs.sort((a, b) => (order.get(a.id) ?? ICON_LIB_IDS.length) - (order.get(b.id) ?? ICON_LIB_IDS.length));
  manifestCache = { libs };
  return manifestCache;
}

const metaOf = (lib: IconLibId): IconLibMeta | undefined => iconManifest().libs.find((meta) => meta.id === lib);

export function iconIndexFile(lib: IconLibId): IconIndexFile | undefined {
  const meta = metaOf(lib);
  if (!meta || meta.status !== 'ready') return undefined;
  if (indexFileCache.has(lib)) return indexFileCache.get(lib) ?? undefined;
  const path = join(iconLibsDir(), lib, 'index.json');
  let file: IconIndexFile | undefined;
  if (existsSync(path)) {
    const parsed = IconIndexFileSchema.parse(JSON.parse(readFileSync(path, 'utf8')));
    if (parsed.lib === lib) file = parsed;
  }
  indexFileCache.set(lib, file ?? null);
  return file;
}

export function iconIndex(lib: IconLibId): PreparedIndex | undefined {
  if (preparedCache.has(lib)) return preparedCache.get(lib) ?? undefined;
  const meta = metaOf(lib);
  const file = iconIndexFile(lib);
  const index = meta && file ? prepareIndex(meta, file) : undefined;
  preparedCache.set(lib, index ?? null);
  return index;
}

/** The package leaves these files out: the icons are in the ones of the browser. */
function bodiesFromBuilt(lib: IconLibId, n: number): IconBodiesFile | undefined {
  const rows = dirOverride === undefined ? (iconIndexFile(lib)?.rows ?? []) : [];
  const icons = rows.flatMap(([key, , , shard]) => {
    const body = shard === n ? builtIconBody({ lib, key }) : undefined;
    return body ? [[key, body] as const] : [];
  });
  return icons.length > 0 ? { lib, shard: n, icons: Object.fromEntries(icons) } : undefined;
}

const bodiesPath = (lib: IconLibId, n: number): string => join(iconLibsDir(), lib, `bodies-${n}.json`);

export function iconShardFile(lib: IconLibId, n: number): IconBodiesFile | undefined {
  const meta = metaOf(lib);
  if (!meta || meta.status !== 'ready') return undefined;
  if (!Number.isInteger(n) || n < 0 || n >= meta.shards) return undefined;
  const key = `${lib}:${n}`;
  if (shardCache.has(key)) return shardCache.get(key) ?? undefined;
  const path = bodiesPath(lib, n);
  let file: IconBodiesFile | undefined;
  if (existsSync(path)) {
    const parsed = IconBodiesFileSchema.parse(JSON.parse(readFileSync(path, 'utf8')));
    if (parsed.lib === lib && parsed.shard === n) file = parsed;
  } else file = bodiesFromBuilt(lib, n);
  shardCache.set(key, file ?? null);
  return file;
}

export function iconBody(named: IconRef): IconBody | undefined {
  const ref = parseIconName(nameNow(iconName(named)));
  if (!ref) return undefined;
  const index = iconIndex(ref.lib);
  if (!index) return undefined;
  const row = findIconRow(index, ref.key);
  if (!row) return undefined;
  // One icon needs one of those files, and not all the icons that go with it.
  if (dirOverride === undefined && !existsSync(bodiesPath(ref.lib, row[3]))) return builtIconBody(ref);
  const shard = iconShardFile(ref.lib, row[3]);
  return shard && Object.hasOwn(shard.icons, ref.key) ? shard.icons[ref.key] : undefined;
}

function readyIndexes(): readonly PreparedIndex[] {
  const out: PreparedIndex[] = [];
  for (const meta of iconManifest().libs) {
    if (meta.status !== 'ready') continue;
    const index = iconIndex(meta.id);
    if (index) out.push(index);
  }
  return out;
}

const catalog = memoryIconCatalog(() => iconManifest().libs, readyIndexes);

export const nodeIconCatalog: IconCatalog = { ...catalog, has: (name) => catalog.has(nameNow(name)) };
