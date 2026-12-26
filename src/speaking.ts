import { langFrom, uiLang } from '@engine/i18n/lang';
import type { OakLang } from './types.ts';

/** Runs `work`, which must be synchronous, with the engine speaking `lang`. */
export function speaking<T>(lang: OakLang, work: () => T): T {
  const before = uiLang();
  langFrom(() => lang);
  try {
    return work();
  } finally {
    langFrom(() => before);
  }
}
