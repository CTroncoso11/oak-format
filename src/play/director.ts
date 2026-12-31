import type { CaseResult, PlayableCase } from '@engine/player/programs';
import { Playback } from '@engine/player/playback';
import type { Showing, StageState } from '@engine/player/stage';
import { HINT_CLASS, dressTaps, focusTap, focusedTap, listenTaps, nameIn } from '@engine/player/touch';
import { playTexts } from '@engine/i18n/play';
import type { Host } from '../part.ts';
import type { Drawing, Playable, Round, Scenery, Seen } from '../protocol.ts';
import { speaking } from '../speaking.ts';

/** Between one scenario and the next one, to read its mark. */
const PAUSE_MS = 1400;
const now = (): number => performance.now();

const isHint = ({ effect }: Animation): boolean => effect instanceof KeyframeEffect && effect.target?.closest(`.${HINT_CLASS}`) != null;

const NOTHING: Playable = { taps: [], scenarios: [] };

const showingOf = ({ motion, program }: Scenery, nameOf: (id: string) => string): Showing => {
  if (program) return 'tap' in program ? { kind: 'tap', id: program.tap, name: nameOf(program.tap) } : { kind: 'case', id: program.scenario };
  return { kind: motion ? 'own' : 'still' };
};

/**
 * Plays one thing at a time: the animation of the file, a scenario or a tap. A tap that comes while something plays waits for its
 * end and then runs once. The drawing side makes each drawing, so between a touch and its drawing there is a wait.
 */
export class Director {
  state: StageState = { showing: { kind: 'still' }, waiting: [], results: new Map(), isAll: false };
  private play = NOTHING;
  private svg: SVGSVGElement | undefined;
  private scenery: Scenery = {};
  private round: Round | undefined;
  private readonly queue: string[] = [];
  private readonly listeners = new Set<() => void>();
  private readonly stopListening: () => void;
  /** A drawing was asked for and is not here yet. */
  private isWaiting = false;
  /** The frame that it waits for; 0 when it does not look. */
  private frame = 0;
  private isGone = false;
  private endedAt: number | undefined;
  /** The end of this round is already told. The same case gives the same result again, so the result does not say it. */
  private isTold = false;
  private focused: string | undefined;
  /** What the play button of the viewer says of the animation of the file. */
  private isOwnPlaying: boolean | undefined;

  constructor(private readonly host: Host) {
    this.stopListening = listenTaps(host.canvas, (id) => this.tap(id));
  }

  get drives(): boolean {
    return this.play.taps.length > 0 || this.play.scenarios.length > 0;
  }

  get scenarios(): readonly PlayableCase[] {
    return this.play.scenarios;
  }

  get hasTaps(): boolean {
    return this.play.taps.length > 0;
  }

  subscribe(listener: () => void): void {
    this.listeners.add(listener);
  }

  leave(): void {
    this.focused = focusedTap(this.host.root);
  }

  forget(): void {
    this.queue.length = 0;
    this.set({ results: new Map(), isAll: false });
  }

  shown(svg: SVGSVGElement, { play = NOTHING, round }: Drawing, scenery: Scenery): void {
    this.stopLooking();
    this.play = play;
    this.svg = svg;
    this.scenery = scenery;
    this.isWaiting = false;
    this.isTold = false;
    this.endedAt = undefined;
    const isCalm = this.host.isCalm();
    const showing = showingOf(scenery, (id) => this.nameOf(id));
    if (showing.kind !== 'case') this.state = { ...this.state, isAll: false };
    this.dressTaps(svg, isCalm);
    // With less motion the animation of the file stays still, as in any other file; what a person asks for is seen step by step.
    this.round = isCalm && scenery.motion && !scenery.program ? undefined : round;
    const { playback: _playback, timeline: _timeline, ...rest } = this.state;
    this.isOwnPlaying = undefined;
    this.state = { ...rest, showing, ...(this.round ? this.playing(svg, this.round, isCalm) : {}) };
    this.set({});
    if (this.state.playback) this.look();
  }

  playScenario(id: string): void {
    this.queue.length = 0;
    this.startScenario(id, false);
  }

  playAll(): void {
    const [first] = this.play.scenarios;
    if (!first) return;
    this.queue.length = 0;
    this.set({ results: new Map() });
    this.startScenario(first.id, true);
  }

  stopAll(): void {
    this.state.playback?.pause();
    this.set({ isAll: false });
  }

  /** As when it was opened. */
  reset(): void {
    this.queue.length = 0;
    this.set({ isAll: false });
    this.ask({ ...this.moment, ...(this.host.options.animated ? { motion: {} } : {}) });
  }

  pick(moment: number): void {
    this.queue.length = 0;
    this.set({ isAll: false });
    this.ask({ moment, ...(this.scenery.motion ? { motion: this.scenery.motion } : {}) });
  }

  destroy(): void {
    this.isGone = true;
    this.stopLooking();
    this.stopListening();
    this.listeners.clear();
  }

  private get moment(): Pick<Scenery, 'moment'> {
    return this.scenery.moment === undefined ? {} : { moment: this.scenery.moment };
  }

  private playing(svg: SVGSVGElement, { timeline }: Round, isCalm: boolean): Pick<StageState, 'playback' | 'timeline'> {
    const page = { getAnimations: () => (svg.getAnimations?.({ subtree: true }) ?? []).filter((animation) => !isHint(animation)) };
    const playback = new Playback(page, timeline, { clock: now, calm: isCalm, keepsMoving: !isCalm, onMove: () => this.wake() });
    // This part may come after its drawing, which moves since then.
    playback.seek(0);
    return { playback, timeline };
  }

