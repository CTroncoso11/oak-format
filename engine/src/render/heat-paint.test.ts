import { describe, expect, it } from 'vitest';
import { heatLegend, heatPaint } from './heat-paint.js';

function luminance(hex: string): number {
  const ch = (i: number): number => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(1) + 0.7152 * ch(3) + 0.0722 * ch(5);
}

function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

describe('heatPaint', () => {
  it('maps values to 5 steps from pale to strong', () => {
    expect([0, 19.99, 20, 39.99, 40, 59.99, 60, 79.99, 80, 100, 150].map((v) => heatPaint(v, 100).level)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 4]);
  });

  it('uses five distinct one-hue orange-red fills', () => {
    const fills = [0, 1, 2, 3, 4].map((i) => heatPaint(i, 4).fill);
    expect(new Set(fills).size).toBe(5);
    for (const fill of fills) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(fill.slice(i, i + 2), 16));
      expect(r).toBeGreaterThan(g ?? 0);
      expect(g).toBeGreaterThan(b ?? 0);
    }
  });

  it('gives AA contrast ink for every step', () => {
    for (let i = 0; i < 5; i++) {
      const paint = heatPaint(i, 4);
      expect(paint.level).toBe(i);
      expect(['#1E1A16', '#FFFFFF']).toContain(paint.ink);
      expect(contrast(paint.fill, paint.ink)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('handles invalid, negative and zero max values', () => {
    expect(heatPaint(-5, 100).level).toBe(0);
    expect(heatPaint(50, 0).level).toBe(0);
    expect(heatPaint(50, -10).level).toBe(0);
    expect(heatPaint(Number.NaN, 100).level).toBe(0);
    expect(heatPaint(50, Number.POSITIVE_INFINITY).level).toBe(0);
    expect(heatPaint(10, 100).ink).toBe('#1E1A16');
    expect(heatPaint(90, 100).ink).toBe('#FFFFFF');
  });
});

describe('heatLegend', () => {
  it('draws an SVG with the ramp and numeric ends', () => {
    const svg = heatLegend(900, 'ms', 240, {});
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 240 30" width="240" height="30"/);
    expect(svg).toContain('>0 ms<');
    expect(svg).toContain('>900 ms<');
    expect(svg).not.toMatch(/NaN|Infinity|undefined/);
    const fills = [0, 1, 2, 3, 4].map((i) => heatPaint(i, 4).fill);
    for (const fill of fills) expect(svg).toContain(`fill="${fill}"`);
    expect((svg.match(/<rect /g) ?? []).length).toBe(5);
  });

  it('formats numbers in the language of the drawing and supports prefix units', () => {
    const svg = heatLegend(1234.5, '$', 200, {});
    expect(svg).toContain('>$0<');
    expect(svg).toContain('>$1.234,5<');
  });

  it('adds the words of texts and escapes them and the unit', () => {
    const svg = heatLegend(90, '<ms & "x">', 320, { min: 'Menos', max: 'Más' });
    expect(svg).toContain('Menos 0 &lt;ms &amp; &quot;x&quot;&gt;');
    expect(svg).toContain('Más 90 &lt;ms &amp; &quot;x&quot;&gt;');
    expect(svg).not.toContain('<ms');
    expect(svg).not.toContain('"x"');
  });

  it('handles a missing width', () => {
    const svg = heatLegend(10, 'ms', Number.NaN, { min: 'Low', max: 'High' });
    expect(svg).toContain('Low 0 ms');
    expect(svg).toContain('High 10 ms');
    expect(svg).toMatch(/viewBox="0 0 160 30"/);
  });
});
