import type { Parts } from './parts.ts';

/** The script tag that is running; the other files of the package are next to its file. */
export const tag = document.currentScript instanceof HTMLScriptElement ? document.currentScript : undefined;

const beside = (file: string): URL => new URL(file, tag?.src || document.baseURI);

export const parts: Parts = {
  drawUrl: () => beside('draw.js'),
  draw: (): ReturnType<Parts['draw']> => import(beside('draw.js').href),
  play: (): ReturnType<Parts['play']> => import(beside('play.js').href),
  body: (): ReturnType<Parts['body']> => import(beside('body.js').href),
  async icons(shard) {
    const file: Awaited<ReturnType<(typeof import('./icons.js'))['shards'][number]>> = await import(beside(`icons/${shard}.js`).href);
    return file.default;
  },
};
