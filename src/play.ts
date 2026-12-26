import { TAP_CSS } from '@engine/player/touch';
import { Bar } from './play/bar.ts';
import { PLAY_CSS } from './play/css.ts';
import { Director } from './play/director.ts';
import type { Host, Part } from './part.ts';

/** Taps, scenarios and the moments of a heat map: loaded with the first file that has some. */
export interface PlayPart extends Part {
  /** It says when the animation of the file ends. */
  readonly drives: boolean;
  /** The drawing on the page is about to be another one. */
  leave(): void;
  /** The text is about to be another one. */
  forget(): void;
  scenario(id: string | undefined): void;
}

export function createPlay(host: Host): PlayPart {
  const director = new Director(host);
  const bar = host.options.controls === false ? undefined : new Bar(host, director);
  return {
    css: TAP_CSS + PLAY_CSS,
    get drives() {
      return director.drives;
    },
    shown(svg, drawing, scenery) {
      director.shown(svg, drawing, scenery);
      bar?.shown(drawing.play, scenery);
    },
    leave: () => director.leave(),
    forget: () => director.forget(),
    scenario: (id) => (id === undefined ? director.playAll() : director.playScenario(id)),
    destroy() {
      director.destroy();
      bar?.destroy();
    },
  };
}
