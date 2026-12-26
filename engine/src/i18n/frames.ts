import { drawLang } from '../words.js';
import { framesEn } from './en/frames.js';
import { framesEs } from './es/frames.js';

/** What the drawing writes under itself, in the language of the diagram. */
export const frameWords = (): typeof framesEs => (drawLang() === 'en' ? framesEn : framesEs);
