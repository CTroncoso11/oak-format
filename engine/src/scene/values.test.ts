import { describe, expect, it } from 'vitest';
import { mix } from './values.js';

describe('the colour between two', () => {
  it.each([
    ['solid ones, as always', '#000000', '#ffffff', 0.5, '#808080'],
    ['a solid one that goes away keeps its colour', '#2f6db5', '#2f6db500', 0.5, '#2f6db580'],
    ['a colour counts as much as it hides', '#ff0000', '#0000ff00', 0.5, '#ff000080'],
    ['two that hide the half', '#ff000080', '#0000ff80', 0.5, '#80008080'],
    ['two that hide nothing', '#ff000000', '#0000ff00', 0.5, '#ff000000'],
    ['the start', '#2f6db500', '#2f6db5', 0, '#2f6db500'],
    ['the end', '#2f6db500', '#2f6db5', 1, '#2f6db5'],
  ])('%s', (_name, from, to, part, seen) => {
    expect(mix(from, to, part)).toBe(seen);
  });
});
