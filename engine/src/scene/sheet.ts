import { addStyle, type MarkupElement } from '../motion/markup.js';
import { Rules, type Channel } from './keyframes.js';
import { channelOf, type Move } from './moves.js';
import type { SceneValue } from './types.js';

/* What a scene adds to its drawing apart from the drawing itself: rules, and definitions with a number for a name. */

export class Sheet {
  readonly rules: Rules;
  readonly defs: MarkupElement[] = [];
  private count = 0;
  private forCalm: Sheet | undefined;

  /** `prefix`: how every name starts. */
  constructor(
    private readonly loop: boolean,
    private readonly prefix: string,
  ) {
    this.rules = new Rules(loop, prefix);
  }

  /** What plays for who asks for less motion, in place of the rest. */
  get calm(): Sheet {
    return (this.forCalm ??= new Sheet(this.loop, `${this.prefix}-calm`));
  }

  /** The rules of `calm`, or '' when nothing has any. */
  writeCalm(): string {
    return this.forCalm?.rules.write() ?? '';
  }

  newId(): string {
    return `${this.prefix}-d${this.count++}`;
  }

  /** Plays a move in all these elements. */
  play(elements: readonly MarkupElement[], move: Move | undefined, declaration: (value: SceneValue) => string): void {
    if (move) this.run(elements, channelOf(move, declaration), move.always);
  }

  run(elements: readonly MarkupElement[], channel: Channel, always = false): void {
    for (const el of elements) this.rules.add(el, [channel], always);
  }

  /** The same, for a place that the drawing has not painted: `still` is there too when nothing plays. */
  show(elements: readonly MarkupElement[], still: SceneValue | undefined, move: Move | undefined, declaration: (value: SceneValue) => string): void {
    if (still !== undefined) for (const el of elements) addStyle(el, declaration(still));
    this.play(elements, move, declaration);
  }
}
