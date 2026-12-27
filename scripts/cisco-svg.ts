import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';
import { optimize } from 'svgo';

/*
 * tsx scripts/cisco-svg.ts <folder of the .eps files> <folder for the .svg files>
 *
 * Cisco gives its icons as .eps: "Icons for printed collateral, PMS 3015" of
 * https://www.cisco.com/c/en/us/about/brand-center/network-topology-icons.html
 * This only changes the format, because Cisco does not allow a changed drawing. It needs Ghostscript and Poppler.
 */
const [, , from, to] = process.argv;
if (from === undefined || to === undefined) throw new Error('Say the folder of the .eps files and the folder for the .svg files.');
const run = promisify(execFile);
const GHOSTSCRIPT = process.platform === 'win32' ? 'gswin64c' : 'gs';
const DPI = 432;

/** A shortcut of Windows, two photos, an empty one, and three sheets with texts or two sizes of the same drawing. */
const NOT_ICONS = new Set(['shortcut to asa.ps', 'MXE', 'safeharbor icon', 'car', 'svx', 'internet streamer', 'mobile streamer']);

/** The letters come as `<use>` of a shape; the shape goes in its place, because in Oak a `<use>` is an icon. */
function withLettersInPlace(svg: string): string {
  const shapes = new Map([...svg.matchAll(/<g id="(glyph-[\d-]+)">\s*([\s\S]*?)\s*<\/g>/g)].map(([, id = '', shape = '']) => [id, shape]));
  return svg
    .replace(/<g>\s*(?:<g id="glyph-[\d-]+">[\s\S]*?<\/g>\s*)+<\/g>/g, '')
    .replace(/<use xlink:href="#(glyph-[\d-]+)" x="([^"]*)" y="([^"]*)"\/>/g, (_, id: string, x: string, y: string) => {
      const shape = shapes.get(id);
      if (shape === undefined) throw new Error(`No letter ${id}`);
      return `<g transform="translate(${x} ${y})">${shape}</g>`;
    });
}

const hex = (percent: string): string => Math.round(Number(percent) * 2.55).toString(16).padStart(2, '0');
/** Same drawing with less text: SVGO, with three decimals of a point. */
const smaller = (svg: string): string =>
  optimize(svg.replace(/rgb\(([\d.]+)%, ([\d.]+)%, ([\d.]+)%\)/g, (_, r: string, g: string, b: string) => `#${hex(r)}${hex(g)}${hex(b)}`), { multipass: true, floatPrecision: 3 }).data;

/** Where the drawing is, when the page is mostly empty: x, y, width and height in points. */
function drawingIn(pgm: Buffer): string | undefined {
  const [head = '', w = '', h = ''] = /^P5\s+(\d+)\s+(\d+)\s+\d+\s/.exec(pgm.subarray(0, 40).toString('latin1')) ?? [];
  const [width, height] = [Number(w), Number(h)];
  let [left, top, right, bottom] = [width, height, 0, 0];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if ((pgm[head.length + y * width + x] ?? 255) > 250) continue;
      left = Math.min(left, x);
      right = Math.max(right, x + 1);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y + 1);
    }
  }
  if (right <= left || Math.max((right - left) / width, (bottom - top) / height) > 0.8) return undefined;
  const edge = Math.max(right - left, bottom - top) * 0.02;
  return [left - edge, top - edge, right - left + 2 * edge, bottom - top + 2 * edge].map((n) => ((n * 72) / DPI).toFixed(3)).join(' ');
}

const work = mkdtempSync(join(tmpdir(), 'oak-cisco-'));
mkdirSync(to, { recursive: true });
const names = readdirSync(from).filter((file) => file.endsWith('.eps')).map((file) => basename(file, '.eps')).filter((name) => !NOT_ICONS.has(name));
const waiting = names.entries();

async function convertNext(): Promise<void> {
  for (const [i, name] of waiting) {
    const at = join(work, String(i));
    await run(GHOSTSCRIPT, ['-q', '-dSAFER', '-dBATCH', '-dNOPAUSE', '-dEPSCrop', '-dAutoRotatePages=/None', '-sColorConversionStrategy=RGB', '-sDEVICE=pdfwrite', `-sOutputFile=${at}.pdf`, join(from ?? '', `${name}.eps`)]);
    await Promise.all([run('pdftocairo', ['-svg', '-noshrink', '-nocenter', `${at}.pdf`, `${at}.svg`]), run('pdftoppm', ['-gray', '-r', String(DPI), '-singlefile', `${at}.pdf`, at])]);
    const place = drawingIn(readFileSync(`${at}.pgm`));
    const svg = withLettersInPlace(readFileSync(`${at}.svg`, 'utf8')).replace(/ width="[^"]*" height="[^"]*" viewBox="([^"]*)"/, (_, page: string) => ` viewBox="${place ?? page}"`);
    writeFileSync(join(to ?? '', `${name}.svg`), smaller(svg));
    if (place !== undefined) console.log(name, 'without the empty space:', place);
  }
}
try {
  await Promise.all(Array.from({ length: Math.min(6, availableParallelism()) }, convertNext));
} finally {
  rmSync(work, { recursive: true, force: true });
}
console.log(names.length, 'icons');
