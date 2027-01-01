import type { Supply } from './protocol.ts';

/** The files of the package that are loaded only when a diagram needs them. */
export interface Parts {
  drawUrl(): URL | Promise<URL>;
  draw(): Promise<typeof import('./draw.ts')>;
  play(): Promise<typeof import('./play.ts')>;
  body(): Promise<typeof import('./body.ts')>;
  icons: Supply['icons'];
}
