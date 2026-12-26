import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import type { SimpleIcon } from 'simple-icons';
import { z } from 'zod';
import type { ResolvedIcon } from '../icons.js';
import { iconBody } from '../icon-libs.js';
import { BRAND_PREFIX, iconSymbol, iconSymbolId, parseIconName, VENDOR_PREFIX, type IconBody, type IconRef } from '../model/icons/index.js';
import type { LocalIcon } from '../local-icons.js';
import { WITHHELD_BRANDS, WITHHELD_VENDORS } from '../model/icons/withheld.js';
import { ROOT } from './root.js';
import type { PlatformIcons } from './types.js';

type SimpleIconsModule = Readonly<Record<string, unknown>>;

/** Simple Icons, required on first use so importing the platform does not load its whole catalog. */
function simpleIcons(): SimpleIconsModule {
  return createRequire(import.meta.url)('simple-icons') as SimpleIconsModule;
}

let brands: Map<string, SimpleIcon> | undefined;

/** The Simple Icons catalog by slug, without the logos that Oak does not carry, built lazily; shared with the brand search. */
export function brandMap(): Map<string, SimpleIcon> {
  brands ??= new Map(
    Object.values(simpleIcons())
      .filter((v): v is SimpleIcon => typeof v === 'object' && v !== null && 'slug' in v && 'path' in v)
      .filter((i) => !Object.hasOwn(WITHHELD_BRANDS, i.slug))
      .map((i) => [i.slug, i]),
  );
  return brands;
}

const VendorIconsSchema = z.record(z.string(), z.object({ viewBox: z.string(), body: z.string() }));
type VendorIcons = z.infer<typeof VendorIconsSchema>;

let vendor: VendorIcons | undefined;

/** Official product icons (Google Cloud, Azure, AWS), built by scripts/vendor-icons.ts. Always drawn in their own colors. */
export function vendorIcons(): VendorIcons {
  vendor ??= VendorIconsSchema.parse(JSON.parse(readFileSync(join(ROOT, 'assets', 'vendor-icons.json'), 'utf8')));
  return vendor;
}

let logos: VendorIcons | undefined;

/** Full-colour logos of the catalog's brands by Simple Icons slug, built by scripts/brand-logos.ts. */
function brandLogos(): VendorIcons {
  logos ??= VendorIconsSchema.parse(JSON.parse(readFileSync(join(ROOT, 'assets', 'brand-logos.json'), 'utf8')));
  return logos;
}

/** The `<symbol>` for one vendor or logo entry, or undefined when there is none. */
function colored(prefix: string, key: string, icons: VendorIcons): string | undefined {
  const icon = Object.hasOwn(icons, key) ? icons[key] : undefined;
  return icon ? `<symbol id="${prefix}-${key}" viewBox="${icon.viewBox}"><g fill="#000" stroke="none">${icon.body}</g></symbol>` : undefined;
}

/** The body of one library icon, or undefined when the key is not an own entry. */
function libraryBody(ref: IconRef): IconBody | undefined {
  const body = iconBody(ref);
  return body && Object.hasOwn(body, 'vb') && Object.hasOwn(body, 'body') ? body : undefined;
}

/** Turns the `ix-lib--key` id back into the library reference it came from. */
function refOfSymbolId(id: string): IconRef | undefined {
  return parseIconName(id.slice(3).replace('--', ':'));
}

/** The icon of Oak that is drawn for a logo that Oak does not carry. */
function inItsPlace(withheld: Readonly<Partial<Record<string, LocalIcon>>>, key: string): ResolvedIcon | undefined {
  const local = Object.hasOwn(withheld, key) ? withheld[key] : undefined;
  return local && { kind: 'local', id: `i-${local}` };
}

function resolve(name: string): ResolvedIcon | undefined {
  if (name.startsWith(VENDOR_PREFIX)) {
    const key = name.slice(VENDOR_PREFIX.length);
    return Object.hasOwn(vendorIcons(), key) ? { kind: 'vendor', id: `vi-${key}` } : inItsPlace(WITHHELD_VENDORS, key);
  }
  if (name.startsWith(BRAND_PREFIX)) {
    const slug = name.slice(BRAND_PREFIX.length);
    const instead = inItsPlace(WITHHELD_BRANDS, slug);
    if (instead) return instead;
    const icon = brandMap().get(slug);
    return icon
      ? {
          kind: 'brand',
          id: `si-${icon.slug}`,
          hex: `#${icon.hex}`,
          path: icon.path,
          title: icon.title,
          ...(Object.hasOwn(brandLogos(), icon.slug) ? { logo: `sl-${icon.slug}` } : {}),
        }
      : undefined;
  }
  const ref = parseIconName(name);
  if (ref && libraryBody(ref)) return { kind: 'lib', id: iconSymbolId(ref), ref };
  return undefined;
}

function symbol(id: string): string | undefined {
  if (id.startsWith('si-')) {
    const icon = brandMap().get(id.slice(3));
    return icon ? `<symbol id="si-${icon.slug}" viewBox="0 0 24 24"><path d="${icon.path}" fill="currentColor"/></symbol>` : undefined;
  }
  if (id.startsWith('vi-')) return colored('vi', id.slice(3), vendorIcons());
  if (id.startsWith('sl-')) return colored('sl', id.slice(3), brandLogos());
  if (id.startsWith('ix-')) {
    const ref = refOfSymbolId(id);
    const body = ref ? libraryBody(ref) : undefined;
    return ref && body ? iconSymbol(ref, body) : undefined;
  }
  return undefined;
}

/** The Node icon store behind `platform.icons`: brand, vendor and library icons read lazily from disk. */
export const nodeIcons: PlatformIcons = { resolve, symbol };
