import { drawLang } from '../words.js';
import { topicEn } from './en/topic.js';
import { topicEs } from './es/topic.js';
import { inLang } from './lang.js';

/** What the reader and the schema say, in the language of the person. */
export const topicTexts = inLang(topicEs, topicEn);

/** What the drawing writes, in the language of the diagram. */
export const topicWords = (): typeof topicEs.words => (drawLang() === 'en' ? topicEn.words : topicEs.words);
