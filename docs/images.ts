import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { render } from '../dist/index.js';
import { ROOT, docPages, examplesOf, renderOptions, thumbs } from './examples.ts';
import { GALLERY_OPTIONS, galleryDrawings } from './gallery.ts';

/** Draws again every picture of the docs from the .oak block above it, and the small ones and the gallery from their files. The old ones go away only when all the new ones are ready. */
const drawn = new Map<string, string>();
for (const example of [...docPages().flatMap((page) => examplesOf(page)), ...thumbs()]) {
  if (example.picture) drawn.set(example.picture, (await render(example.text, renderOptions(example))).svg);
}
for (const { text, picture } of galleryDrawings()) drawn.set(picture, (await render(text, GALLERY_OPTIONS)).svg);
rmSync(join(ROOT, 'docs/images'), { recursive: true, force: true });
for (const [path, svg] of drawn) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, svg);
}
console.log(`${drawn.size} pictures in docs/images and gallery`);
