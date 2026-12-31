import { shownMs } from '../motion-encode/loop.js';
import type { PlayedStep, PlayedTimeline } from '../motion/types.js';

type Moved = Pick<Animation, 'currentTime' | 'play' | 'pause'>;
export interface PlayedPage {
  getAnimations(): readonly Moved[];
}

export interface PlaybackOptions {
  /** Its own clock, in milliseconds: what plays has a length also when nothing in the drawing moves. */
  clock?: () => number;
  /** For who asks for less motion: each step is seen as it ends, at once, and stays still. */
  calm?: boolean;
  /** At the end, what never stops goes on. */
  keepsMoving?: boolean;
  /** Each time that it goes to another time, starts or stops: from there on something may have to be looked at. */
  onMove?: () => void;
}

/** The step that is seen at a time; the last one stays. */
export function stepAt(steps: readonly PlayedStep[], ms: number): number | undefined {
  const next = steps.findIndex(({ startMs }) => startMs > ms);
  return steps.length === 0 ? undefined : (next < 0 ? steps.length : Math.max(1, next)) - 1;
}

/**
 * Plays, stops and moves a drawing that is animated with CSS: every animation of the page goes to the same time, as the
 * export of frames does, so what is seen at a time here is what a file shows at that time.
 */
export class Playback {
  private readonly stage: PlayedPage;
  private readonly timeline: PlayedTimeline;
  /** The first ones: one that ends and does not stay leaves the list of the page, and the time may go back to it. */
  private readonly known: readonly Moved[];
  private readonly options: PlaybackOptions;
  private running = true;
  private isOver = false;
  private until: number | undefined;
  /** Where the own clock was, and what it said then. */
  private counted = 0;
  private since: number;
  private shownStep: number | undefined;

  constructor(stage: PlayedPage, timeline: PlayedTimeline, options: PlaybackOptions = {}) {
    this.stage = stage;
    this.timeline = timeline;
    this.options = options;
    this.known = stage.getAnimations();
    this.since = options.clock?.() ?? 0;
    if (options.calm) this.moveTo(0);
  }

  /** False for a drawing that stays still, as with reduced motion. */
  get moves(): boolean {
    return (this.options.clock !== undefined || this.known.length > 0) && this.timeline.totalMs > 0;
  }

  get playing(): boolean {
    return this.moves && this.running;
  }

  /** It stopped by itself, at the end of what it had to play. */
  get ended(): boolean {
    return this.isOver;
  }

  /** Milliseconds from the start of the round. */
  get now(): number {
    const { totalMs, loop } = this.timeline;
    return loop && totalMs > 0 ? this.elapsed % totalMs : Math.min(this.elapsed, totalMs);
  }

  play(): void {
    const at = !this.timeline.loop && this.elapsed >= this.timeline.totalMs ? 0 : this.now;
    this.running = true;
    this.moveTo(at);
  }

  pause(): void {
    if (!this.running) return;
    const at = this.now;
    this.running = false;
    this.moveTo(at);
  }

  /** Goes to a time and goes on as it was, playing or still. */
  seek(ms: number): void {
    this.moveTo(ms);
  }

  /** Plays one step and stops at its end. */
  only(index: number): void {
    const step = this.timeline.steps[index];
    if (!step) return;
    this.running = true;
    this.moveTo(step.startMs);
    this.until = step.startMs + step.holdMs;
  }

  /** A round that repeats stops when this one ends. */
  endRound(): void {
    const { totalMs } = this.timeline;
    if (this.playing && totalMs > 0) this.until = (Math.floor(this.elapsed / totalMs) + 1) * totalMs;
  }

  /** To call at each frame: stops at the end of what is played, and says the time. */
  tick(): number {
    const { totalMs, loop } = this.timeline;
    const end = this.until ?? (loop ? Infinity : totalMs);
    if (this.playing && this.elapsed >= end) {
      this.running = false;
      if (this.options.keepsMoving && end >= totalMs && !loop) this.count(totalMs);
      else this.moveTo(end < totalMs ? end - 1 : totalMs);
      this.isOver = true;
    } else if (this.options.calm && this.playing && stepAt(this.timeline.steps, this.now) !== this.shownStep) this.show(this.now);
    return this.now;
  }

  private get elapsed(): number {
    const { clock } = this.options;
    if (clock) return this.counted + (this.running ? clock() - this.since : 0);
    const at = this.known[0]?.currentTime;
    return typeof at === 'number' ? at : 0;
  }

  private count(ms: number): void {
    this.counted = ms;
    this.since = this.options.clock?.() ?? 0;
  }

  /** Where the drawing is when the time is `ms`. */
  private seenAt(ms: number): number {
    const { steps, totalMs, loop } = this.timeline;
    if (!this.options.calm || !this.running) return ms;
    const step = steps[stepAt(steps, ms) ?? -1];
    return step ? Math.min(step.startMs + step.holdMs, loop ? totalMs - 1 : totalMs + 1) - (step === steps.at(-1) ? 0 : 1) : totalMs + 1;
  }

  private show(ms: number): void {
    this.shownStep = stepAt(this.timeline.steps, ms);
    const at = this.seenAt(ms);
    const moves = this.running && !this.options.calm;
    for (const animation of new Set([...this.known, ...this.stage.getAnimations()])) {
      if (moves) animation.play();
      else animation.pause();
      animation.currentTime = at;
    }
  }

  private moveTo(ms: number): void {
    const { totalMs, loop } = this.timeline;
    const at = Math.max(0, shownMs(ms, totalMs, loop));
    this.until = undefined;
    this.isOver = false;
    this.count(at);
    this.show(at);
    this.options.onMove?.();
  }
}
