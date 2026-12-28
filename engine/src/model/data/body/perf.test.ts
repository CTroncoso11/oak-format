import { describe, expect, it } from 'vitest';
import { BODY_FORMATS } from '../types.js';
import { codeSecrets } from './code.js';
import { readBody } from './read.js';

describe('a body of 64 KB', () => {
  const texts = ['a'.repeat(65536), ' '.repeat(65536), `<a>${'b'.repeat(65000)}</a>`, `a: ${'x '.repeat(30000)}`, '"'.repeat(65536)];
  it.each(['$$ ', '$a$ ', '/*', '"""', "'\\", '"\\', "n'\\", 'password=(', 'token:[', 'insert into t (password) values (', '-- ', 'into ', 'password = '])('finds what is private in many %j without hanging', (piece) => {
    const start = performance.now();
    codeSecrets(piece.repeat(Math.floor(65536 / piece.length)));
    expect(performance.now() - start).toBeLessThan(5000);
  });

  it('does not lose a value next to a quote that nothing closes', () => {
    const text = `it\\'s 'open and password = "abc" n'x`;
    expect(codeSecrets(text).map(([from, to]) => text.slice(from, to))).toEqual(['"abc"']);
  });

  it.each(BODY_FORMATS)('reads as %s without hanging', (format) => {
    const start = performance.now();
    for (const text of texts) expect(readBody({ format, text })).toHaveProperty('tokens');
    expect(performance.now() - start).toBeLessThan(15_000);
  });
});
