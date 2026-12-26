import { z } from 'zod';
import { en, es } from 'zod/locales';
import { inLang } from '../i18n/lang.js';

const zodTexts = inLang(es().localeError, en().localeError);

/** Zod's own messages follow the language of the editor. */
z.config({ localeError: (issue) => zodTexts()(issue) });
