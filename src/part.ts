import type { Drawing, Scenery } from './protocol.ts';
import type { MountOptions, OakLang } from './types.ts';

/** What a viewer gives to the parts that only some files need. */
export interface Host {
  root: ShadowRoot;
  /** All that the viewer shows, one thing below another; `frame` has the drawing. */
  view: HTMLElement;
  frame: HTMLElement;
  /** `canvas` holds the SVG, which is another one with each drawing. The fingers are caught by `stage`. */
  canvas: HTMLElement;
  stage: HTMLElement;
  options: MountOptions;
  lang: OakLang;
  /** Ends with the viewer. */
  signal: AbortSignal;
  /** The person asks for less motion. */
  isCalm(): boolean;
  /** Shows the same text in another way. Ends when it is on the page. */
  go(scenery: Scenery): Promise<void>;
  /** Says whether the animation of the file has stopped, for the play button. */
  ended(on: boolean): void;
}

export interface Part {
  css: string;
  /** Another drawing is on the page. */
  shown(svg: SVGSVGElement, drawing: Drawing, scenery: Scenery): void;
  destroy(): void;
}
