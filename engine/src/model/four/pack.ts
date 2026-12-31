import type { PackageContent } from './types.js';

export { isChangedByHand, packageHash } from './pack-hash.js';
export { withoutPackage, withPackage, type ReadPack } from './pack-file.js';
export { packageFrom } from './pack-from.js';
export { packageUses } from './pack-uses.js';
export { readPack, writePack } from './pack-text.js';

/** The names to take from each list of a file. */
export type PackagePicks = { [Key in keyof PackageContent]?: readonly string[] };
export interface PackageMeta {
  /** `owner/name`. */
  name: string;
  version: number;
  title?: string;
  author?: string;
  license?: string;
}
