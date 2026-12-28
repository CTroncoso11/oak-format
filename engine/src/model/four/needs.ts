import { OWN_PREFIX } from '../icons/own.js';
import { isPackageRef } from '../look/table.js';
import { placeholdersIn, type Ref } from './refs.js';
import type { Shelves } from './shelves.js';

export interface Need {
  list: keyof Shelves;
  /** `critical`, or `brand.critical`. */
  name: string;
}

/** The definitions that a name of a file, or a text with values, asks for. They may not exist. */
export function needsOf({ kind, value }: Ref, { palette }: Shelves): Need[] {
  if (kind === 'text') return placeholdersIn(value).map((name) => ({ list: 'values', name }));
  if (kind === 'paint') return [{ list: palette.find(value) ? 'palette' : 'colors', name: value }];
  if (kind !== 'icons') return [{ list: kind, name: value }];
  const name = value.startsWith(OWN_PREFIX) ? value.slice(OWN_PREFIX.length) : value;
  return name !== value || isPackageRef(name) ? [{ list: 'icons', name }] : [];
}
