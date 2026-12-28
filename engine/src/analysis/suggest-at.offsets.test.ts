import { afterEach, describe, expect, it } from 'vitest';
import { DIAGRAM_TYPES } from '../dsl/vocab.js';
import { langFrom, type Lang } from '../i18n/lang.js';
import { exampleTexts } from '../test-utils/examples.js';
import { FOUR_TEXTS } from '../test-utils/four-files.js';
import { HOSTILE_TEXTS, ODD_TEXTS, PROTOTYPE_NAMES } from '../test-utils/hostile.js';
import { suggestAt } from './suggest-at.js';
import type { Suggestions } from './types.js';

const HELP_MAX = 30;
const ITEMS_MAX = 60;

/** What is wrong with what is offered at an offset, if anything is. */
function wrongWith(text: string, offset: number, { from, to, prefix, items, brands }: Suggestions): string | undefined {
  if (from > offset || to < offset || text.slice(from, to).includes('\n')) return 'the range';
  if (!text.slice(from, offset).endsWith(prefix)) return 'the prefix';
  if (items.length > ITEMS_MAX || (items.length === 0 && brands === undefined)) return `${items.length} items`;
  if (new Set(items.map(({ label }) => label)).size < items.length) return 'the same label twice';
  const odd = items.find(({ insert, help, back = 0 }) => help === '' || help.length > HELP_MAX || insert === '' || back < 0 || back > insert.length);
  return odd && `the item ${JSON.stringify(odd)}`;
}

describe('suggestAt at every offset of the examples', () => {
  afterEach(() => langFrom(() => 'es'));

  it.each<[Lang, step: number]>([
    ['es', 1],
    ['en', 7],
  ])('never throws, and says where each thing goes: %s, one of each %i', (lang, step) => {
    langFrom(() => lang);
    const wrong: string[] = [];
    for (const [name, text] of [...exampleTexts(), ...FOUR_TEXTS])
      for (let offset = 0; offset <= text.length; offset += step) {
        const found = suggestAt(text, offset);
        const what = found && wrongWith(text, offset, found);
        if (what) wrong.push(`${name}:${offset}: ${what}`);
      }
    expect(wrong).toEqual([]);
  }, 60_000);

  it('never throws with odd words, nor while a file is being written', () => {
    const texts = [...HOSTILE_TEXTS, ...ODD_TEXTS, ...PROTOTYPE_NAMES].flatMap((word) => [word, `${word}\n${word}`, `${word} "${word}"\n  ${word} `, ...DIAGRAM_TYPES.map((type) => `${type} format 4\npackage acme/${word} 1\n  value ${word} "x"\n  template ${word} [${word}: 1]\ntemplate ${word} [as: ${word}]\neffect ${word} target\n  set ${word}\n${word} "{{${word}}}" [as: ${word}, class: ${word}]\nrun ${word} on `), ...DIAGRAM_TYPES.map((type) => `${type} format 3\ndataset ${word} "x"\n  columns ${word} text\n${word} "${word}" [${word}: ${word}, icon: ${word}, data: ${word}]\n${word} -> ${word}\nupdate ${word} [${word}: `)]);
    for (const [, text] of [...exampleTexts(), ...FOUR_TEXTS]) for (let end = 0; end <= text.length; end += 97) texts.push(text.slice(0, end));
    for (const text of texts) {
      expect(() => suggestAt(text, text.length)).not.toThrow();
      expect(() => suggestAt(text, text.lastIndexOf('\n') + 1)).not.toThrow();
    }
    for (const offset of [-1, NaN, 99]) expect(() => suggestAt('flow', offset)).not.toThrow();
  });

  it.each<Lang>(['es', 'en'])('explains every word of the language that it offers: %s', (lang) => {
    langFrom(() => lang);
    const bare = new Set<string>();
    for (const [, text] of [...exampleTexts(), ...FOUR_TEXTS])
      for (const place of ['', '  ', 'package a/b 1 [', 'package a/b 1 [license: ', 'package a/b 1\n  ', 'package a/b 1\n  palette ', 'motion m 1s [', 'motion m 1s [burstFigure: ', 'template t [', 'style .z [', 'x "X" [', 'a -> b [', 'shape s rect "S" [', 'set a [']) {
        const now = `${text}\n${place}`;
        for (const { label, help, picture } of suggestAt(now, now.length)?.items ?? []) if (help === label && picture.kind === 'glyph') bare.add(label);
      }
    expect([...bare]).toEqual([]);
  });
});
