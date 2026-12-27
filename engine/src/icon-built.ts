import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { iconSymbolId, type IconBody, type IconRef } from './model/icons/index.js';
import { shardOf } from './model/icons/shards.js';
import { ROOT } from './platform/root.js';

/* The npm package carries each library icon once, in the files of the browser (`dist/icons`). Here Node reads them. */

const BuiltShardSchema = z.record(z.string(), z.object({ symbols: z.record(z.string(), z.string()) }));
type BuiltShard = z.infer<typeof BuiltShardSchema>;

const FOLDER = join(ROOT, '..', 'dist', 'icons');
const SYMBOL = /^<symbol id="[^"]*" viewBox="([^"]*)">([\s\S]*)<\/symbol>$/;
const START = 'export default ';

const shards = new Map<number, BuiltShard | undefined>();

function builtShard(n: number): BuiltShard | undefined {
  if (shards.has(n)) return shards.get(n);
  const path = join(FOLDER, `${n}.js`);
  const shard = existsSync(path) ? BuiltShardSchema.parse(JSON.parse(readFileSync(path, 'utf8').trim().slice(START.length, -1))) : undefined;
  shards.set(n, shard);
  return shard;
}

/** A library icon as the files of the browser have it. */
export function builtIconBody(ref: IconRef): IconBody | undefined {
  const name = `${ref.lib}:${ref.key}`;
  const shard = builtShard(shardOf(name));
  const symbol = shard && Object.hasOwn(shard, name) ? shard[name]?.symbols[iconSymbolId(ref)] : undefined;
  const [, vb, body] = (symbol === undefined ? null : SYMBOL.exec(symbol)) ?? [];
  return vb === undefined || body === undefined ? undefined : { vb, body };
}