  /**
   * The hints bring their styles with them. Here they are in the styles of the viewer, because a strict content policy refuses the
   * others, and complains of them as soon as they are on the page: so the drawing leaves it for a moment.
   */
  private dressTaps(svg: SVGSVGElement, isCalm: boolean): void {
    if (this.play.taps.length === 0) return;
    const say = (name: string): string => speaking(this.host.lang, () => playTexts().stage.tap(name));
    const place = svg.parentNode;
    svg.remove();
    dressTaps(svg, this.play.taps, { calm: isCalm, quiet: this.state.isAll, say });
    svg.querySelector(':scope > style')?.remove();
    place?.append(svg);
    if (this.focused !== undefined) focusTap(svg, this.focused);
  }

  private nameOf(id: string): string {
    return this.svg ? nameIn(this.svg, id) : id;
  }

  private tap(id: string): void {
    if (!this.play.taps.some((tap) => tap.id === id)) return;
    this.host.options.onTap?.(id);
    const { playback, isAll } = this.state;
    if (!playback?.playing && !isAll && !this.isWaiting) return this.startTap(id);
    if (this.queue.includes(id)) return;
    this.queue.push(id);
    if (!isAll) playback?.endRound();
    this.set({});
  }

  /** What is seen now, for a tap that starts there. */
  private get seen(): Seen | undefined {
    const { scenery, round, state } = this;
    const { program, motion } = scenery;
    if (round?.end) return { start: round.end };
    if (!state.playback) return undefined;
    const ms = state.playback.now;
    if (program) return 'scenario' in program ? { scenario: program.scenario, ms } : undefined;
    return motion && { motion, ms };
  }

  private startTap(tap: string): void {
    const after = this.seen;
    this.ask({ ...this.moment, program: { tap, ...(after ? { after } : {}) } });
  }

  private startScenario(id: string, isAll: boolean): void {
    if (!this.play.scenarios.some((scenario) => scenario.id === id)) return;
    this.set({ isAll });
    this.ask({ ...this.moment, program: { scenario: id } });
  }

  private ask(scenery: Scenery): void {
    this.stopLooking();
    this.isWaiting = true;
    this.host.go(scenery).catch(() => {
      this.isWaiting = false;
      this.set({ isAll: false });
      this.wake();
    });
  }

  private stopLooking(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  /** Looks at the next frame, when it had stopped looking. */
  private wake(): void {
    if (this.frame === 0 && !this.isWaiting && !this.isGone) this.frame = requestAnimationFrame(this.look);
  }

  /** Whether the next frame can bring something by itself. A drawing that is still, or that a person stopped, does not wake the page. */
  private get isBusy(): boolean {
    const { playback, timeline, isAll } = this.state;
    if (!playback || this.isWaiting || this.isGone) return false;
    if (playback.playing || this.queue.length > 0) return true;
    return isAll && timeline !== undefined && playback.now >= timeline.totalMs - 1;
  }

  private readonly look = (): void => {
    this.advance();
    // What it started may have asked for a frame already.
    this.stopLooking();
    if (this.isBusy) this.frame = requestAnimationFrame(this.look);
  };

  /** At each frame: the end of what plays is where the next thing starts. */
  private advance(): void {
    const { playback, showing, timeline } = this.state;
    if (!playback) return;
    const at = playback.tick();
    this.tell();
    if (playback.playing) {
      this.endedAt = undefined;
      return;
    }
    const isEnd = timeline !== undefined && at >= timeline.totalMs - 1;
    if (isEnd && showing.kind === 'case') this.finish(showing.id);
    if (this.state.isAll && isEnd) {
      this.endedAt ??= now();
      if (now() - this.endedAt < PAUSE_MS) return;
      const { scenarios } = this.play;
      const next = scenarios[scenarios.findIndex(({ id }) => id === (showing.kind === 'case' ? showing.id : '')) + 1];
      if (next) return this.startScenario(next.id, true);
      this.set({ isAll: false });
    }
    const tap = this.queue.shift();
    if (tap !== undefined) this.startTap(tap);
  }

  private finish(id: string): void {
    const result: CaseResult | undefined = this.round?.result;
    if (!result || this.isTold) return;
    this.isTold = true;
    this.set({ results: new Map(this.state.results).set(id, result) });
    const scenario = this.play.scenarios.find((item) => item.id === id);
    const { answer, isAsExpected } = result;
    this.host.options.onScenario?.({
      id,
      ...(scenario?.title === undefined ? {} : { title: scenario.title }),
      ...(answer === undefined ? {} : { answer }),
      ...(scenario?.expect === undefined ? {} : { expected: scenario.expect }),
      ...(isAsExpected === undefined ? {} : { isAsExpected }),
    });
  }

  private set(change: Partial<StageState>): void {
    this.state = { ...this.state, ...change, waiting: this.queue.map((id) => this.nameOf(id)) };
    this.tell();
  }

  private tell(): void {
    const { showing, playback } = this.state;
    if (showing.kind === 'own' && playback && playback.playing !== this.isOwnPlaying) {
      this.isOwnPlaying = playback.playing;
      this.host.ended(!playback.playing);
    }
    for (const listener of this.listeners) listener();
  }
}
