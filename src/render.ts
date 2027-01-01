import { OakError } from './errors.ts';
import { draw } from './service.ts';
import { standalone } from './standalone.ts';
import { TEXTS, langOf } from './texts.ts';
import type { PaintResult, RenderOptions, RenderResult } from './types.ts';

/** Browsers refuse a canvas with more pixels than this. */
const MAX_PIXELS = 16_000_000;
const MAX_SIDE = 16_000;

/** Draws the text as a standalone SVG. Works in the browser and on a server. */
export async function render(text: string, options: RenderOptions = {}): Promise<RenderResult> {
  const { svg, width, height, warnings, places } = await draw(text, options, options.animated ? { motion: {} } : {});
  return { svg: standalone(svg), width, height, places: structuredClone(places), warnings: [...warnings] };
}

async function pictureOf(svg: string, options: RenderOptions): Promise<HTMLImageElement> {
  const picture = new Image();
  picture.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  try {
    await picture.decode();
  } catch {
    throw new OakError([], TEXTS[langOf(options.lang)].noPicture);
  }
  return picture;
}

/** Draws the text on a canvas, with as many pixels as the screen needs. The canvas takes the size of the drawing and shrinks with its container. */
export async function paint(canvas: HTMLCanvasElement, text: string, options: RenderOptions = {}): Promise<PaintResult> {
  const { svg, width, height, title, warnings } = await draw(text, options, {});
  const picture = await pictureOf(svg, options);
  const density = Math.min(devicePixelRatio || 1, Math.sqrt(MAX_PIXELS / (width * height)), MAX_SIDE / Math.max(width, height));
  canvas.width = Math.round(width * density);
  canvas.height = Math.round(height * density);
  Object.assign(canvas.style, { width: `${width}px`, height: 'auto', maxWidth: '100%' });
  canvas.getContext('2d')?.drawImage(picture, 0, 0, canvas.width, canvas.height);
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', title || TEXTS[langOf(options.lang)].diagram);
  return { width, height, warnings: [...warnings] };
}
