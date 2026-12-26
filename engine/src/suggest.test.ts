import { describe, expect, it } from 'vitest';
import { suggest } from './suggest.js';

describe('suggest', () => {
  it.each([
    ['critco', '.x critico'],
    ['MARCA', 'marca'],
    ['mrca', 'marca'],
    ['marcaaa', 'marca'],
    ['xmarca', 'marca'],
    ['amrca', 'marca'],
    ['a', 'b'],
    ['', 'ab'],
  ])('finds for %j the closest of the names in %j', (word, names) => {
    expect(suggest(word, names.split(' '))).toContain(`«${names.split(' ').at(-1)}»`);
  });

  it.each([
    ['marcaaaa', 'marca'],
    ['', 'abc'],
    ['acram', 'marca'],
  ])('says nothing for %j, which is too far from %j', (word, name) => {
    expect(suggest(word, [name])).toBe('');
  });

  it('takes the first one of the closest', () => {
    expect(suggest('caso', ['cosa', 'casa', 'case'])).toContain('«casa»');
  });
});
