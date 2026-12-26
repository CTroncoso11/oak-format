import { expect, it } from 'vitest';
import { renderDiagram } from './render/index.js';
import { readDiagram } from './read-diagram.js';
import { titleWord, word, wordsIn } from './words.js';

it('a word with the name of something that every object has stays as it is', () => {
  for (const name of ['toString', 'constructor', '__proto__', 'hasOwnProperty']) {
    expect(wordsIn('en', () => [titleWord(name), word(name), word(`${name} · x`)])).toEqual([name, name, `${name} · x`]);
  }
});

it.each(['architecture', 'flow'])('draws in English a box of %s called toString', async (type) => {
  const nodes = ['toString', 'constructor'].map((id) => ({ id, title: id, label: id }));
  const { svg } = await renderDiagram(readDiagram({ type, lang: 'en', nodes, edges: [] }).spec);
  expect(svg).toContain('toString');
  expect(svg).not.toContain('native code');
});
