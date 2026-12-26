import { describe, expect, it } from 'vitest';
import { checkRecipes } from '../../test-utils/geometry-conformance.js';
import type { Box } from '../geometry.js';
import { drawGeometry } from '../shape-geometry.js';
import { UML_BEHAVIOR_GEOMETRY } from './uml-behavior.js';

const BOX: Box = { x: 10, y: 20, width: 120, height: 60 };

describe('uml-behavior geometry', () => {
  checkRecipes(UML_BEHAVIOR_GEOMETRY);

  it('draws call-behavior as a rounded rect with a bottom-right rake and a bottom inset of 18', () => {
    const drawn = drawGeometry('call-behavior', BOX);
    expect(drawn.parts[0]).toMatchObject({ tag: 'rect', role: 'body', rx: 8 });
    expect(drawn.parts[1]).toMatchObject({ tag: 'path', role: 'detail' });
    expect(drawn.inner.y).toBe(BOX.y);
    expect(drawn.inner.y + drawn.inner.height).toBe(BOX.y + BOX.height - 18);
    expect(drawn.inner.x).toBeCloseTo(BOX.x + 8 * 0.3, 5);
    expect(drawn.inner.width).toBeCloseTo(BOX.width - 2 * 8 * 0.3, 5);
    const rake = drawn.parts[1];
    if (rake?.tag === 'path') {
      expect(rake.d).toContain(`M${BOX.x + BOX.width - 6 - 12 + 6} ${BOX.y + BOX.height - 6 - 10 + 10}`);
    }
    expect(UML_BEHAVIOR_GEOMETRY['call-behavior'].fit).toEqual({ mode: 'box' });
  });

  it('draws pin as a 14x14 caption square centered in the figure', () => {
    const small = drawGeometry('pin', { x: 0, y: 0, width: 14, height: 14 });
    expect(small.parts[0]).toMatchObject({ tag: 'rect', role: 'body', x: 0, y: 0, w: 14, h: 14, rx: 0 });
    expect(small.inner).toEqual({ x: 0, y: 0, width: 14, height: 14 });
    const wide = drawGeometry('pin', { x: 0, y: 0, width: 100, height: 40 });
    expect(wide.parts[0]).toMatchObject({ tag: 'rect', x: 30, y: 0, w: 40, h: 40 });
    expect(wide.inner).toEqual({ x: 30, y: 0, width: 40, height: 40 });
    expect(UML_BEHAVIOR_GEOMETRY.pin.fit).toEqual({ mode: 'caption' });
  });

  it('draws send-signal as a right-pointing pentagon whose point is capped at 20', () => {
    const tall = drawGeometry('send-signal', { x: 0, y: 0, width: 120, height: 100 });
    expect(tall.parts[0]).toMatchObject({ tag: 'path', role: 'body' });
    expect(tall.inner.x + tall.inner.width).toBe(100);
    expect(tall.inner.height).toBe(100);
    const short = drawGeometry('send-signal', { x: 0, y: 0, width: 120, height: 30 });
    expect(short.inner.x + short.inner.width).toBeCloseTo(120 - 12, 5);
    const path = tall.parts[0];
    if (path?.tag === 'path') expect(path.d).toContain(`L120 50L100 100`);
  });

  it('draws accept-event with a left concave notch capped at 20 and insets after it', () => {
    const tall = drawGeometry('accept-event', { x: 0, y: 0, width: 120, height: 100 });
    expect(tall.inner.x).toBe(20);
    expect(tall.inner.width).toBe(100);
    const short = drawGeometry('accept-event', { x: 0, y: 0, width: 120, height: 30 });
    expect(short.inner.x).toBeCloseTo(12, 5);
    const path = tall.parts[0];
    if (path?.tag === 'path') {
      expect(path.d).toContain(`L0 100L20 50`);
    }
  });

  it('draws accept-time as an hourglass of two triangles with a caption', () => {
    const drawn = drawGeometry('accept-time', { x: 0, y: 0, width: 30, height: 40 });
    expect(drawn.parts).toHaveLength(1);
    const path = drawn.parts[0];
    expect(path).toMatchObject({ tag: 'path', role: 'body' });
    if (path?.tag === 'path') {
      expect(path.d.match(/M/g)).toHaveLength(2);
      expect(path.d).toContain('L15 20');
    }
    expect(UML_BEHAVIOR_GEOMETRY['accept-time'].fit).toEqual({ mode: 'caption' });
  });

  it('draws circle-x with the X at 0.7R and can omit the mark', () => {
    const drawn = drawGeometry('circle-x', { x: 0, y: 0, width: 100, height: 100 });
    expect(drawn.parts[0]).toMatchObject({ tag: 'ellipse', role: 'body', cx: 50, cy: 50, rx: 50, ry: 50 });
    const cross = drawn.parts[1];
    expect(cross).toMatchObject({ tag: 'path', role: 'detail' });
    const k = (50 * 0.7) / Math.SQRT2;
    if (cross?.tag === 'path') {
      expect(cross.d).toContain(`M${Math.round((50 - k) * 10) / 10} ${Math.round((50 - k) * 10) / 10}`);
    }
    const plain = drawGeometry('circle-x', { x: 0, y: 0, width: 18, height: 18 }, { params: { mark: false } });
    expect(plain.parts).toHaveLength(1);
    expect(UML_BEHAVIOR_GEOMETRY['circle-x'].fit).toEqual({ mode: 'caption' });
  });

  it('draws x-mark with two solid diagonal strokes and no visible body fill', () => {
    const drawn = drawGeometry('x-mark', { x: 0, y: 0, width: 24, height: 24 });
    expect(drawn.body).toBeUndefined();
    expect(drawn.parts).toHaveLength(2);
    expect(drawn.parts.every((p) => p.tag === 'path' && p.role === 'solid')).toBe(true);
    expect(drawn.parts.some((p) => p.role === 'body')).toBe(false);
    for (const part of drawn.parts) {
      if (part.tag !== 'path') continue;
      expect(part.d.match(/Z/g)).toHaveLength(1);
    }
    expect(UML_BEHAVIOR_GEOMETRY['x-mark'].fit).toEqual({ mode: 'none' });
  });

  it('draws history with an H glyph, or H* when deep, at half the diameter', () => {
    const box: Box = { x: 0, y: 0, width: 28, height: 28 };
    const normal = drawGeometry('history', box);
    expect(normal.parts[0]).toMatchObject({ tag: 'ellipse', role: 'body', cx: 14, cy: 14, rx: 14, ry: 14 });
    expect(normal.parts[1]).toMatchObject({ tag: 'glyph', x: 14, y: 14, size: 14, text: 'H' });
    const deep = drawGeometry('history', box, { params: { deep: true } });
    expect(deep.parts[1]).toMatchObject({ tag: 'glyph', x: 14, y: 14, size: 14, text: 'H*' });
    expect(UML_BEHAVIOR_GEOMETRY.history.fit).toEqual({ mode: 'none' });
  });

  it('draws lifeline with a head that follows the text height and a dashed stem', () => {
    const box: Box = { x: 0, y: 0, width: 100, height: 300 };
    const empty = drawGeometry('lifeline', box);
    expect(empty.parts[0]).toMatchObject({ tag: 'rect', role: 'body', x: 0, y: 0, w: 100, h: 40 });
    expect(empty.inner).toEqual({ x: 0, y: 0, width: 100, height: 40 });
    const stem = empty.parts[1];
    expect(stem).toMatchObject({ tag: 'path', role: 'detail', dash: 'dashed' });
    if (stem?.tag === 'path') expect(stem.d).toBe('M50 40V300');
    const tall = drawGeometry('lifeline', box, { text: { w: 80, h: 50 } });
    expect(tall.parts[0]).toMatchObject({ tag: 'rect', h: 62 });
    expect(tall.inner.height).toBe(62);
    const short = drawGeometry('lifeline', box, { text: { w: 80, h: 20 } });
    expect(short.parts[0]).toMatchObject({ tag: 'rect', h: 40 });
    expect(UML_BEHAVIOR_GEOMETRY.lifeline.fit).toEqual({ mode: 'band' });
  });

  it('draws activation as a plain narrow body and gate as a solid square', () => {
    const act = drawGeometry('activation', { x: 0, y: 0, width: 12, height: 80 });
    expect(act.parts).toHaveLength(1);
    expect(act.parts[0]).toMatchObject({ tag: 'rect', role: 'body', w: 12, h: 80 });
    expect(UML_BEHAVIOR_GEOMETRY.activation.fit).toEqual({ mode: 'none' });
    const gate = drawGeometry('gate', { x: 0, y: 0, width: 10, height: 10 });
    expect(gate.parts).toHaveLength(1);
    expect(gate.parts[0]).toMatchObject({ tag: 'rect', role: 'solid', w: 10, h: 10 });
    expect(UML_BEHAVIOR_GEOMETRY.gate.fit).toEqual({ mode: 'none' });
  });

  it('draws a small pentagon tab at top left and puts the fragment guard below it', () => {
    const box: Box = { x: 0, y: 0, width: 320, height: 160 };
    const short = drawGeometry('fragment', box, { text: { w: 60, h: 14 } });
    const long = drawGeometry('fragment', box, { text: { w: 180, h: 40 } });
    expect(short.parts[0]).toMatchObject({ tag: 'rect', role: 'body', w: 320, h: 160 });
    expect(short.parts[1]).toMatchObject({ tag: 'path', role: 'detail' });
    if (short.parts[1]?.tag === 'path') expect(short.parts[1].d).toBe('M0 0L52 0L52 14L44 22L0 22Z');
    expect(long.parts[1]).toEqual(short.parts[1]);
    expect(short.inner).toEqual({ x: 0, y: 22, width: 320, height: 26 });
    expect(long.inner).toEqual({ x: 0, y: 22, width: 320, height: 52 });
    expect(long.inner.height).toBeGreaterThan(short.inner.height);
    expect(short.inner.y).toBe(22);
    const frame = drawGeometry('interaction-frame', box, { text: { w: 180, h: 40 } });
    expect(frame.parts).toEqual(long.parts);
    expect(frame.inner).toEqual(long.inner);
    expect(UML_BEHAVIOR_GEOMETRY.fragment.fit).toEqual({ mode: 'band' });
  });

  it('draws the expansion region dashed with four 8x8 top-edge pins and a top-left title band', () => {
    const box: Box = { x: 0, y: 0, width: 260, height: 160 };
    const drawn = drawGeometry('expansion-region', box, { text: { w: 100, h: 30 } });
    expect(drawn.parts[0]).toMatchObject({ tag: 'rect', role: 'body', rx: 12, dash: 'dashed' });
    const squares = drawn.parts.filter((p): p is Extract<typeof p, { tag: 'rect' }> => p.tag === 'rect' && p.role === 'detail');
    expect(squares).toHaveLength(4);
    for (const square of squares) expect(square).toMatchObject({ w: 8, h: 8, y: 0 });
    expect(squares.map((p) => p.x)).toEqual([12, 20, 28, 36]);
    expect(drawn.inner).toEqual({ x: 8, y: 8, width: 120, height: 42 });
    expect(UML_BEHAVIOR_GEOMETRY['expansion-region'].fit).toEqual({ mode: 'band' });
  });
});
