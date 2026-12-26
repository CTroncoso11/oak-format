import { decimalsOf, formatNumber } from '../../render/chart-common.js';
import type { DrawLang } from '../../model/kinds.js';
import type { CountAction } from '../../model/scene/data.js';
import { wordsIn } from '../../words.js';
import { lastWhere } from '../last.js';

type Written = Pick<CountAction, 'from' | 'to' | 'before' | 'after'>;

/** A number of a count, with the separators of the language of the diagram and the decimals of its ends. */
export function countText({ from, to, before = '', after = '' }: Written, value: number, lang: DrawLang | undefined): string {
  const written = wordsIn(lang, () => formatNumber(value, Math.max(decimalsOf(from), decimalsOf(to))));
  return written.startsWith('−') ? `−${before}${written.slice(1)}${after}` : `${before}${written}${after}`;
}

const NUMBER = /[−-]?\d+(?:[.,]\d+)*/g;
const SEPARATORS: Readonly<Record<DrawLang, { thousands: string; decimal: string }>> = { es: { thousands: '.', decimal: ',' }, en: { thousands: ',', decimal: '.' } };

function valueOf(written: string, lang: DrawLang | undefined): number {
  const { thousands, decimal } = SEPARATORS[lang ?? 'es'];
  return Number(written.replace('−', '-').split(thousands).join('').replace(decimal, '.'));
}

/** The number of a title that a count changes: the one that it starts from or goes to, or else the last one. */
function numberIn(title: string, { from, to }: Written, lang: DrawLang | undefined): { start: number; end: number } | undefined {
  const found = [...title.matchAll(NUMBER)].map(({ 0: text, index }) => ({ start: index, end: index + text.length, value: valueOf(text, lang) }));
  return lastWhere(found, ({ value }) => value === from) ?? lastWhere(found, ({ value }) => value === to) ?? found.at(-1);
}

/** What goes before the number, without what `before` writes again. */
function headOf(lead: string, before: string): string {
  const [words, own] = [lead.trim().toLowerCase(), before.trim().toLowerCase()];
  if (own === '') return lead;
  if (own.includes(words)) return '';
  return words.endsWith(own) ? lead.trimEnd().slice(0, -own.length) : lead;
}

/** What goes after the number, without what `after` writes again: `pedidos` goes whole with `pedido`. */
function tailOf(rest: string, after: string): string {
  const [words, own] = [rest.trimStart(), after.trim()];
  return own === '' || !words.toLowerCase().startsWith(own.toLowerCase()) ? rest : words.slice(own.length).replace(/^\p{L}+/u, '');
}

/** The title of a piece while it counts: only its number changes, and one without a number keeps its words before it. */
export function countTitle(action: Written, title: string, lang: DrawLang | undefined): (value: number) => string {
  const { before = '', after = '' } = action;
  const found = numberIn(title, action, lang);
  const head = headOf(title.slice(0, found?.start), before);
  const tail = found ? tailOf(title.slice(found.end), after) : '';
  const gap = found || head === '' || /\s$/.test(head) || /^\s/.test(before) ? '' : ' ';
  return (value) => `${head}${gap}${countText(action, value, lang)}${tail}`;
}
