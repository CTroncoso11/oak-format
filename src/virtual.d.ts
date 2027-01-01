declare module 'virtual:oak-theme' {
  export const css: string;
  export const defs: string;
}

/** Files of the package as text: gzip in base 64. The icons stay out, because they are as big as all the rest. */
declare module 'virtual:oak-embedded' {
  export const drawCode: string;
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
