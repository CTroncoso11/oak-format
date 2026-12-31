import type { Platform } from '@engine/platform/types';
import { names } from 'virtual:oak-icon-names';

const nothing = (): never => {
  throw new Error('oak-format/editor only reads texts: the drawings are in oak-format and in oak-format/embedded.');
};

const known = new Map<string, ReadonlySet<string>>();

/** Whether the engine has a file with this icon. */
function hasIcon(name: string): boolean {
  const colon = name.indexOf(':');
  const family = name.slice(0, Math.max(0, colon));
  if (!Object.hasOwn(names, family)) return false;
  const icons = known.get(family) ?? new Set(names[family]?.split(' '));
  known.set(family, icons);
  return icons.has(name.slice(colon + 1));
}

/** Takes the place of the engine's Node platform. Reading a text only asks whether an icon exists, so every one is the same box. */
export const platform: Platform = {
  theme: nothing,
  icons: { resolve: (name) => (hasIcon(name) ? { kind: 'local', id: 'i-box' } : undefined), symbol: () => undefined },
  elk: nothing,
  lang: { run: (_lang, draw) => draw(), current: () => undefined },
  files: { read: nothing, resolve: nothing },
};
