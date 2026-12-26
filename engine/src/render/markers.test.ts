import { describe, expect, it } from 'vitest';
import { EDGE_MARKERS, type EdgeMarker } from '../model/kinds.js';
import { markerDef, markerDefs, markerGlyph, markerId, markerSvg } from './markers.js';

const EXISTING_BODIES: Readonly<Record<string, string>> = {
  arrow: '<path class="oak-mk-solid" d="M0 0.5L12 6L0 11.5L3 6Z"/>',
  open: '<path class="oak-mk-line" d="M1 1L11 6L1 11"/>',
  triangle: '<path class="oak-mk-hollow" d="M0 0.6L14 7L0 13.4Z"/>',
  'triangle-filled': '<path class="oak-mk-solid" d="M0 0.6L14 7L0 13.4Z"/>',
  diamond: '<path class="oak-mk-hollow" d="M0 5.5L10 0.6L20 5.5L10 10.4Z"/>',
  'diamond-filled': '<path class="oak-mk-solid" d="M0 5.5L10 0.6L20 5.5L10 10.4Z"/>',
  circle: '<circle class="oak-mk-hollow" cx="6" cy="6" r="4.5"/>',
  'circle-filled': '<circle class="oak-mk-solid" cx="6" cy="6" r="4.5"/>',
  cross: '<path class="oak-mk-line" d="M2 2L10 10M10 2L2 10"/>',
  slash: '<path class="oak-mk-line" d="M2 10L10 2"/>',
};

