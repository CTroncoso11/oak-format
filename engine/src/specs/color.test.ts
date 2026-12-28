import { describe, expect, it } from 'vitest';
import { alphaOf, average, channels, cssColor, isDark, isHexColor, isSeeThrough, longHex, opaqueHex, overPaper, withAlpha } from './color.js';

describe('a colour with transparency', () => {
  it.each(['#2f6db580', '#2F6DB580', '#abc8', '#ABC0', '#abc', '#2f6db5'])('%s is a colour', (hex) => {
    expect(isHexColor(hex)).toBe(true);
  });

  it.each(['#', '#ab', '#abcde', '#abcdefa', '#abcdefabc', '#abcg', 'abc8', '#2f6db580 ', undefined, 8])('%s is not one', (other) => {
    expect(isHexColor(other)).toBe(false);
  });

  it('has a long form, which is the one of six digits when it lets nothing through', () => {
    expect(['#abc8', '#abcF', '#2F6DB5FF', '#2f6db580', '#abc', 'teal'].map(longHex)).toEqual(['#aabbcc88', '#aabbcc', '#2F6DB5', '#2f6db580', '#aabbcc', 'teal']);
    expect(['#abc8', '#abcf', '#2f6db5fF', '#2f6db5fe', '#abc', 'teal'].map(isSeeThrough)).toEqual([true, false, false, true, false, false]);
  });

  it('splits into its colour and how much it hides, and joins again', () => {
    expect([channels('#2f6db580'), opaqueHex('#2f6db580'), opaqueHex('#abc8')]).toEqual([[47, 109, 181], '#2f6db5', '#aabbcc']);
    expect(['#2f6db500', '#abc3', '#2f6db5ff', '#2f6db5'].map(alphaOf)).toEqual([0, 0.2, 1, 1]);
    expect([withAlpha('#2f6db5', 0.5), withAlpha('#abc8', 1), withAlpha('#2f6db580', 0), withAlpha('#2f6db5', 7)]).toEqual(['#2f6db580', '#aabbcc', '#2f6db500', '#2f6db5']);
    for (let i = 0; i < 256; i++) {
      const hex = withAlpha('#2f6db5', i / 255);
      expect(withAlpha(hex, alphaOf(hex))).toBe(hex);
    }
  });

  it('is written for a style as rgba, and a solid one stays', () => {
    expect(['#2f6db580', '#abc0', '#2f6db5', 'var(--paper)'].map(cssColor)).toEqual(['rgba(47, 109, 181, 0.502)', 'rgba(170, 187, 204, 0)', '#2f6db5', 'var(--paper)']);
  });

  it('is seen over the paper', () => {
    expect([overPaper('#00000080'), overPaper('#00000000'), overPaper('#0b4f59'), overPaper('#ffffff80', '#000000')]).toEqual(['#7f7f7f', '#ffffff', '#0b4f59', '#808080']);
    expect(average('#00000000', '#000000')).toBe('#808080');
    expect([isDark('#000000'), isDark('#000000e6'), isDark('#00000033'), isDark('#00000000')]).toEqual([true, true, false, false]);
  });
});
