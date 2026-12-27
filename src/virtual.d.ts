declare module 'virtual:oak-theme' {
  export const css: string;
  export const defs: string;
}

declare module 'virtual:oak-elk' {
  import type { RustElk } from '@engine/platform/rust-elk';

  /** Compiles and starts the WebAssembly file. Once it has started, it does nothing. */
  export function start(file: { module_or_path: Response | BufferSource }): Promise<unknown>;
  /** A graph that breaks the engine leaves it unusable: this one starts again by itself for the next graph. */
  export const rust: RustElk;
  /** Calls `work` once the engine is not starting again. */
  export function whenReady<T>(engine: RustElk, work: (engine: RustElk) => T): T | Promise<T>;
}

/** Files of the package as text: gzip in base 64. */
declare module 'virtual:oak-embedded' {
  export const drawCode: string;
  export const layoutCode: string;
  export const wasm: string;
  export const iconShards: readonly string[];
}
