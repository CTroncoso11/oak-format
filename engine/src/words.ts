import { DRAWING_EN, TECH_TITLE_EN } from './i18n/en/drawing.js';
import type { DrawLang } from './model/kinds.js';

/* The words a drawing writes by itself (legends, status tags, the gantt header…), in the language of the diagram (`lang`). */

let spoken: DrawLang | undefined;
let ambient: () => DrawLang | undefined = () => undefined;

/** Where the language comes from outside `wordsIn`: the server keeps it for each drawing it makes at the same time. */
export const setAmbientLang = (read: () => DrawLang | undefined): void => {
  ambient = read;
};

/** Runs `fn`, which must be synchronous, with the words of this language. */
export function wordsIn<T>(lang: DrawLang | undefined, fn: () => T): T {
  const before = spoken;
  spoken = lang ?? 'es';
  try {
    return fn();
  } finally {
    spoken = before;
  }
}

/** The language of the diagram being drawn or measured. */
export const drawLang = (): DrawLang => spoken ?? ambient() ?? 'es';

/** The word of a list, or undefined: a person can call a box `toString`. */
const wordIn = (list: Readonly<Record<string, string>>, name: string): string | undefined => (Object.hasOwn(list, name) ? list[name] : undefined);

/** The title of a node: a generic technology is named in the language of the diagram, any other title stays as it is. */
export const titleWord = (title: string): string => (drawLang() === 'en' ? (wordIn(TECH_TITLE_EN, title) ?? title) : title);

/** One of the drawing's own words, given in Spanish, in the language of the diagram being drawn. */
export const word = (es: string): string => {
  if (drawLang() !== 'en') return es;
  return wordIn(DRAWING_EN, es) ?? es.split(' · ').map((part) => wordIn(DRAWING_EN, part) ?? part).join(' · ');
};
