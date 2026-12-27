import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as simpleIcons from 'simple-icons';
import type { SimpleIcon } from 'simple-icons';
import { iconIndex, iconManifest, movedIcons } from './icon-libs.js';
import { iconSymbols, resolveIcon, type ResolvedIcon } from './icons.js';
import { BRAND_PREFIX, VENDOR_PREFIX } from './model/icons/index.js';
import { ICON_SHARDS, shardOf, type IconEntry, type IconShard } from './model/icons/shards.js';
import { WITHHELD_VENDORS } from './model/icons/withheld.js';
import { ROOT } from './platform/root.js';

function brandNames(): string[] {
  return Object.values(simpleIcons)
    .filter((value): value is SimpleIcon => typeof value === 'object' && value !== null && 'slug' in value && 'path' in value)
    .map((icon) => `${BRAND_PREFIX}${icon.slug}`);
}

function vendorNames(): string[] {
  const vendor = JSON.parse(readFileSync(join(ROOT, 'assets', 'vendor-icons.json'), 'utf8')) as Record<string, unknown>;
  return [...Object.keys(vendor), ...Object.keys(WITHHELD_VENDORS)].map((key) => `${VENDOR_PREFIX}${key}`);
}

function libraryNames(): string[] {
  const present = iconManifest()
    .libs.filter((meta) => meta.status === 'ready')
    .flatMap((meta) => (iconIndex(meta.id)?.rows ?? []).map((row) => `${meta.id}:${row[0]}`));
  return [...present, ...Object.keys(movedIcons())];
}

/** An icon of Oak has none: every drawing has those already. */
function symbolsOf(icon: ResolvedIcon): Record<string, string> {
  if (icon.kind === 'local') return {};
  const ids = icon.kind === 'brand' && icon.logo ? [icon.id, icon.logo] : [icon.id];
  const symbols: Record<string, string> = {};
  for (const id of ids) {
    const symbol = iconSymbols(`<use href="#${id}"/>`);
    if (!symbol) throw new Error(`No symbol for icon ${id}`);
    symbols[id] = symbol;
  }
  return symbols;
}

/** Every brand, vendor and ready library icon, spread over ICON_SHARDS files by its name. */
export function iconShards(): IconShard[] {
  const shards: IconShard[] = Array.from({ length: ICON_SHARDS }, () => ({}));
  const names = new Set<string>([...brandNames(), ...vendorNames(), ...libraryNames()]);
  for (const name of names) {
    const icon = resolveIcon(name);
    if (!icon) throw new Error(`Unknown icon: ${name}`);
    const shard = shards[shardOf(name)];
    if (!shard) throw new Error(`No shard for icon: ${name}`);
    const entry: IconEntry = { icon, symbols: symbolsOf(icon) };
    shard[name] = entry;
  }
  return shards;
}
