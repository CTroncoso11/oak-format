import { iconRefsIn, iconSymbolId, type IconRef } from './model/icons/index.js';
import { ownSymbolId } from './model/icons/own.js';
import { platform } from './platform/index.js';
import { LOCAL_ICONS } from './local-icons.js';

export { LOCAL_ICONS, type LocalIcon } from './local-icons.js';

const LOCAL = new Set<string>(LOCAL_ICONS);

export { VENDOR_PREFIX } from './model/icons/index.js';

export type ResolvedIcon =
  | { kind: 'local'; id: string }
  | { kind: 'brand'; id: string; hex: string; path: string; title: string; logo?: string }
  | { kind: 'vendor'; id: string }
  | { kind: 'lib'; id: string; ref: IconRef }
  | { kind: 'own'; id: string };

export function resolveIcon(name: string): ResolvedIcon | undefined {
  if (LOCAL.has(name)) return { kind: 'local', id: `i-${name}` };
  const own = ownSymbolId(name);
  return own === undefined ? platform.icons.resolve(name) : { kind: 'own', id: own };
}

export const isIconName = (name: string): boolean => resolveIcon(name) !== undefined;

/** Symbols for every brand, vendor or library icon referenced in an SVG body. */
export function iconSymbols(svgBody: string): string {
  const refs = (prefix: string): Set<string> => new Set([...svgBody.matchAll(new RegExp(`href="#${prefix}-([a-z0-9_-]+)"`, 'g'))].map((m) => m[1] ?? ''));
  const ids = [
    ...[...refs('si')].map((slug) => `si-${slug}`),
    ...[...refs('vi')].map((key) => `vi-${key}`),
    ...[...refs('sl')].map((key) => `sl-${key}`),
    ...iconRefsIn(svgBody).map(iconSymbolId),
  ];
  return ids.map((id) => platform.icons.symbol(id)).filter((s): s is string => s !== undefined).join('');
}
