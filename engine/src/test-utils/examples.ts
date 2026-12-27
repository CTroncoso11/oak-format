import { readFileSync, readdirSync } from 'node:fs';
import { toOak } from '../dsl/index.js';

const DIR = new URL('../../examples/', import.meta.url);

/** Every example of the engine as `.oak` text, by the name of its file. */
export function exampleTexts(): [name: string, text: string][] {
  return readdirSync(DIR)
    .filter((name) => /\.(?:oak|json)$/.test(name))
    .map((name) => {
      const text = readFileSync(new URL(name, DIR), 'utf8').replaceAll('\r\n', '\n');
      return [name, name.endsWith('.oak') ? text : toOak(JSON.parse(text))];
    });
}
