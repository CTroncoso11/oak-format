import type { Tap } from '../model/scene/data.js';
import type { MotionPreset, PlayedTimeline } from '../motion/types.js';
import type { SceneStart } from '../scene/index.js';
import { answeredMotion } from './motion-query.js';
import { Playback } from './playback.js';
import type { CaseProgram, CaseResult, PlayableCase, Program, Programs } from './programs.js';
import { dressTaps, focusTap, focusedTap, HINT_CLASS, listenTaps, nameIn } from './touch.js';

export type Showing = { kind: 'still' } | { kind: 'own' } | { kind: 'tap'; id: string; name: string } | { kind: 'case'; id: string };

export interface StageState {
  showing: Showing;
  /** The names of the pieces whose taps wait. */
  waiting: readonly string[];
  /** What the cases that were seen until their end answered. */
  results: ReadonlyMap<string, CaseResult>;
  /** All the cases are playing in a row. */
  isAll: boolean;
  /** Missing while nothing plays. */
  playback?: Playback;
  timeline?: PlayedTimeline;
}

export interface StageOptions {
  /** Where the drawing goes: a shadow root, or an element of a page. */
  place: HTMLElement | ShadowRoot;
  /** Without movement: what plays is seen step by step. */
  calm: boolean;
  /** What plays when it opens; without it, its drawing waits still. */
  opens?: MotionPreset;
  /** What a piece that answers to a tap says to who does not see it. */
  say: (name: string) => string;
}

/** Between one case and the next one, to read its mark. */
const PAUSE_MS = 1400;
const CLOCK = (): number => performance.now();

const isHint = ({ effect }: Animation): boolean => effect instanceof KeyframeEffect && effect.target?.closest(`.${HINT_CLASS}`) != null;

/**
 * A drawing that a person can touch: it plays its own animation, its cases and its taps, one at a time. A tap that comes while
 * something plays waits for its end and then runs once.
 */
export class Stage {
  private current: StageState = { showing: { kind: 'still' }, waiting: [], results: new Map(), isAll: false };
  private program: Program | undefined;
  private result: CaseResult | undefined;
  private readonly queue: string[] = [];
  private readonly listeners = new Set<() => void>();
  private readonly stopListening: () => void;
  private frame = 0;
  private endedAt: number | undefined;
  private isGone = false;

  constructor(
    private programs: Programs,
    private readonly options: StageOptions,
  ) {
    this.stopListening = listenTaps(options.place, (id) => this.tap(id));
    this.reset();
  }

  get state(): StageState {
    return this.current;
  }

  get cases(): readonly PlayableCase[] {
    return this.programs.cases;
  }

