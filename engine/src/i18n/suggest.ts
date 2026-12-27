import { suggestEn } from './en/suggest.js';
import { suggestEs } from './es/suggest.js';
import { inLang } from './lang.js';

/** The short help beside each suggestion of the editor of `.oak`. */
export const suggestTexts = inLang(suggestEs, suggestEn);

/** Both languages, to find a thing by its Spanish and its English words. */
export const SUGGEST_LANGS = [suggestEs, suggestEn] as const;
