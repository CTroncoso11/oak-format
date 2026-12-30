import { isObject, type Json, type JsonObject } from '../model.js';
import { neededFormat, withFormat } from '../look/format.js';
import { FORMAT_FOUR } from '../look/rules.js';
import type { PackageContent, PackageCopy } from './types.js';

export { isChangedByHand, packageHash } from './pack-hash.js';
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
export interface ReadPack {
  name: string;
  copy: PackageCopy;
}

const orderOf = (copy: Json | undefined): number => (isObject(copy) && typeof copy.order === 'number' ? copy.order : 0);

/** The file with this copy in it (`format` goes up when it needs it), in the place of an older one of the same name. */
export function withPackage(file: JsonObject, { name, copy }: ReadPack): JsonObject {
  const packages = isObject(file.packages) ? file.packages : {};
  const order = Object.hasOwn(packages, name) ? orderOf(packages[name]) : Math.max(0, ...Object.values(packages).map(orderOf)) + 1;
  // The styles of a package can dress what only a later format has.
  const needed = Math.max(FORMAT_FOUR, neededFormat({ packages: { [name]: { ...copy } } }) ?? 0);
  return { ...withFormat(file, needed), packages: { ...packages, [name]: { ...copy, order } } };
}

/** The same file when it does not have the package. */
export function withoutPackage(file: JsonObject, name: string): JsonObject {
  if (!isObject(file.packages) || !Object.hasOwn(file.packages, name)) return file;
  const { packages, ...rest } = file;
  const others = Object.entries(packages).filter(([key]) => key !== name);
  return others.length === 0 ? rest : { ...rest, packages: Object.fromEntries(others) };
}
