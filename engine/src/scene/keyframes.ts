import { addClass, type MarkupElement } from '../motion/markup.js';
import { curveOf } from './easing.js';
import type { SceneEase } from './types.js';

/* The rules of what moves. Each property has its own `@keyframes`, so each one arrives to its points with its own curve. */

/** One property of one element in time. `value` is a whole declaration, as `opacity:0`. */
export interface Channel {
  points: readonly { atMs: number; value: string; ease?: SceneEase | undefined }[];
  /** How long its round is. */
  totalMs: number;
  /** When it starts to count; a negative one is already going when the drawing starts. */
  delayMs?: number;
}

/** A curve as CSS writes it. */
export const timingOf = (ease: SceneEase): string => (ease === 'jump' ? 'step-end' : ease === 'linear' ? 'linear' : `cubic-bezier(${curveOf(ease).join(',')})`);
const decimals = (value: number, digits: number): number => Number(value.toFixed(digits)) || 0;
const time = (ms: number): string => `${decimals(ms, 3)}ms`;

/** The least that two frames are apart, in percent. */
export const PLACE = 0.0001;

/** CSS uses the curve of a point to go to the next one, so each curve is written one point before. */
function frames({ points, totalMs }: Channel): string {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) return '';
  const whole = [...(first.atMs > 0 ? [{ ...first, atMs: 0 }] : []), ...points, ...(last.atMs < totalMs ? [{ ...last, atMs: totalMs, ease: 'linear' as const }] : [])];
  const places = whole.map(({ atMs }) => decimals(Math.min(100, (atMs / totalMs) * 100), 4));
  // A change at once ends one stretch and starts another in the same instant, and two frames cannot have the same place.
  for (let i = places.length - 2; i >= 0; i--) places[i] = Math.min(places[i] ?? 0, decimals((places[i + 1] ?? 0) - PLACE, 4));
  return whole
    .flatMap(({ value }, i) => {
      const at = places[i] ?? 0;
      const next = whole[i + 1];
      const ease = next && next.value !== value ? timingOf(next.ease ?? 'smooth') : 'linear';
      return at < 0 ? [] : [`${at}%{${value}${ease === 'linear' ? '' : `;animation-timing-function:${ease}`}}`];
    })
    .join('');
}

/** The `@keyframes` of a channel. */
export const keyframesOf = (name: string, channel: Channel): string => `@keyframes ${name}{${frames(channel)}}`;

/** Collects the animations of a drawing: equal ones share their `@keyframes`, and elements that do the same share their rule. */
export class Rules {
  private readonly names = new Map<string, string>();
  private readonly rules = new Map<string, string>();
  private readonly animations = new Map<MarkupElement, string[]>();
  private readonly loop: boolean;
  private readonly prefix: string;

  /** `prefix` starts every name, so two drawings of a page do not share theirs. */
  constructor(loop: boolean, prefix = 'oaks') {
    this.loop = loop;
    this.prefix = prefix;
  }

  /** `always`: an animation that does not stop with the round. A channel with one value for the whole round counts: it may not be the one that the drawing has. */
  add(el: MarkupElement, channels: readonly Channel[], always = false): void {
    for (const channel of channels) {
      if (channel.points.length === 0 || channel.totalMs <= 0) continue;
      const delay = channel.delayMs ? ` ${time(channel.delayMs)}` : '';
      this.addWritten(el, `${this.nameOf(frames(channel))} ${time(channel.totalMs)} linear${delay} ${this.loop || always ? 'infinite' : '1'} both`);
    }
  }

  /** An animation that another part of the drawing has already defined, which goes in the same list. */
  addWritten(el: MarkupElement, animation: string): void {
    this.animations.set(el, [...(this.animations.get(el) ?? []), animation]);
  }

  /** `el` does the same as another element does until now. */
  follow(other: MarkupElement, el: MarkupElement): void {
    const list = this.animations.get(other);
    if (list) this.animations.set(el, [...list]);
  }

  has(el: MarkupElement): boolean {
    return this.animations.has(el);
  }

  /** Marks the elements and gives the rules. An id in the selector makes them win over any rule of the theme and of the presets. */
  write(): string {
    for (const [el, list] of this.animations) {
      const animation = list.join(',');
      const known = this.rules.get(animation) ?? `${this.prefix}-${this.rules.size}`;
      this.rules.set(animation, known);
      addClass(el, known);
    }
    const keyframes = [...this.names].map(([body, name]) => `@keyframes ${name}{${body}}`);
    return [...keyframes, ...[...this.rules].map(([animation, name]) => `:is(#oak,.${name}){animation:${animation}}`)].join('');
  }

  private nameOf(body: string): string {
    const known = this.names.get(body) ?? `${this.prefix}-k${this.names.size}`;
    this.names.set(body, known);
    return known;
  }
}
