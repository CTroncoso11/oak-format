import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../../platform/root.js';
import { C4_LOOKS, ZONE_LOOKS } from './element-look.js';

const library = readFileSync(join(ROOT, 'assets', 'types', 'library.css'), 'utf8');
const theme = readFileSync(join(ROOT, 'assets', 'theme.css'), 'utf8');

describe('element look', () => {
  it('keeps the colours of the canvas style sheets', () => {
    const token = (name: string): string | undefined => new RegExp(`--${name}: (#[0-9A-Fa-f]{6})`).exec(theme)?.[1];
    const classes = { person: 'c4-person', 'external-person': 'c4-ext-person', system: 'c4-system', 'external-system': 'c4-ext-system', container: 'c4-container', component: 'c4-component', boundary: 'c4-boundary' };
    for (const [kind, cls] of Object.entries(classes)) {
      const rule = new RegExp(`svg \\.${cls} \\{ fill: ([^;]+); stroke: ([^;]+);`).exec(library);
      expect(C4_LOOKS[kind], kind).toMatchObject({ fill: rule?.[1], line: rule?.[2] });
    }
    for (const kind of ['gcp', 'country', 'store']) {
      expect(ZONE_LOOKS[kind], kind).toMatchObject({ fill: token(`zone-${kind}`), line: token(`zone-${kind}-line`) });
    }
    expect(ZONE_LOOKS.plain?.line).toBe(token('line'));
  });
});
