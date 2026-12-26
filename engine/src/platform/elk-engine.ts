import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { RustElk } from './rust-elk.ts';

const need = createRequire(import.meta.url);

/** The WebAssembly build of ELK, by its file: the entry of the package would look first for a native addon. */
export function loadElk(): RustElk {
  const load: () => RustElk = need(join(dirname(need.resolve('@openedges/elk-layout/package.json')), 'js', 'load-wasm.js'));
  return load();
}
