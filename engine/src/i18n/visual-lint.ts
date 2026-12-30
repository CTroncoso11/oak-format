import { visualLintEn } from './en/visual-lint.js';
import { visualLintEs } from './es/visual-lint.js';
import { inLang } from './lang.js';

/** What the visual linter says to a person. */
export const visualLintTexts = inLang(visualLintEs, visualLintEn);
