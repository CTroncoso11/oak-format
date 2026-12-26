import { drawLang } from '../words.js';
import { boxContentEn } from './en/box-content.js';
import { boxContentEs } from './es/box-content.js';

/** What the tables and the meters of the boxes write, in the language of the diagram. */
export const boxContentWords = (): typeof boxContentEs => (drawLang() === 'en' ? boxContentEn : boxContentEs);
