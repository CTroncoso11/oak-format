import type { ResolvedIcon } from '../../icons.js';
import { fnv1a } from './hash.js';

/** Files the icons are spread over; a name is always in the same one, so nobody needs an index. */
export const ICON_SHARDS = 256;

export interface IconEntry {
  icon: ResolvedIcon;
  /** The `<symbol>` elements the icon draws with, by id. */
  symbols: Record<string, string>;
}

/** One static file: its icons by name. A name that is missing here does not exist. */
export type IconShard = Record<string, IconEntry>;

/** The file (0 to ICON_SHARDS - 1) that holds an icon: 32-bit FNV-1a over the UTF-16 units of its name. */
export function shardOf(name: string): number {
  return fnv1a(name) % ICON_SHARDS;
}
