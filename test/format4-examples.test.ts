import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { ENGINE } from '../build/engine.ts';
import { parse, render, stringify, validate } from '../src/index.ts';

const DIR = join(ENGINE, 'examples');

describe('rich examples of format 4', () => {
  test.each(readdirSync(DIR).filter((file) => file.startsWith('format4-')))('%s is right, draws without warnings and survives a round trip', async (file) => {
    const text = readFileSync(join(DIR, file), 'utf8');
    const { data, errors } = parse(text);
    expect(errors).toEqual([]);
    expect(await validate(text)).toEqual([]);
    expect(parse(stringify(data)).data).toEqual(data);
    for (const theme of ['light', 'dark'] as const) expect((await render(text, { theme, animated: true })).warnings).toEqual([]);
  });
});
