import type { DrawLang } from '../model/kinds.js';
import { chartEn } from './en/chart.js';
import { chartEs } from './es/chart.js';

/** By the language of the diagram for what is drawn, by the one of the interface for errors. */
export const chartTexts = (lang: DrawLang): typeof chartEs => (lang === 'en' ? chartEn : chartEs);