  get hasTaps(): boolean {
    return this.programs.taps.length > 0;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** As when it was opened. */
  reset(): void {
    this.queue.length = 0;
    const { opens } = this.options;
    if (opens === undefined) this.show(undefined, { kind: 'still' });
    else this.show(this.programs.animation(opens), { kind: 'own' });
  }

  playCase(id: string): void {
    this.queue.length = 0;
    this.startCase(id, false);
  }

  playAll(): void {
    const [first] = this.programs.cases;
    if (!first) return;
    this.queue.length = 0;
    this.set({ results: new Map() });
    this.startCase(first.id, true);
  }

  stopAll(): void {
    this.current.playback?.pause();
    this.set({ isAll: false });
    this.wake();
  }

  tap(id: string): void {
    const tap = this.tapOf(id);
    if (!tap) return;
    const { playback } = this.current;
    if (!playback?.playing && !this.current.isAll) {
      const waited = this.queue.indexOf(id);
      if (waited >= 0) this.queue.splice(waited, 1);
      this.startTap(tap);
      return;
    }
    if (this.queue.includes(id)) return;
    this.queue.push(id);
    if (playback && !this.current.isAll) playback.endRound();
    this.set({});
    this.wake();
  }

  /** The same diagram with other values in it. */
  use(programs: Programs): void {
    this.programs = programs;
    this.reset();
  }

  destroy(): void {
    this.isGone = true;
    cancelAnimationFrame(this.frame);
    this.stopListening();
    this.listeners.clear();
    this.svg()?.remove();
  }

  private svg(): SVGSVGElement | undefined {
    const svg = [...this.options.place.children].find((child) => child.localName === 'svg');
    return svg instanceof SVGSVGElement ? svg : undefined;
  }

  private tapOf(id: string): Tap | undefined {
    return this.programs.taps.find(({ on }) => on === id);
  }

  private nameOf(id: string): string {
    const svg = this.svg();
    return svg ? nameIn(svg, id) : id;
  }

  /** What is seen now, for a tap that starts there. */
  private get seen(): SceneStart | undefined {
    const { playback } = this.current;
    return playback && this.program?.at(playback.now);
  }

  private startTap(tap: Tap): void {
    const name = this.nameOf(tap.on);
    const program = this.programs.tap(tap, this.seen);
    if (program) this.show(program, { kind: 'tap', id: tap.on, name });
  }

  private startCase(id: string, isAll: boolean): void {
    const found = this.programs.cases.find((item) => item.id === id);
    if (found) this.show(this.programs.scenario(found), { kind: 'case', id }, isAll);
  }

  private show(program: Program | CaseProgram | undefined, showing: Showing, isAll = false): void {
    const { calm, place, say } = this.options;
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.program = program;
    this.result = program && 'result' in program ? program.result : undefined;
    this.endedAt = undefined;
    const page = place.ownerDocument;
    const root = place.getRootNode();
    const focused = root instanceof ShadowRoot || root instanceof Document ? focusedTap(root) : undefined;
    const holder = page.createElement('template');
    holder.innerHTML = answeredMotion(program?.svg ?? this.programs.still(), program !== undefined || !calm);
    const next = holder.content.querySelector('svg');
    if (!next) return;
    const svg = page.importNode(next, true);
    const old = this.svg();
    dressTaps(svg, this.programs.taps.map(({ on, hint }) => ({ id: on, ...(hint ? { hint } : {}) })), { calm, quiet: isAll, say });
    if (old) old.replaceWith(svg);
    else place.append(svg);
    if (focused !== undefined) focusTap(svg, focused);
    const playback = program && new Playback({ getAnimations: () => (svg.getAnimations?.({ subtree: true }) ?? []).filter((animation) => !isHint(animation)) }, program.timeline, { clock: CLOCK, calm, keepsMoving: !calm, onMove: () => this.wake() });
    const { playback: _playback, timeline: _timeline, ...rest } = this.current;
    this.current = { ...rest, showing, isAll, ...(playback && program ? { playback, timeline: program.timeline } : {}) };
    this.set({});
    if (playback) this.look();
  }

  /** Looks at the next frame, when it had stopped looking. */
  private wake(): void {
    if (this.frame === 0 && !this.isGone) this.frame = requestAnimationFrame(this.look);
  }

  /** Whether the next frame can bring something by itself. A drawing that is still, or that a person stopped, does not wake the page. */
  private get isBusy(): boolean {
    const { playback, timeline, isAll } = this.current;
    if (!playback || this.isGone) return false;
    if (playback.playing) return true;
    const isEnd = timeline !== undefined && playback.now >= timeline.totalMs - 1;
    return (isEnd && isAll) || ((isEnd || playback.ended) && this.queue.length > 0);
  }

  private readonly look = (): void => {
    this.advance();
    // What it started may have asked for a frame already.
    cancelAnimationFrame(this.frame);
    this.frame = this.isBusy ? requestAnimationFrame(this.look) : 0;
  };

  /** At each frame: the end of what plays is where the next thing starts. */
  private advance(): void {
    const { playback, showing, timeline } = this.current;
    if (!playback) return;
    const now = playback.tick();
    if (playback.playing) {
      this.endedAt = undefined;
      return;
    }
    const isEnd = timeline !== undefined && now >= timeline.totalMs - 1;
    if (isEnd && showing.kind === 'case') this.finishCase(showing.id);
    if (this.current.isAll && isEnd) {
      this.endedAt ??= CLOCK();
      if (CLOCK() - this.endedAt < PAUSE_MS) return;
      const { cases } = this.programs;
      const next = cases[cases.findIndex(({ id }) => id === (showing.kind === 'case' ? showing.id : '')) + 1];
      if (next) {
        this.startCase(next.id, true);
        return;
      }
      this.set({ isAll: false });
    }
    // A pause is not an end: what waits goes on waiting.
    if (!isEnd && !playback.ended) return;
    const id = this.queue.shift();
    const tap = id === undefined ? undefined : this.tapOf(id);
    if (tap) this.startTap(tap);
  }

  private finishCase(id: string): void {
    const result = this.result;
    if (result && this.current.results.get(id) !== result) this.set({ results: new Map(this.current.results).set(id, result) });
  }

  private set(change: Partial<StageState>): void {
    this.current = { ...this.current, ...change, waiting: this.queue.map((id) => this.nameOf(id)) };
    for (const listener of this.listeners) listener();
  }
}

/** How many of the cases that expect something answered it. */
export function scoreOf(cases: readonly PlayableCase[], results: ReadonlyMap<string, CaseResult>): { good: number; count: number } {
  const seen = cases.flatMap(({ id }) => results.get(id)?.isAsExpected ?? []);
  return { good: seen.filter(Boolean).length, count: seen.length };
}
