import { describe, expect, it } from 'vitest';
import { MOTION, MOTION_MAX_FRAMES, MOTION_MIN_FPS, frameLoop, frameTimes } from './loop.js';

describe('frameLoop', () => {
  it('uses the dash loop without a timeline', () => {
    expect(MOTION).toEqual({ fps: 20, seconds: 2 });
    expect(MOTION_MAX_FRAMES).toBe(400);
    expect(MOTION_MIN_FPS).toBe(5);
    expect(frameLoop(0)).toEqual({ fps: 20, seconds: 2 });
    expect(frameLoop(-100)).toEqual({ fps: 20, seconds: 2 });
  });

  it('keeps 20 fps while the timeline fits in MOTION_MAX_FRAMES', () => {
    expect(frameLoop(1000)).toEqual({ fps: 20, seconds: 1 });
    expect(frameLoop(3000)).toEqual({ fps: 20, seconds: 3 });
  });

  it('lowers the fps for long timelines and never goes below MOTION_MIN_FPS', () => {
    expect(frameLoop(50_000)).toEqual({ fps: 8, seconds: 50 });
    expect(frameLoop(100_000)).toEqual({ fps: 5, seconds: 100 });
    expect(frameLoop(1_000_000)).toEqual({ fps: 5, seconds: 1000 });
  });

  it.each([
    [2100, 20, 42],
    [20_000, 20, 400],
    [20_100, 10, 201],
    [40_000, 10, 400],
    [40_100, 5, 201],
    [60_000, 5, 300],
  ])('gives a scene of %i ms a rate of %i fps, with an exact time in a GIF', (ms, fps, frames) => {
    const loop = frameLoop(ms, { scene: true });
    expect(loop).toEqual({ fps, seconds: ms / 1000 });
    expect(frameTimes(loop)).toHaveLength(frames);
    expect(frameTimes(loop)[1]).toBe(1000 / fps);
    expect(Number.isInteger(100 / loop.fps)).toBe(true);
  });

  it('gives a scene without a length of its own the dash loop', () => {
    expect(frameLoop(0, { scene: true })).toEqual({ fps: 20, seconds: 2 });
  });

  it.each([
    [250, 20, 6],
    [1220, 20, 25],
    [41_250, 5, 207],
  ])('shows the end of a scene of %i ms that plays one time, after its last movement', (ms, fps, frames) => {
    const loop = frameLoop(ms, { scene: true, once: true });
    const times = frameTimes(loop);
    expect([loop.fps, times.length, times.at(-1)]).toEqual([fps, frames, ms + 1]);
    expect(times.slice(0, -1)).toEqual(frameTimes(frameLoop(ms, { scene: true })));
  });
});
