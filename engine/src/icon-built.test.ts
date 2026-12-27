import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { builtIconBody } from './icon-built.js';
import { iconBody, iconIndex, iconManifest } from './icon-libs.js';
import { ROOT } from './platform/root.js';

describe.skipIf(!existsSync(join(ROOT, '..', 'dist', 'icons')))('the icons of the browser, read by Node', () => {
  it('has every library icon, the same as its library', () => {
    const refs = iconManifest().libs.filter(({ status }) => status === 'ready').flatMap(({ id }) => (iconIndex(id)?.rows ?? []).map(([key]) => ({ lib: id, key })));
    expect(refs.length).toBeGreaterThan(3000);
    expect(refs.filter((ref) => JSON.stringify(builtIconBody(ref)) !== JSON.stringify(iconBody(ref)))).toEqual([]);
  });

  it('has nothing for a name that does not exist', () => {
    expect(builtIconBody({ lib: 'aws4', key: 'constructor' })).toBeUndefined();
  });
});
