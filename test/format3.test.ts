import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { ENGINE } from '../build/engine.ts';
import { parse, render, stringify, validate } from '../src/index.ts';
import { SECRET } from './texts.ts';

describe('files with format 3', () => {
  const files = readdirSync(join(ENGINE, 'examples')).filter((file) => file.endsWith('.oak'));
  const texts = files.map((file) => [file, readFileSync(join(ENGINE, 'examples', file), 'utf8')] as const).filter(([, text]) => /^\S.* format 3$/m.test(text));

  test('there are some', () => expect(texts.length).toBeGreaterThan(8));

  test.each(texts)('%s: is read, written, checked and drawn', async (_file, text) => {
    const { data, errors } = parse(text);
    expect(errors).toEqual([]);
    expect(parse(stringify(data)).data).toEqual(data);
    expect(await validate(text)).toEqual([]);
    expect((await render(text)).svg).toContain('<svg');
  });

  test('a private value is not in an image', async () => {
    const text = `architecture right format 3\npacket p "P" [open: always]\n  token: "${SECRET}" [private]\na "A"\nb "B"\na -> b [body: order]\nanimate scene\n  step : "Go"\n    send p a -> b\nbody order json """\n{ "token": "${SECRET}" }\n"""\n`;
    expect((await render(text)).svg).not.toContain(SECRET);
    expect((await render(text, { animated: true })).svg).not.toContain(SECRET);
  });
});
