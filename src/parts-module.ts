import type { Parts } from './parts.ts';

/* Literal paths next to this file: bundlers follow them and take the files along. */
export const parts: Parts = {
  drawUrl: () => new URL('./draw.js', import.meta.url),
  layoutUrl: () => new URL('./elk.js', import.meta.url),
  wasmUrl: () => new URL('./elk.wasm', import.meta.url),
  draw: () => import('./draw.js'),
  layout: () => import('./elk.js'),
  play: () => import('./play.js'),
  body: () => import('./body.js'),
  async icons(shard) {
    const { shards } = await import('./icons.js');
    const load = shards[shard];
    if (!load) throw new Error(`No icon file ${shard}.`);
    return (await load()).default;
  },
};
