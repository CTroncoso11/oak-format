import { describe, expect, it, vi } from 'vitest';
import type { PlayedTimeline } from '../motion/types.js';
import { Playback } from './playback.js';

const STEPS = [{ startMs: 0, holdMs: 1000 }, { startMs: 1000, holdMs: 2000 }];
const timeline = (loop: boolean): PlayedTimeline => ({ totalMs: 3000, loop, steps: STEPS });
const moving = () => ({ currentTime: 0 as number | null, play: vi.fn(), pause: vi.fn() });

function setup(loop: boolean, options: { calm?: boolean; keepsMoving?: boolean } = {}, animations = [moving()]) {
  let now = 500;
  const playback = new Playback({ getAnimations: () => animations }, timeline(loop), { clock: () => now, ...options });
  return { playback, animations, pass: (ms: number) => ((now += ms), playback.tick()) };
}

describe('a playback with its own clock', () => {
  it('has a length when nothing in the drawing moves', () => {
    const { playback, pass } = setup(false, {}, []);
    expect(playback.playing).toBe(true);
    expect(pass(1200)).toBe(1200);
    expect(pass(5000)).toBe(3000);
    expect(playback.playing).toBe(false);
  });

  it('counts only while it plays, and starts again after its end', () => {
    const { playback, pass } = setup(false);
    pass(700);
    playback.pause();
    expect(pass(9000)).toBe(700);
    playback.play();
    expect(pass(100)).toBe(800);
    pass(9000);
    playback.play();
    expect(playback.now).toBe(0);
    expect(playback.playing).toBe(true);
  });

  it('says that it ended only when it stopped by itself', () => {
    const { playback, pass } = setup(false);
    pass(700);
    playback.pause();
    expect([playback.playing, playback.ended]).toEqual([false, false]);
    playback.play();
    pass(9000);
    expect([playback.playing, playback.ended]).toEqual([false, true]);
    playback.pause();
    expect(playback.ended).toBe(true);
    playback.play();
    expect(playback.ended).toBe(false);
  });

  it('ends the round that repeats when somebody waits, and only then', () => {
    const { playback, pass } = setup(true);
    pass(7000);
    expect(playback.playing).toBe(true);
    playback.endRound();
    expect(pass(1900)).toBe(2900);
    expect(playback.playing).toBe(true);
    expect(pass(200)).toBe(2999);
    expect(playback.playing).toBe(false);
  });

  it('leaves at its end what never stops as it is', () => {
    const { animations, pass } = setup(false, { keepsMoving: true });
    pass(4000);
    expect(animations[0]?.pause).not.toHaveBeenCalled();
    const still = setup(false);
    still.pass(4000);
    expect(still.animations[0]?.pause).toHaveBeenCalled();
  });

  it('with less motion shows the end of each step at once and moves nothing', () => {
    const { animations, pass, playback } = setup(false, { calm: true });
    expect(animations[0]).toMatchObject({ currentTime: 999 });
    expect(animations[0]?.play).not.toHaveBeenCalled();
    pass(500);
    expect(animations[0]).toMatchObject({ currentTime: 999 });
    pass(600);
    expect(animations[0]).toMatchObject({ currentTime: 3000 });
    pass(3000);
    expect(playback.playing).toBe(false);
    expect(animations[0]?.play).not.toHaveBeenCalled();
  });
});
