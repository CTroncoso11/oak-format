import { describe, expect, it } from 'vitest';
import { BODY_FORMATS } from '../model/data/types.js';
import { bodyMark, bodyMarkBox, bodyMarkSize, bodyOf } from './body-mark.js';

describe('the mark of a body', () => {
  it.each(BODY_FORMATS)('says %s, around the point that it is given', (format) => {
    const mark = bodyMark({ name: 'uno', format }, { x: 100, y: 50 });
    const { x, y, width, height } = bodyMarkBox(format, { x: 100, y: 50 });
    expect([x + width / 2, y + height / 2]).toEqual([100, 50]);
    expect({ width, height }).toEqual(bodyMarkSize(format));
    expect(mark).toContain(`>${format}</text>`);
    expect(mark).toContain('data-body="uno"');
    expect(mark).not.toMatch(/NaN|undefined/);
  });

  it('escapes the name', () => {
    const mark = bodyMark({ name: '"><script>&', format: 'json' }, { x: 0, y: 0 });
    expect(mark).not.toContain('<script>');
    expect(mark).toContain('&lt;script&gt;&amp;');
  });

  it('is only of a body that the file has', () => {
    const bodies = Object.fromEntries([['uno', { format: 'json' as const, text: '{}' }], ['__proto__', { format: 'sql' as const, text: '' }]]);
    expect(bodyOf('uno', bodies)).toEqual({ name: 'uno', format: 'json' });
    expect(bodyOf('__proto__', bodies)).toEqual({ name: '__proto__', format: 'sql' });
    for (const name of ['constructor', 'toString', 'Uno', '', undefined]) expect(bodyOf(name, bodies)).toBeUndefined();
    expect(bodyOf('__proto__', { uno: { format: 'json', text: '' } })).toBeUndefined();
    expect(bodyOf('uno', undefined)).toBeUndefined();
  });
});
