import { drawCode, layoutCode, wasm } from 'virtual:oak-embedded';
import { iconText } from './icon-files.ts';
import type { Parts } from './parts.ts';

/** The parts are inside this file, compressed with gzip, in base 64. */
async function unpacked(packed: string): Promise<Response> {
  const bytes = Uint8Array.from(atob(packed), (char) => char.charCodeAt(0));
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')));
}

const addresses = new Map<string, Promise<URL>>();

/** An address in memory that is good until `forgetAddresses`. */
function addressOf(packed: string, type: string): Promise<URL> {
  const known = addresses.get(packed);
  if (known) return known;
  const made = unpacked(packed)
    .then((file) => file.arrayBuffer())
    .then((bytes) => new URL(URL.createObjectURL(new Blob([bytes], { type }))));
  addresses.set(packed, made);
  made.catch(() => addresses.delete(packed));
  return made;
}

const script = (packed: string): Promise<URL> => addressOf(packed, 'text/javascript');

export function forgetAddresses(): void {
  for (const address of addresses.values()) address.then(({ href }) => URL.revokeObjectURL(href), () => undefined);
  addresses.clear();
}

export const parts: Parts = {
  drawUrl: () => script(drawCode),
  layoutUrl: () => script(layoutCode),
  wasmUrl: () => addressOf(wasm, 'application/wasm'),
  draw: async (): ReturnType<Parts['draw']> => import((await script(drawCode)).href),
  layout: async (): ReturnType<Parts['layout']> => import((await script(layoutCode)).href),
  play: () => import('./play.ts'),
  body: () => import('./body.ts'),
  /** Read as data and never run. */
  async icons(shard) {
    const text = await iconText(shard);
    return text === undefined ? undefined : JSON.parse(text.replace(/^export default |;\s*$/g, ''));
  },
};
