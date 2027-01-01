import { langIn } from './texts.ts';
import type { MountOptions } from './types.ts';

/** The options an element can carry as attributes. */
export const OPTION_NAMES = ['theme', 'background', 'page', 'lang', 'controls', 'interactive', 'animated', 'steady'] as const satisfies readonly (keyof MountOptions)[];

const oneOf = <T extends string>(allowed: readonly T[], value: string | null): T | undefined => allowed.find((option) => option === value);

/** A word alone is yes, like any HTML attribute; `false` is no. */
const flag = (value: string | null): boolean | undefined => (value === null ? undefined : value !== 'false');

/** Reads the options from `theme`, `page`…, or with a prefix from `data-theme`, `data-page`… */
export function optionsOf(element: Element, prefix: '' | 'data-' = ''): MountOptions {
  const read = (name: (typeof OPTION_NAMES)[number]): string | null => element.getAttribute(prefix + name);
  const lang = read('lang');
  return {
    theme: oneOf(['light', 'dark', 'print'], read('theme')),
    background: oneOf(['solid', 'transparent'], read('background')),
    page: read('page') ?? undefined,
    lang: lang ? langIn(lang) : undefined,
    controls: flag(read('controls')),
    interactive: flag(read('interactive')),
    animated: flag(read('animated')),
    steady: flag(read('steady')),
  };
}
