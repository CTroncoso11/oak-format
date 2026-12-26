import { sceneTexts } from '../../i18n/scene.js';
import { LOOK_NAME } from '../../specs/color.js';
import { ICON_BYTES_MAX } from '../limits.js';

/* The icons that a file brings itself, by their names. Their text is read in own-svg.ts. */

/** `[icon: own:caja]` is the icon `caja` of the file. */
export const OWN_PREFIX = 'own:';

/** The name in the file of an own icon, or undefined for any other icon. */
export function ownIconKey(icon: unknown): string | undefined {
  if (typeof icon !== 'string' || !icon.startsWith(OWN_PREFIX)) return undefined;
  const key = icon.slice(OWN_PREFIX.length);
  return LOOK_NAME.test(key) ? key : undefined;
}

/** Whether it is an own icon by its form; the file may not have it. */
export const isOwnIcon = (icon: unknown): icon is `${typeof OWN_PREFIX}${string}` => ownIconKey(icon) !== undefined;

/** The names that a drawing gives to its symbols: `drawnIconName` makes them from the content of the icons. */
const SYMBOL_ID = 'oi-[0-9a-f]{16}';
const DRAWN_NAME = new RegExp(`^${OWN_PREFIX}(${SYMBOL_ID})$`);

/** The id of the symbol of an own icon that has its drawn name; none for the name that a person wrote. */
export const ownSymbolId = (name: string): string | undefined => DRAWN_NAME.exec(name)?.[1];

/** The symbols of own icons that a drawing refers to. */
export const ownSymbolsIn = (svg: string): Set<string> => new Set([...svg.matchAll(new RegExp(`href="#(${SYMBOL_ID})"`, 'g'))].map((m) => m[1] ?? ''));

export const iconBytes = (svg: string): number => new TextEncoder().encode(svg).length;

/** What is wrong with the text of an own icon before it is read, or undefined. */
export function iconTextProblem(svg: unknown): string | undefined {
  if (typeof svg !== 'string' || !/^\s*</.test(svg)) return sceneTexts().iconText;
  return iconBytes(svg) > ICON_BYTES_MAX ? sceneTexts().iconTooBig(ICON_BYTES_MAX / 1024) : undefined;
}
