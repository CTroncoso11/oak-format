import { addStyle, elementsOf, type MarkupElement } from '../motion/markup.js';
import { Rules, type Channel } from './keyframes.js';
import { channelOf, type Move } from './moves.js';
import { Tones } from '../render/palette.js';
import type { SceneValue } from './types.js';

/* What a scene adds to its drawing apart from the drawing itself: rules, and definitions with a number for a name. */

export class Sheet {
  readonly rules: Rules;
  readonly defs: MarkupElement[] = [];
  private readonly ids = new Map<string, string>();
  private count = 0;
  private forCalm: Sheet | undefined;

  /** `prefix`: how every name starts. `tones`: the colours that are others in a dark page. */
  constructor(
    private readonly loop: boolean,
    private readonly prefix: string,
    readonly tones: Tones = new Tones(),
  ) {
    this.rules = new Rules(loop, prefix);
  }

  /** What plays for who asks for less motion, in place of the rest. */
  get calm(): Sheet {
    return (this.forCalm ??= new Sheet(this.loop, `${this.prefix}-calm`, this.tones));
  }

  /** The rules of `calm`, or '' when nothing has any. */
  writeCalm(): string {
    return this.forCalm?.rules.write() ?? '';
  }

  newId(): string {
    return `${this.prefix}-d${this.count++}`;
  }

  /** The id of a definition that several pieces use: `markupOf` writes it the first time that somebody asks for it. */
  shared(key: string, markupOf: (id: string) => string): string {
    const known = this.ids.get(key);
    if (known !== undefined) return known;
    const id = this.newId();
    this.ids.set(key, id);
    this.defs.push(...elementsOf(markupOf(id)));
    return id;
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
