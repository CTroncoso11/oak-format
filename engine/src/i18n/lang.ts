import { DRAW_LANGS, type DrawLang } from '../model/kinds.js';

/** Language of the interface: what the editor says, not what a diagram says (`lang` of the diagram). */
export type Lang = DrawLang;

/** The cookie with the reader's language: the page writes it and the server answers in it. */
export const LANG_COOKIE = 'oak-lang';

export const isLang = (value: string | undefined): value is Lang => DRAW_LANGS.some((lang) => lang === value);

/** In a page, the language its head script set on <html>; anywhere else, Spanish. */
const pageLang = (): Lang => {
  const lang = typeof document === 'undefined' ? undefined : document.documentElement.lang;
  return isLang(lang) ? lang : 'es';
};

let current: () => Lang = pageLang;

/** Says where the language comes from; a server has one per request. */
export function langFrom(source: () => Lang): void {
  current = source;
}

export const uiLang = (): Lang => current();

/**
 * The texts of one area: `const canvas = inLang(es, en)` and then `canvas().save`. The Spanish ones set the shape, so the
 * compiler refuses a missing translation. On a server call it while a request runs, never when a module loads.
 */
export const inLang =
  <T>(es: T, en: NoInfer<T>): (() => T) =>
  () =>
    uiLang() === 'en' ? en : es;
