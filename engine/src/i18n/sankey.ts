import { drawLang } from '../words.js';
import { sankeyEn } from './en/sankey.js';
import { sankeyEs } from './es/sankey.js';
import { inLang } from './lang.js';

/** What the reader and the schema say, in the language of the person. */
export const sankeyTexts = inLang(sankeyEs, sankeyEn);

/** What the drawing writes, in the language of the diagram. */
export const sankeyWords = (): typeof sankeyEs => (drawLang() === 'en' ? sankeyEn : sankeyEs);
