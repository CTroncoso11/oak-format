import type { DrawLang } from '../model/kinds.js';
import { chartEn } from './en/chart.js';
import { chartEs } from './es/chart.js';
import { uiLang } from './lang.js';

/** By the language of the diagram for what is drawn, by the one of the interface for errors. */
export const chartTexts = (lang: DrawLang): typeof chartEs => (lang === 'en' ? chartEn : chartEs);

/** A notice about the data of a chart: the editor says it, so it is not in the language of the diagram. */
export const chartNotice = (code: keyof typeof chartEs.warnings): string => `${code}: ${chartTexts(uiLang()).warnings[code]}`;
