import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ENGINE } from '../build/engine.ts';

const NOT_OAK = new Set(['code-map.json', 'pages.json']);

export const isUsedExample = (file: string): boolean => /\.(?:json|oak)$/.test(file) && !NOT_OAK.has(file);

type Example = readonly [name: string, text: string];

const examplesIn = (extension: '.json' | '.oak'): Example[] =>
  readdirSync(join(ENGINE, 'examples'))
    .filter((file) => file.endsWith(extension) && isUsedExample(file))
    .map((file) => [file.replace(extension, ''), readFileSync(join(ENGINE, 'examples', file), 'utf8')]);

/** The engine's own examples as .oak text: one or more of every type. */
export const engineExamples = (stringify: (data: unknown) => string): Example[] =>
  examplesIn('.json').map(([name, text]) => [name, stringify(JSON.parse(text))]);

/** The engine's own examples that move, as they are and with another preset. */
export const movingExamples = (): Example[] =>
  examplesIn('.oak')
    .filter(([, text]) => /^animate /m.test(text))
    .flatMap(([name, text]) => [[name, text], [`${name}, with build`, text.replace(/^animate \w+/m, 'animate build')]]);
