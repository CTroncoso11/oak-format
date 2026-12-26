import { describe, expect, it } from 'vitest';
import { flowShift, ownDash } from './dash.js';

describe('a dash by its own numbers', () => {
  it('is drawn with the numbers as they are written', () => {
    expect(ownDash([6, 3.25, 1, 3.25], 1).array).toBe('6 3.25 1 3.25');
    expect(ownDash([0.5, 64], 24).array).toBe('0.5 64');
  });

  it('has round ends only where every gap has room for them', () => {
    expect(ownDash([6, 4], 1.4).cap).toBe('round');
    expect(ownDash([6, 4], 2.4).cap).toBe('butt');
    expect(ownDash([6, 10, 1, 2], 1.4).cap).toBe('butt');
  });

  it('counts every number as a gap when the list is odd, because it turns over', () => {
    expect(ownDash([2, 10, 10], 1.4).cap).toBe('butt');
    expect(ownDash([10, 10, 10], 1.4).cap).toBe('round');
  });
});

describe('the way of the dash loop', () => {
  it('is a whole number of turns of the pattern, near the usual pace', () => {
    expect(flowShift([8, 4])).toBe(24);
    expect(flowShift([6, 3, 1, 3])).toBe(26);
    expect(flowShift([5, 5, 5])).toBe(30);
    expect(flowShift([64, 64])).toBe(128);
  });

  it('goes slower with a tiny pattern, so each frame still shows which way', () => {
    expect(flowShift([0.5, 0.5])).toBe(8);
  });
});
