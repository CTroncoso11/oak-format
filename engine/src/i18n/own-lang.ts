import { uiLang } from './lang.js';

/** The language field of a new diagram: that of the editor. A diagram without one is in Spanish. */
export const ownLang = (): { lang?: 'en' } => (uiLang() === 'en' ? { lang: 'en' } : {});

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Data brought from another format, in the language of the editor; in a document of pages, each diagram. */
export function inOwnLang(data: unknown): unknown {
  if (!isRecord(data)) return data;
  if (!Array.isArray(data.pages)) return { ...ownLang(), ...data };
  const pages: readonly unknown[] = data.pages;
  return { ...data, pages: pages.map((page) => (isRecord(page) && isRecord(page.diagram) && !('file' in page.diagram) ? { ...page, diagram: { ...ownLang(), ...page.diagram } } : page)) };
}
