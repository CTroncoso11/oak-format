import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { RenderOptions } from '../src/types.ts';
import { ROOT } from './examples.ts';

export interface GalleryDrawing {
  name: string;
  text: string;
  /** Absolute path of the picture, beside its text. */
  picture: string;
}

const FOLDER = join(ROOT, 'gallery');

export const GALLERY_OPTIONS: RenderOptions = { lang: 'en', theme: 'light', animated: true, background: 'solid' };

/** The big diagrams of the README, in English only. */
export const galleryDrawings = (): GalleryDrawing[] =>
  readdirSync(FOLDER)
    .filter((file) => file.endsWith('.oak'))
    .map((file) => ({
      name: file.replace(/\.oak$/, ''),
      text: readFileSync(join(FOLDER, file), 'utf8').replaceAll('\r\n', '\n'),
      picture: join(FOLDER, file.replace(/\.oak$/, '.svg')),
    }));
