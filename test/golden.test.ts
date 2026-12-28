import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { render } from '../src/index.ts';
import { GOLDEN_JSON, GOLDEN_SVGS, SAMPLES, goldenFiles, hashesOf, type GoldenDrawing } from './golden/render.ts';

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isDrawing = (value: unknown): value is GoldenDrawing =>
  isObject(value) && typeof value.light === 'string' && typeof value.dark === 'string' && (value.animated === undefined || typeof value.animated === 'string');

function expectedDrawings(): Record<string, GoldenDrawing> {
  const parsed: unknown = JSON.parse(readFileSync(GOLDEN_JSON, 'utf8'));
  if (!isObject(parsed)) throw new Error('test/golden/drawings.json is not an object');
  const out: Record<string, GoldenDrawing> = {};
  for (const [name, value] of Object.entries(parsed)) {
    if (!isDrawing(value)) throw new Error(`test/golden/drawings.json: bad drawing for ${name}`);
    Object.defineProperty(out, name, { value, enumerable: true, configurable: true, writable: true });
  }
  return out;
}

const files = goldenFiles();
const expected = expectedDrawings();

describe('the golden drawings of formats 1, 2 and 3', () => {
  test('there are at least 45 files and every one has its drawing', () => {
    expect(files.length).toBeGreaterThanOrEqual(45);
    expect(Object.keys(expected).sort()).toEqual(files.map(({ name }) => name));
  });

  test.each(files.map(({ name, text }) => [name, text] as const))('%s draws the same bytes as origin/main', async (name, text) => {
    const want = expected[name];
    expect(want, `${name} is missing in test/golden/drawings.json`).toBeDefined();
    if (want === undefined) return;
    const { hashes } = await hashesOf(render, text);
    expect(hashes.light, `${name}: the light drawing changed`).toBe(want.light);
    expect(hashes.dark, `${name}: the dark drawing changed`).toBe(want.dark);
    expect(hashes.animated, `${name}: the animated drawing changed`).toBe(want.animated);
  });

  test.each(SAMPLES)('%s keeps its whole SVG', async (name) => {
    const file = files.find((candidate) => candidate.name === name);
    expect(file, `${name} is missing in test/golden/files`).toBeDefined();
    if (file === undefined) return;
    const { light } = await hashesOf(render, file.text);
    const kept = readFileSync(join(GOLDEN_SVGS, name.replace(/\.oak$/, '.svg')), 'utf8');
    expect(light, `${name}: the whole SVG in test/golden/svgs changed`).toBe(kept);
  });
});
