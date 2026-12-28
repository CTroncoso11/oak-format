import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { symbolOf } from '../../scripts/icon-svg.js';

const ICONS = join(import.meta.dirname, '../../engine/assets/icons');
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

function bodiesIn(dir: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const file of readdirSync(join(ICONS, dir)).filter((name) => name.startsWith('bodies-') && name.endsWith('.json'))) {
    const parsed: unknown = JSON.parse(readFileSync(join(ICONS, dir, file), 'utf8'));
    if (!isObject(parsed) || !isObject(parsed.icons)) continue;
    for (const [key, value] of Object.entries(parsed.icons)) {
      if (isObject(value) && typeof value.body === 'string') found.set(key, value.body);
    }
  }
  return found;
}

const libraries = readdirSync(ICONS, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? [entry.name] : []));

describe('the library icons', () => {
  test('every reference points to a piece that the same icon has', () => {
    const broken: string[] = [];
    for (const lib of libraries) {
      for (const [key, body] of bodiesIn(lib)) {
        const ids = new Set([...body.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1] ?? ''));
        const refs = [...body.matchAll(/(?:url\(#|href="#)([^)"]+)/g)].map((match) => match[1] ?? '');
        const missing = [...new Set(refs)].filter((id) => !ids.has(id));
        if (missing.length > 0) broken.push(`${lib}:${key} -> ${missing.join(', ')}`);
      }
    }
    expect(broken).toEqual([]);
  });

  test('the script takes away a clip that the file of the owner does not have', () => {
    const file = (id: string): string =>
      `<svg viewBox="0 0 18 18"><defs><clipPath id="here"><rect width="9" height="9"/></clipPath></defs><g clip-path="url(#${id})"><path d="M0 0h9"/></g></svg>`;
    expect(symbolOf(file('lost'), 'ix').body).toContain('<g><path');
    expect(symbolOf(file('here'), 'ix').body).toContain('<g clip-path="url(#ix-0)"><path');
  });
});
