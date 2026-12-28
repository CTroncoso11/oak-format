import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { sha256 } from '../../engine/src/sha256.ts';

/** How a drawing is called for the golden files. */
export type GoldenRender = (text: string, options?: { theme?: 'light' | 'dark'; animated?: boolean }) => Promise<{ svg: string }>;

export interface GoldenDrawing {
  light: string;
  dark: string;
  animated?: string;
}

export const GOLDEN_DIR = import.meta.dirname;
export const GOLDEN_FILES = join(GOLDEN_DIR, 'files');
export const GOLDEN_JSON = join(GOLDEN_DIR, 'drawings.json');
export const GOLDEN_SVGS = join(GOLDEN_DIR, 'svgs');

/** Six drawings kept whole, to look at a difference. */
export const SAMPLES = ['arch.oak', 'flow.oak', 'styles.oak', 'graficos-con-datos.oak', 'compra-con-escenarios.oak', 'gallery-payment.oak'] as const;

export const goldenFiles = (): { name: string; text: string }[] =>
  readdirSync(GOLDEN_FILES)
    .filter((name) => name.endsWith('.oak'))
    .sort()
    .map((name) => ({ name, text: readFileSync(join(GOLDEN_FILES, name), 'utf8') }));

const bodyOf = (svg: string): string => {
  const mark = /^<svg\b[^>]*\bdata-oak-mark="([^"]+)"/.exec(svg)?.[1];
  const body = svg.replace(/^<svg\b[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/<style>[\s\S]*?<\/style>/g, '');
  return mark === undefined ? body : body.replaceAll(mark, 'MARK');
};

/** Whether the animated drawing has something more than the still one. */
export const moves = (still: string, animated: string): boolean => bodyOf(still) !== bodyOf(animated);

/** The SHA-256 of the light, dark and (when it moves) animated drawings. */
export async function hashesOf(render: GoldenRender, text: string): Promise<{ hashes: GoldenDrawing; light: string }> {
  const light = (await render(text)).svg;
  const dark = (await render(text, { theme: 'dark' })).svg;
  const animated = (await render(text, { animated: true })).svg;
  const hashes: GoldenDrawing = { light: sha256(light), dark: sha256(dark), ...(moves(light, animated) ? { animated: sha256(animated) } : {}) };
  return { hashes, light };
}