describe('edge markers', () => {
  it('has a glyph for every marker except none', () => {
    expect(markerGlyph('none')).toBeUndefined();
    for (const marker of EDGE_MARKERS) {
      if (marker === 'none') continue;
      const glyph = markerGlyph(marker);
      expect(glyph, marker).toBeDefined();
      expect(glyph?.w, marker).toBeGreaterThan(0);
      expect(glyph?.h, marker).toBeGreaterThan(0);
      expect(glyph?.body, marker).toContain('oak-mk-');
    }
    expect(markerGlyph('diamond-filled')?.body).toContain('oak-mk-solid');
    expect(markerGlyph('diamond')?.body).toContain('oak-mk-hollow');
    expect(markerGlyph('triangle')?.body).toContain('oak-mk-hollow');
    expect(markerGlyph('triangle-filled')?.body).toContain('oak-mk-solid');
    expect(markerGlyph('open')?.body).toContain('oak-mk-line');
    expect(markerGlyph('arrow')?.body).toContain('oak-mk-solid');
    expect(markerGlyph('circle')?.body).toContain('<circle');
    expect(markerGlyph('circle-filled')?.body).toContain('oak-mk-solid');
    expect(markerGlyph('cross')?.body).toContain('M2 2L10 10');
    expect(markerGlyph('slash')?.body).toContain('M2 10L10 2');
  });

  it('keeps the ten existing marker glyphs unchanged', () => {
    for (const [marker, body] of Object.entries(EXISTING_BODIES)) {
      const glyph = markerGlyph(marker as EdgeMarker);
      expect(glyph?.body, marker).toBe(body);
      expect(glyph?.refX, marker).toBe(marker === 'circle' || marker === 'circle-filled' || marker === 'cross' || marker === 'slash' ? 6 : undefined);
    }
  });

  it('draws crow-foot glyphs with their size, edge anchor and classes', () => {
    const one = markerGlyph('cf-one');
    expect(one).toMatchObject({ w: 18, h: 14, refX: 18 });
    expect(one?.body).toBe('<path class="oak-mk-line" d="M13 2L13 12M9 2L9 12"/>');

    const zeroOne = markerGlyph('cf-zero-one');
    expect(zeroOne).toMatchObject({ w: 18, h: 14, refX: 18 });
    expect(zeroOne?.body).toContain('<path class="oak-mk-line" d="M13 2L13 12"/>');
    expect(zeroOne?.body).toContain('<circle class="oak-mk-ring" cx="5.5" cy="7" r="3.4"/>');

    const many = markerGlyph('cf-many');
    expect(many).toMatchObject({ w: 18, h: 14, refX: 18 });
    expect(many?.body).toContain('<path class="oak-mk-line" d="M7 7L18 1.5M7 7L18 12.5M7 7L18 7"/>');
    expect(many?.body).toContain('<path class="oak-mk-line" d="M4 2L4 12"/>');

    const zeroMany = markerGlyph('cf-zero-many');
    expect(zeroMany).toMatchObject({ w: 22, h: 14, refX: 22 });
    expect(zeroMany?.body).toContain('<path class="oak-mk-line" d="M11 7L22 1.5M11 7L22 12.5M11 7L22 7"/>');
    expect(zeroMany?.body).toContain('<circle class="oak-mk-ring" cx="5.5" cy="7" r="3.4"/>');

    for (const marker of ['cf-one', 'cf-zero-one', 'cf-many', 'cf-zero-many'] as const) {
      const glyph = markerGlyph(marker);
      const def = markerDef(markerId(marker), glyph!, 'cls');
      expect(def, marker).toContain('viewBox="0 0 ' + glyph!.w + ' 14"');
      expect(def, marker).toContain(`refX="${glyph!.refX}"`);
      expect(glyph!.refX, marker).toBe(glyph!.w);
    }
  });

  it('returns placed plain SVG primitives for React', () => {
    expect(markerSvg('none', { x: 0, y: 0 })).toBeUndefined();
    expect(markerSvg(undefined, { x: 0, y: 0 })).toBeUndefined();
    const arrow = markerSvg('arrow', { x: 10, y: 5, direction: 1, scale: 0.5 });
    expect(arrow?.paint).toBe('solid');
    expect(arrow?.parts).toHaveLength(1);
    expect(arrow?.parts[0]).toEqual({ tag: 'path', d: 'M4 2.25L10 5L4 7.75L5.5 5Z' });
    const reversed = markerSvg('arrow', { x: 10, y: 5, direction: -1, scale: 0.5 });
    expect(reversed?.parts[0]).toEqual({ tag: 'path', d: 'M16 2.25L10 5L16 7.75L14.5 5Z' });
    const circle = markerSvg('circle', { x: 20, y: 6, direction: 1, scale: 0.5 });
    expect(circle).toEqual({ paint: 'hollow', parts: [{ tag: 'circle', cx: 17, cy: 6, r: 2.25 }] });
    for (const [marker, body] of Object.entries(EXISTING_BODIES)) {
      expect(markerSvg(marker as EdgeMarker, { x: 0, y: 0, direction: 1, scale: 1 })?.parts, marker).toHaveLength(1);
      expect(markerGlyph(marker as EdgeMarker)?.body, marker).toBe(body);
    }
  });

  it('places crow-foot primitives with mixed paint and the tip at x = w', () => {
    const zeroOne = markerSvg('cf-zero-one', { x: 18, y: 7, direction: 1, scale: 1 });
    expect(zeroOne).toEqual({
      paint: 'line',
      parts: [
        { tag: 'path', d: 'M13 2L13 12' },
        { tag: 'ring', cx: 5.5, cy: 7, r: 3.4, paint: 'ring' },
      ],
    });

    const many = markerSvg('cf-many', { x: 100, y: 50, direction: 1, scale: 1 });
    expect(many?.parts[0]).toEqual({ tag: 'path', d: 'M89 50L100 44.5M89 50L100 55.5M89 50L100 50' });
    expect(many?.parts[1]).toEqual({ tag: 'path', d: 'M86 45L86 55' });
    expect(many?.parts[0]?.tag === 'path' ? many.parts[0].d : '').toContain('L100 50');

    const zeroMany = markerSvg('cf-zero-many', { x: 100, y: 50, direction: 1, scale: 1 });
    expect(zeroMany?.parts[0]).toEqual({ tag: 'path', d: 'M89 50L100 44.5M89 50L100 55.5M89 50L100 50' });
    expect(zeroMany?.parts[1]).toEqual({ tag: 'ring', cx: 83.5, cy: 50, r: 3.4, paint: 'ring' });

    const reversed = markerSvg('cf-zero-many', { x: 100, y: 50, direction: -1, scale: 0.5 });
    expect(reversed?.parts[0]).toEqual({ tag: 'path', d: 'M105.5 50L100 47.25M105.5 50L100 52.75M105.5 50L100 50' });
    expect(reversed?.parts[1]).toEqual({ tag: 'ring', cx: 108.25, cy: 50, r: 1.7, paint: 'ring' });
  });

  it('builds marker definitions with stable ids, deduplicating and skipping none', () => {
    const defs = markerDefs(['arrow', 'none', 'arrow', 'cross'] as EdgeMarker[], 'cls-tone');
    expect(defs.startsWith('<defs>')).toBe(true);
    expect(defs.endsWith('</defs>')).toBe(true);
    expect(defs.match(/<marker /g)).toHaveLength(2);
    expect(defs).toContain(`id="${markerId('arrow')}"`);
    expect(defs).toContain(`id="${markerId('cross')}"`);
    expect(defs).toContain('class="cls-tone"');
    expect(defs).toContain('orient="auto-start-reverse"');
    expect(markerDefs(['none'], 'x')).toBe('');
  });

  it('emits crow-foot marker defs with line strokes and background rings', () => {
    const defs = markerDefs(['cf-one', 'cf-zero-one', 'cf-many', 'cf-zero-many'], 'oak-mk-tone', 'oak-mk', 'color:var(--blue)');
    expect(defs.match(/<marker /g)).toHaveLength(4);
    expect(defs).toContain('id="oak-mk-cf-zero-one"');
    expect(defs).toContain('class="oak-mk-ring"');
    expect(defs).toContain('class="oak-mk-line"');
    expect(defs).toContain('refX="22"');
  });

  it('lets markerDef carry an optional color style and custom prefix', () => {
    const glyph = markerGlyph('open')!;
    const def = markerDef('custom', glyph, 'mk', 'color:red');
    expect(def).toContain('id="custom"');
    expect(def).toContain('style="color:red"');
    expect(def).toContain(`refX="${glyph.w}"`);
    const defs = markerDefs(['circle'], 'mk', 'oak-cls');
    expect(defs).toContain('id="oak-cls-circle"');
    expect(defs).toContain('refX="6"');
  });
});
