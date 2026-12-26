import { describe, expect, it } from 'vitest';
import { pageBounds, sheetWidth } from './page.js';

describe('page bounds', () => {
  it('grows to hold an extra box with the usual page margin', () => {
    expect(pageBounds({ x: 0, y: 0, w: 800, h: 200 }, { x: 700, y: 260, w: 160, h: 56 })).toEqual({ x: 0, y: 0, w: 870, h: 326 });
    expect(pageBounds({ x: 0, y: 0, w: 800, h: 200 }, { x: -60, y: -30, w: 160, h: 56 })).toEqual({ x: -70, y: -40, w: 870, h: 240 });
  });

  it('keeps the page when the extra box already fits with its margin', () => {
    const page = { x: 0, y: 0, w: 800, h: 200 };
    expect(pageBounds(page, { x: 20, y: 20, w: 160, h: 56 })).toEqual(page);
  });

  it('keeps the white sheet at least 600 wide plus its side padding', () => {
    expect(sheetWidth(400)).toBe(676);
    expect(sheetWidth(870)).toBe(946);
  });
});
