import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { packedPictures, sourcePictures } from '../build/doc-pictures.ts';

/*
 * tsx scripts/pack-docs.ts pack | restore
 *
 * The npm package does not carry the pictures of the guide. While npm makes it, the pages link to those of the web.
 * GitHub and the web need the links of the repository, so they come back after.
 */
const change = { pack: packedPictures, restore: sourcePictures }[process.argv[2] ?? ''];
if (change === undefined) throw new Error('Say pack or restore.');
const DOCS = join(import.meta.dirname, '../docs');

for (const lang of ['en', 'es']) {
  for (const page of readdirSync(join(DOCS, lang), { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.md'))) {
    const path = join(DOCS, lang, page);
    const text = readFileSync(path, 'utf8');
    const now = change(text, page.split(/[\\/]/).length);
    if (now !== text) writeFileSync(path, now);
  }
}
