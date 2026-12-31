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

/** Files of the package as text: gzip in base 64. The icons stay out, because they are as big as all the rest. */
declare module 'virtual:oak-embedded' {
  export const drawCode: string;
  export const layoutCode: string;
  export const wasm: string;
  /** The address of the published files of icons, and the SHA-256 of each one. */
  export const iconFolder: string;
  export const iconHashes: readonly string[];
}

/** The names of the icons that have a file, for `oak-format/editor`. */
declare module 'virtual:oak-icon-names' {
  /** By what goes before the colon, with a space between them. */
  export const names: Readonly<Record<string, string>>;
  export const brands: readonly (readonly [slug: string, title: string])[];
}
