import type { Supply } from './protocol.ts';

/** The files of the package that are loaded only when a diagram needs them. */
export interface Parts {
  drawUrl(): URL | Promise<URL>;
  layoutUrl(): URL | Promise<URL>;
  wasmUrl(): URL | Promise<URL>;
  draw(): Promise<typeof import('./draw.ts')>;
  layout(): Promise<typeof import('./elk.ts')>;
  play(): Promise<typeof import('./play.ts')>;
  body(): Promise<typeof import('./body.ts')>;
  icons: Supply['icons'];
}
