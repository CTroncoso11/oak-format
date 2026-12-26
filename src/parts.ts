import type { Supply } from './protocol.ts';

/** The files of the package that are loaded only when a diagram needs them. */
export interface Parts {
  drawUrl(): URL;
  layoutUrl(): URL;
  wasmUrl(): URL;
  draw(): Promise<typeof import('./draw.ts')>;
  layout(): Promise<typeof import('./elk.ts')>;
  icons: Supply['icons'];
}
