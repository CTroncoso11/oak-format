import { describe, expect, it } from 'vitest';
import { besideSpot, freeSpot, isFree, landOn, nearSpot, onAxis, overlaps, segmentHitsBox, sidesFor, unionBox } from './placement.js';

const box = (x: number, y: number, w = 100, h = 50) => ({ x, y, w, h });

describe('placement geometry', () => {
  it('detects box overlap with a margin', () => {
    expect(overlaps(box(0, 0), box(100, 0))).toBe(false);
    expect(overlaps(box(0, 0), box(110, 0), 16)).toBe(true);
    expect(overlaps(box(0, 0), box(50, 25))).toBe(true);
  });

  it('clips segments against boxes', () => {
    const b = box(0, 0);
    expect(segmentHitsBox({ a: { x: -50, y: 25 }, b: { x: 200, y: 25 } }, b)).toBe(true);
    expect(segmentHitsBox({ a: { x: -50, y: 80 }, b: { x: 200, y: 80 } }, b)).toBe(false);
    expect(segmentHitsBox({ a: { x: 50, y: 10 }, b: { x: 60, y: 20 } }, b)).toBe(true);
    expect(segmentHitsBox({ a: { x: 150, y: -10 }, b: { x: 150, y: 90 } }, b)).toBe(false);
  });

  it('keeps the wanted spot when free, else moves to the nearest free one off boxes and lines', () => {
    expect(freeSpot(box(200, 200), { boxes: [box(0, 0)] })).toEqual({ x: 200, y: 200 });
    const busy = { boxes: [box(200, 200)], segments: [{ a: { x: 0, y: 300 }, b: { x: 600, y: 300 } }] };
    const p = freeSpot(box(200, 200), busy);
    expect(isFree({ ...p, w: 100, h: 50 }, busy)).toBe(true);
    expect(Math.hypot(p.x - 200, p.y - 200)).toBeLessThan(200);
    expect(p.x % 8).toBe(0);
  });

  it('places beside an anchor, sliding or moving further when the side is taken', () => {
    const anchor = box(0, 0);
    expect(besideSpot(anchor, { w: 100, h: 50 }, 'right', { boxes: [] })?.at).toEqual({ x: 160, y: 0 });
    const right = besideSpot(anchor, { w: 100, h: 50 }, 'right', { boxes: [anchor, box(160, 0)] })?.at;
    expect(right && isFree({ ...right, w: 100, h: 50 }, { boxes: [anchor, box(160, 0)] })).toBe(true);
    expect(besideSpot(anchor, { w: 100, h: 50 }, 'bottom', { boxes: [] })?.at).toEqual({ x: 0, y: 104 });
  });

  it('picks the cheapest side, reading direction first', () => {
    const anchor = box(0, 0);
    expect(nearSpot(anchor, anchor, sidesFor(undefined), { boxes: [anchor] })).toEqual({ x: 160, y: 0 });
    expect(nearSpot(anchor, anchor, sidesFor('down'), { boxes: [anchor] })).toEqual({ x: 0, y: 104 });
    expect(nearSpot(anchor, anchor, sidesFor(undefined), { boxes: [anchor, box(160, -60, 400, 300)] })).toEqual({ x: 0, y: 104 });
  });

  it('unions boxes', () => {
    expect(unionBox([box(0, 0), box(200, 100)])).toEqual({ x: 0, y: 0, w: 300, h: 150 });
    expect(unionBox([])).toBeUndefined();
  });

  it('puts a centre the grid nudged back on its anchor axis, but keeps a spot slid along the side', () => {
    const anchor = box(0, 0, 100, 50);
    expect(onAxis(anchor, { x: 54, y: 140 }, 'bottom')).toEqual({ x: 50, y: 140 });
    expect(onAxis(anchor, { x: 210, y: 21 }, 'right')).toEqual({ x: 210, y: 25 });
    expect(onAxis(anchor, { x: 82, y: 140 }, 'top')).toEqual({ x: 82, y: 140 });
  });

  it('lands a node of any size on its spot: centred across the side, near edge on the spot', () => {
    const spot = box(200, 100, 160, 56);
    expect(landOn(spot, box(200, 100, 110, 40), 'right')).toEqual({ x: 0, y: 8 });
    expect(landOn(spot, box(200, 100, 110, 40), 'left')).toEqual({ x: 50, y: 8 });
    expect(landOn(spot, box(200, 100, 110, 40), 'bottom')).toEqual({ x: 25, y: 0 });
    expect(landOn(spot, box(200, 100, 110, 40), 'top')).toEqual({ x: 25, y: 16 });
    expect(landOn(spot, box(207, 96, 260, 80), 'top')).toEqual({ x: -57, y: -20 });
  });
});
