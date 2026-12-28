import { panelTexts } from './i18n/panel.js';
import { BRAND_PREFIX, ICON_KEY_PATTERN, parseIconName, VENDOR_PREFIX } from './model/icons/names.js';
import type { IconEntry, IconShard } from './model/icons/shards.js';
import { shardOf } from './model/icons/shards.js';

/** Longer than the name of any icon. */
export const MAX_NAME_LENGTH = 100;
/** What an icon looks like while its file cannot be had. */
const STAND_IN: ResolvedIcon = { kind: 'local', id: 'i-layers' };
const BRAND_KEY_PATTERN = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/;

type ResolvedIcon = IconEntry['icon'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isResolvedIcon(value: unknown): value is ResolvedIcon {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.kind !== 'string') return false;
  switch (value.kind) {
    case 'local':
    case 'vendor':
      return true;
    case 'brand':
      return (
        typeof value.hex === 'string' &&
        typeof value.path === 'string' &&
        typeof value.title === 'string' &&
        (value.logo === undefined || typeof value.logo === 'string')
      );
    case 'lib': {
      const ref = value.ref;
      return isRecord(ref) && typeof ref.lib === 'string' && typeof ref.key === 'string';
    }
    default:
      return false;
  }
}

function isSymbols(value: unknown): value is Record<string, string> {
  return isRecord(value) && Object.values(value).every((symbol) => typeof symbol === 'string');
}

function parseShard(data: unknown): IconShard {
  if (!isRecord(data)) throw new Error(panelTexts().api.status(500));
  const shard: IconShard = {};
  for (const [name, value] of Object.entries(data)) {
    if (!isRecord(value)) throw new Error(panelTexts().api.status(500));
    const icon = value.icon;
    const symbols = value.symbols;
    if (!isResolvedIcon(icon) || !isSymbols(symbols)) throw new Error(panelTexts().api.status(500));
    shard[name] = { icon, symbols };
  }
  return shard;
}

export interface IconStore {
  /** The icon for a stored name; undefined while its file is not loaded or when it does not exist. */
  resolve(name: string): ResolvedIcon | undefined;
  /** The `<symbol>` with this id from any loaded file. */
  symbol(id: string): string | undefined;
  /** Whether this job shows a stand-in for an icon whose file did not come. */
  hasStandIns(): boolean;
  /** Clears names waiting from the previous job; loaded files stay cached, and those that did not come are asked for again. */
  begin(): void;
  /** Names waiting for a file that has not been loaded. */
  pending(): string[];
  /** Loads every file needed by pending names, sharing requests that overlap. */
  loadPending(): Promise<void>;
}

function isStoredName(name: string): boolean {
  if (name.length > MAX_NAME_LENGTH) return false;
  if (name.startsWith(VENDOR_PREFIX)) return ICON_KEY_PATTERN.test(name.slice(VENDOR_PREFIX.length));
  if (name.startsWith(BRAND_PREFIX)) return BRAND_KEY_PATTERN.test(name.slice(BRAND_PREFIX.length));
  return parseIconName(name) !== undefined;
}

/** Brand, vendor and library icons fetched from static shard files. Where `load` gives undefined, the drawing goes on with a stand-in. */
export function iconStore(load: (shard: number) => Promise<IconShard | undefined>): IconStore {
  const shards = new Map<number, IconShard>();
  const symbols = new Map<string, string>();
  const pending = new Map<string, number>();
  const inFlight = new Map<number, Promise<void>>();
  const absent = new Set<number>();
  let generation = 0;

  function applyShard(shard: number, data: IconShard | undefined, from: number): void {
    if (data === undefined) absent.add(shard);
    else {
      const parsed = parseShard(data);
      shards.set(shard, parsed);
      for (const entry of Object.values(parsed)) {
        for (const [id, svg] of Object.entries(entry.symbols)) symbols.set(id, svg);
      }
    }
    for (const [name, version] of [...pending]) {
      if (version === from && shardOf(name) === shard) pending.delete(name);
    }
  }

  function loadShard(shard: number, from: number): Promise<void> {
    const running = inFlight.get(shard);
    if (running) return running;
    const job = load(shard).then(
      (data) => {
        inFlight.delete(shard);
        applyShard(shard, data, from);
      },
      (err: unknown) => {
        inFlight.delete(shard);
        throw err;
      },
    );
    inFlight.set(shard, job);
    return job;
  }

  return {
    begin() {
      generation += 1;
      pending.clear();
      absent.clear();
    },
    hasStandIns: () => absent.size > 0,
    resolve(name) {
      if (!isStoredName(name)) return undefined;
      const shard = shardOf(name);
      const data = shards.get(shard);
      if (data !== undefined) {
        pending.delete(name);
        return data[name]?.icon;
      }
      if (absent.has(shard)) return STAND_IN;
      pending.set(name, generation);
      return undefined;
    },
    symbol(id) {
      return symbols.get(id);
    },
    pending() {
      return [...pending.keys()];
    },
    loadPending() {
      const needed = new Set<number>();
      for (const name of pending.keys()) {
        const shard = shardOf(name);
        if (!shards.has(shard)) needed.add(shard);
      }
      if (needed.size === 0) return Promise.resolve();
      const from = generation;
      return Promise.all([...needed].map((shard) => loadShard(shard, from))).then(() => undefined);
    },
  };
}
