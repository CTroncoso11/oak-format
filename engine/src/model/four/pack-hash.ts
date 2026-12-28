import { sha256 } from '../../sha256.js';
import { isObject, type Json } from '../model.js';
import { PACKAGE_CONTENT_KEYS, type PackageContent, type PackageCopy } from './types.js';

/** JSON with the keys of every object in order, so the same content gives the same text in any program. */
function canonicalJson(value: Json): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (!isObject(value)) return JSON.stringify(value);
  const fields = Object.keys(value).sort().flatMap((key) => {
    const field: Json | undefined = value[key];
    return field === undefined ? [] : [`${JSON.stringify(key)}:${canonicalJson(field)}`];
  });
  return `{${fields.join(',')}}`;
}

/** SHA-256 of the content, without `order`, `hash` nor what tells about the package. */
export const packageHash = (copy: PackageContent): string => {
  const content = PACKAGE_CONTENT_KEYS.flatMap((key) => (copy[key] === undefined ? [] : [[key, copy[key]] as const]));
  return sha256(canonicalJson(Object.fromEntries(content)));
};

/** Whether the copy is not the one that its fingerprint says. */
export const isChangedByHand = (copy: PackageCopy): boolean => copy.hash !== undefined && copy.hash !== packageHash(copy);
