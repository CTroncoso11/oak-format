import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { iconBody, iconIndex, iconManifest, movedIcons, nodeIconCatalog } from './icon-libs.js';
import { MAX_NAME_LENGTH } from './icon-reader.js';
import { iconName, parseIconName } from './model/icons/index.js';

const OLD = JSON.parse(readFileSync(new URL('../../scripts/icon-old-names.json', import.meta.url), 'utf8')) as Record<string, string[]>;
const oldNames = Object.entries(OLD).flatMap(([lib, keys]) => keys.map((key) => `${lib}:${key}`));

describe('the names of the icons from before', () => {
  test('each one still draws an icon', () => {
    expect(oldNames).toHaveLength(3475);
    const lost = oldNames.filter((name) => {
      const ref = parseIconName(name);
      return !ref || !iconBody(ref) || !nodeIconCatalog.has(name);
    });
    expect(lost).toEqual([]);
  });

  test('a moved name goes to an icon that is there, in one step', () => {
    const now = new Set(iconManifest().libs.flatMap(({ id }) => (iconIndex(id)?.rows ?? []).map(([key]) => iconName({ lib: id, key }))));
    for (const [from, to] of Object.entries(movedIcons())) expect(now.has(to) && !now.has(from), `${from} to ${to}`).toBe(true);
  });

  test('a name that never was is still unknown', () => {
    expect(nodeIconCatalog.has('aws4:no-such-thing')).toBe(false);
  });
});

test('no library says that it comes from draw.io, and no icon has something that runs or loads', () => {
  for (const { id, licence } of iconManifest().libs) {
    expect(JSON.stringify(licence)).not.toMatch(/draw\.?io/i);
    for (const [key] of iconIndex(id)?.rows ?? []) expect(iconBody({ lib: id, key })?.body, `${id}:${key}`).not.toMatch(/<script|<foreignObject|<image|\son\w+=|href="(?!#)/i);
  }
});

test('the reader of the browser takes the name of every icon', () => {
  const names = [...oldNames, ...iconManifest().libs.flatMap(({ id }) => (iconIndex(id)?.rows ?? []).map(([key]) => iconName({ lib: id, key })))];
  expect(names.filter((name) => name.length > MAX_NAME_LENGTH)).toEqual([]);
});
