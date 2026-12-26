import { modelEn } from './en/model.js';
import { modelEs } from './es/model.js';
import { inLang } from './lang.js';

export const modelTexts = inLang(modelEs, modelEn);

export const MODEL_LANGS = [modelEs, modelEn] as const;

/** A table of texts that can be a constant: each read is answered in the language of that moment. */
export const liveTexts = <T extends object>(read: () => T): T => new Proxy(read(), { get: (_, key): unknown => Reflect.get(read(), key) });
