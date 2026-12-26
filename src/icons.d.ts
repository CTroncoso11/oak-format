import type { IconShard } from '@engine/model/icons/shards';

/** One loader per icon file. The build writes this module. */
export const shards: readonly (() => Promise<{ default: IconShard }>)[];
