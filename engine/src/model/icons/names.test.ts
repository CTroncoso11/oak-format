import { describe, expect, it } from 'vitest';
import { ICON_KEY_PATTERN, iconKeyOf, iconName, iconRefsIn, iconSymbol, iconSymbolId, parseIconName } from './names.js';

describe('icon keys and names', () => {
  it('normalises raw names to icon keys', () => {
    expect(iconKeyOf('Base de Datos!')).toBe('base-de-datos');
    expect(iconKeyOf('  Ícono  /  Red  ')).toBe('icono-red');
    expect(iconKeyOf('AWS Lambda')).toBe('aws-lambda');
    expect(ICON_KEY_PATTERN.test('lambda')).toBe(true);
    expect(ICON_KEY_PATTERN.test('a1-instance')).toBe(true);
    expect(ICON_KEY_PATTERN.test(iconKeyOf('active_directory'))).toBe(true);
  });

  it('rejects keys with double hyphens, uppercase or invalid characters', () => {
    for (const key of ['a--b', '--a', 'a-', 'Lambda', 'a_b', 'a:b', '']) {
      expect(ICON_KEY_PATTERN.test(key), key).toBe(false);
      expect(parseIconName(`aws4:${key}`), key).toBeUndefined();
    }
  });

  it('parses, formats and round-trips library icon names', () => {
    const ref = parseIconName('aws4:lambda');
    expect(ref).toEqual({ lib: 'aws4', key: 'lambda' });
    if (!ref) throw new Error('ref esperado');
    expect(iconName(ref)).toBe('aws4:lambda');
    expect(iconSymbolId(ref)).toBe('ix-aws4--lambda');
    expect(parseIconName('cisco-safe:aci-controller')).toEqual({ lib: 'cisco-safe', key: 'aci-controller' });
    expect(parseIconName('active-directory:user')).toEqual({ lib: 'active-directory', key: 'user' });
    for (const bad of ['aws4', 'nope:lambda', 'si:postgresql', 'cloud:aws-lambda', 'aws4:', ':lambda', 'aws4:Bad Key']) {
      expect(parseIconName(bad), bad).toBeUndefined();
    }
  });

  it('finds unique library refs in an SVG, including libs with hyphens', () => {
    const svg =
      '<use href="#ix-cisco-safe--aci-controller"/><use href="#ix-aws4--lambda"/><use href="#ix-cisco-safe--aci-controller"/><use href="#ix-aws4--bad--key"/><use href="#i-db"/>';
    expect(iconRefsIn(svg)).toEqual([
      { lib: 'cisco-safe', key: 'aci-controller' },
      { lib: 'aws4', key: 'lambda' },
    ]);
    expect(iconRefsIn('<use href="#ix-nope--x"/>')).toEqual([]);
  });

  it('builds a symbol with the prefixed id and viewBox', () => {
    expect(iconSymbol({ lib: 'aws4', key: 'lambda' }, { vb: '0 0 24 24', body: '<path d="M0 0"/>' })).toBe(
      '<symbol id="ix-aws4--lambda" viewBox="0 0 24 24"><path d="M0 0"/></symbol>',
    );
  });
});
