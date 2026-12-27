import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { packedPictures, sourcePictures } from '../build/doc-pictures.ts';

const DOCS = join(import.meta.dirname, '../docs');
const pages = ['en', 'es'].flatMap((lang) =>
  readdirSync(join(DOCS, lang), { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.md'))
    .map((file) => ({ name: `${lang}/${file}`, depth: file.split(/[\\/]/).length, text: readFileSync(join(DOCS, lang, file), 'utf8') })),
);

describe('the pictures of the guide in the npm package', () => {
  test('no page links to a picture that the package does not have', () => {
    const packed = pages.map(({ text, depth }) => packedPictures(text, depth));
    expect(packed.join('').match(/\]\(https:\/\/openarchkit\.dev\/docs\/images\//g)?.length).toBeGreaterThan(100);
    expect(packed.filter((page) => /\]\((?:\.\.\/)+images\//.test(page))).toEqual([]);
  });

  test('each page comes back as it was', () => {
    for (const { name, text, depth } of pages) expect(sourcePictures(packedPictures(text, depth), depth) === text, name).toBe(true);
  });
});
