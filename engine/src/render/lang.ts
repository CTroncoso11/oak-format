import type { DrawLang } from '../model/kinds.js';
import { platform } from '../platform/index.js';

export { drawLang, titleWord, word } from '../words.js';

/** Runs a renderer with the language its own words are written in. */
export const drawIn = <T>(lang: DrawLang | undefined, draw: () => T): T => platform.lang.run(lang ?? 'es', draw);
