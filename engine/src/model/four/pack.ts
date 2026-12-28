import type { JsonObject } from '../model.js';
import type { PackageContent, PackageCopy } from './types.js';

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
export interface ReadPack {
  name: string;
  copy: PackageCopy;
}

const pending = (): never => {
  throw new Error('format 4: not built yet');
};

/** SHA-256 of the content in a fixed order of keys, without `order`, `hash` nor what tells about the package. */
export const packageHash = (_copy: PackageContent): string => pending();
/** A package with what is chosen of a file and all that it needs: colours, base styles, packets, icons, animations. */
export const packageFrom = (_file: JsonObject, _picks: PackagePicks, _meta: PackageMeta): ReadPack => pending();
/** The text of a `.oakpack` file: one `package` block, the same lines that a file carries. */
export const writePack = (_pack: ReadPack): string => pending();
/** Reads a `.oakpack`; it is refused whole with what is wrong. */
export const readPack = (_text: string): { pack: ReadPack } | { errors: string[] } => pending();
/** The file with this copy in it (`format` goes up when it needs it), in the place of an older one of the same name. */
export const withPackage = (_file: JsonObject, _pack: ReadPack): JsonObject => pending();
export const withoutPackage = (_file: JsonObject, _name: string): JsonObject => pending();
/** What of the package the file uses: what would stop having a look if it is taken away. */
export const packageUses = (_file: JsonObject, _name: string): number => pending();
/** Whether the copy is not the one that its fingerprint says. */
export const isChangedByHand = (_copy: PackageCopy): boolean => pending();
