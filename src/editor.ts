import './no-eval.ts';
import { analyze as analyzeText } from '@engine/analysis/analyze';
import { knownNames as namesFor } from '@engine/analysis/names';
import { suggestAt as suggestIn } from '@engine/analysis/suggest-at';
import { tonesOf as tonesIn } from '@engine/analysis/tones';
import { parseOak as readText, toOak as writeText } from '@engine/dsl/index';
import { inLang, langFrom as speakAs } from '@engine/i18n/lang';
import type { Analysis, Fix, Json, JsonObject, OakResult, Suggestions, ToneToken } from './editor-types.ts';
import type { OakLang } from './types.ts';

export { isOakFence, isOakText, pagesOf, readBlock, type BlockSource, type OakPage } from './blocks.ts';
export { brandSuggestions, searchBrands, type Brand } from './brands.ts';
export type * from './editor-types.ts';
export type { OakLang } from './types.ts';

/** Says where the language of the messages, the helps and the labels comes from. Without it, the one of the page (`<html lang>`), else Spanish. */
export function langFrom(source: () => OakLang): void {
  speakAs(source);
}

/** All that is wrong in a text, with what puts it right, and the part of it that can be drawn. It never throws. */
export const analyze = (text: string): Analysis => analyzeText(text, 'oak');

/** What can go at an offset of the text, the best first. Undefined when there is nothing useful to say. */
export const suggestAt = (text: string, offset: number): Suggestions | undefined => suggestIn(text, offset);

/** The colour of each piece of a text, line by line. The list of a line that did not change is the same object, so do not write in it. */
export const tonesOf = (text: string): readonly (readonly ToneToken[])[] => tonesIn(text);

/** Reads a text into a plain object, and tells where each part of it comes from. It never throws. */
export const parseOak = (text: string): OakResult => readText(text);

/** Writes a diagram, or what `analyze` can draw of it, as text. Throws if `data` is not a diagram. */
export const toOak = (data: unknown): string => writeText(data);

/** The names that the field of a path could have; undefined when the field names nothing. A page takes the `format` of its file. */
export const knownNames = (diagram: JsonObject, path: (string | number)[], format: Json | undefined = diagram.format): readonly string[] | undefined => namesFor(diagram, path, format);

const fixTexts = inLang(
  {
    use: (word: string) => `Usar ${word}`,
    create: (name: string) => `Crear ${name}`,
    close: (text: string) => `Cerrar con ${text}`,
    add: (text: string) => `Agregar ${text}`,
    remove: 'Quitar',
  },
  {
    use: (word) => `Use ${word}`,
    create: (name) => `Create ${name}`,
    close: (text) => `Close with ${text}`,
    add: (text) => `Add ${text}`,
    remove: 'Remove',
  },
);

/** What the button of a fix says. */
export function fixLabel(fix: Fix): string {
  const texts = fixTexts();
  switch (fix.kind) {
    case 'use':
      return texts.use(fix.word);
    case 'create':
      return texts.create(fix.name);
    case 'close':
      return texts.close(fix.text.trim());
    case 'add':
      return texts.add(fix.text.trim());
    case 'remove':
      return texts.remove;
  }
}

export interface OpenOptions {
  /** Also opens while a word is being written, until it is whole. Default: false, for an editor that filters its open list by itself. */
  whileWriting?: boolean;
}

/** After these, something must follow. A space alone is also the start of a free text. */
const MUST_FOLLOW = /(?:[[:,>]|\{\{)\s*$/;

/**
 * Whether the list of `suggestAt` opens without being asked for. Enter takes what the list marks, so it stays closed where a
 * person may only want another line.
 */
export function opensAlone(text: string, offset: number, { prefix, items }: Suggestions, { whileWriting = false }: OpenOptions = {}): boolean {
  if (prefix !== '') return whileWriting && !items.some(({ label }) => label === prefix);
  return MUST_FOLLOW.test(text.slice(text.lastIndexOf('\n', offset - 1) + 1, offset));
}
