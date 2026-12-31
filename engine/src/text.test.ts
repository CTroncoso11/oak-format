import { describe, expect, it } from 'vitest';
import { ellipsize, measure, snap, wrap, type TextStyle } from './text.js';

const BODY: TextStyle = { size: 10 };

describe('measure', () => {
  it('is zero for empty text', () => {
    expect(measure('', BODY)).toBe(0);
    expect(measure('', { size: 10, mono: true })).toBe(0);
  });

  it('scales linearly with the font size', () => {
    expect(measure('Hola mundo', { size: 20 })).toBeCloseTo(measure('Hola mundo', BODY) * 2);
  });

  it('gives narrow, default, upper-case and wide glyphs increasing widths', () => {
    const widths = ['iiii', 'aaaa', 'BBBB', 'MMMM'].map((t) => measure(t, BODY));
    expect(widths).toEqual([...widths].sort((a, b) => a - b));
    expect(new Set(widths).size).toBe(4);
  });

  it('uses fixed per-glyph widths', () => {
    expect(measure(' ', BODY)).toBeCloseTo(2.6);
    expect(measure('i', BODY)).toBeCloseTo(3);
    expect(measure('m', BODY)).toBeCloseTo(8.2);
    expect(measure('7', BODY)).toBeCloseTo(5.6);
    expect(measure('→', BODY)).toBeCloseTo(6);
    expect(measure('ñ', BODY)).toBeCloseTo(5.1);
  });

  it('uses 0.6 em per character for monospace, ignoring weight and glyph shape', () => {
    expect(measure('iiMM', { size: 10, mono: true, weight: 700 })).toBeCloseTo(24);
  });

  it('makes bold text 6% wider from weight 600', () => {
    const regular = measure('Pedido', BODY);
    expect(measure('Pedido', { size: 10, weight: 500 })).toBeCloseTo(regular);
    expect(measure('Pedido', { size: 10, weight: 600 })).toBeCloseTo(regular * 1.06);
  });

  it('measures upper-cased text when upper is set', () => {
    expect(measure('estado', { size: 10, upper: true })).toBeCloseTo(measure('ESTADO', BODY));
  });

  it('adds letter spacing per character', () => {
    expect(measure('abc', { size: 10, letterSpacing: 0.1 }) - measure('abc', BODY)).toBeCloseTo(3);
  });
});

describe('wrap', () => {
  it('keeps text that fits on one line', () => {
    expect(wrap('Hola mundo', 1000, BODY)).toEqual(['Hola mundo']);
  });

  it('breaks between words so no multi-word line exceeds the width', () => {
    const lines = wrap('uno dos tres cuatro cinco seis siete ocho nueve diez', 60, BODY);
    expect(lines.length).toBeGreaterThan(1);
    for (const l of lines) if (l.includes(' ')) expect(measure(l, BODY)).toBeLessThanOrEqual(60);
    expect(lines.join(' ')).toBe('uno dos tres cuatro cinco seis siete ocho nueve diez');
  });

  it('never splits a word longer than the width', () => {
    const long = 'internacionalización';
    expect(wrap(`a ${long} b`, 30, BODY)).toEqual(['a', long, 'b']);
  });

  it('collapses runs of whitespace', () => {
    expect(wrap('  a \t  b  ', 1000, BODY)).toEqual(['a b']);
  });

  it('keeps explicit line breaks, including empty paragraphs', () => {
    expect(wrap('a\n\nb', 1000, BODY)).toEqual(['a', '', 'b']);
  });

  it('returns one empty line for empty text', () => {
    expect(wrap('', 100, BODY)).toEqual(['']);
  });

  it('puts every word on its own line when the width is zero', () => {
    expect(wrap('a b c', 0, BODY)).toEqual(['a', 'b', 'c']);
  });

  it('respects the style it measures with', () => {
    const text = 'mmm mmm mmm mmm';
    expect(wrap(text, 100, { size: 10, mono: true }).length).toBeLessThan(wrap(text, 100, { size: 10, weight: 700 }).length);
  });
});

describe('snap', () => {
  it.each([
    [0, 10, 0],
    [1, 10, 10],
    [10, 10, 10],
    [10.01, 10, 20],
    [11, 4, 12],
  ])('snap(%d, %d) = %d', (v, grid, expected) => {
    expect(snap(v, grid)).toBe(expected);
  });

  it('uses a grid of 10 by default', () => {
    expect(snap(23)).toBe(30);
  });
});

describe('ellipsize', () => {
  /** One letter less at a time: slow, and right. */
  const byLetter = (value: string, max: number, style: TextStyle): string => {
    if (measure(value, style) <= max) return value;
    let out = value;
    while (out.length > 1 && measure(`${out}…`, style) > max) out = out.slice(0, -1);
    return `${out.trimEnd()}…`;
  };

  it.each([BODY, { size: 9, weight: 700 }, { size: 10, mono: true }, { size: 10, upper: true, letterSpacing: 0.1 }])('cuts where the longest text that fits ends: %o', (style) => {
    for (const value of ['', 'a', 'two words', '   ', 'straße und Weg', '😀😀😀 faces', 'iiiiWWWWiiii', 'word '.repeat(20)])
      for (let max = -5; max < 130; max += 3.7) expect(ellipsize(value, max, style)).toBe(byLetter(value, max, style));
  });

  it('does not measure a long text once for each of its letters', () => {
    const start = performance.now();
    expect(ellipsize('a'.repeat(100_000), 60, BODY).length).toBeLessThan(20);
    expect(performance.now() - start).toBeLessThan(1000);
  });
});
