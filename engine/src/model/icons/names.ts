import { stripMarks } from '../search.js';
import { OWN_PREFIX, ownSymbolId } from './own.js';
import { symbolMarkup } from './symbols.js';
import { ICON_LIB_IDS, type IconBody, type IconLibId, type IconRef } from './types.js';

export const ICON_KEY_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const LIB_IDS: ReadonlySet<string> = new Set<string>(ICON_LIB_IDS);

export function iconKeyOf(raw: string): string {
  return stripMarks(raw.toLowerCase())
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function parseIconName(name: string): IconRef | undefined {
  const at = name.indexOf(':');
  if (at <= 0) return undefined;
  const lib = name.slice(0, at);
  const key = name.slice(at + 1);
  if (!LIB_IDS.has(lib)) return undefined;
  if (!ICON_KEY_PATTERN.test(key)) return undefined;
  return { lib: lib as IconLibId, key };
}

export const VENDOR_PREFIX = 'cloud:';
export const BRAND_PREFIX = 'si:';

export type IconFamily = 'local' | 'vendor' | 'brand' | 'lib' | 'own';

/** Where an icon comes from, told by its name alone. */
export function iconFamily(name: string): IconFamily {
  if (name.startsWith(VENDOR_PREFIX)) return 'vendor';
  if (name.startsWith(BRAND_PREFIX)) return 'brand';
  if (name.startsWith(OWN_PREFIX)) return 'own';
  return parseIconName(name) ? 'lib' : 'local';
}

export const iconName = (ref: IconRef): string => `${ref.lib}:${ref.key}`;

export const iconSymbolId = (ref: IconRef): string => `ix-${ref.lib}--${ref.key}`;

/** The families whose icons bring their own colours and frame: they fill their place, without a tile behind. */
export const fillsTile = (family: IconFamily | undefined): boolean => family === 'lib' || family === 'own';

/** The symbol of an icon that is a free shape: one of a library or, with its drawn name, one of the file. */
export function shapeIconId(name: string): string | undefined {
  const ref = parseIconName(name);
  return ref ? iconSymbolId(ref) : ownSymbolId(name);
}

/** Unique library icon references in an SVG body, from `href="#ix-<lib>--<key>"`. */
export function iconRefsIn(svg: string): IconRef[] {
  const seen = new Set<string>();
  const out: IconRef[] = [];
  for (const match of svg.matchAll(/href="#ix-([a-z0-9-]+?)--([a-z0-9-]+)"/g)) {
    const lib = match[1] ?? '';
    const key = match[2] ?? '';
    if (!LIB_IDS.has(lib) || !ICON_KEY_PATTERN.test(key)) continue;
    const name = `${lib}:${key}`;
    if (seen.has(name)) continue;
    seen.add(name);
    out.push({ lib: lib as IconLibId, key });
  }
  return out;
}

export const iconSymbol = (ref: IconRef, body: IconBody): string => symbolMarkup(iconSymbolId(ref), body);
