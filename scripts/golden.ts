import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from '../dist/index.js';
import { GOLDEN_JSON, GOLDEN_SVGS, SAMPLES, goldenFiles, hashesOf, type GoldenDrawing } from '../test/golden/render.ts';

/** Draws every golden file again and writes the hashes, and six whole drawings to look at a difference. */
const drawings: Record<string, GoldenDrawing> = {};
const samples = new Map<string, string>();
for (const { name, text } of goldenFiles()) {
  const { hashes, light } = await hashesOf(render, text);
  drawings[name] = hashes;
  if (SAMPLES.some((sample) => sample === name)) samples.set(name.replace(/\.oak$/, '.svg'), light);
}
writeFileSync(GOLDEN_JSON, `${JSON.stringify(drawings, null, 2)}\n`);
rmSync(GOLDEN_SVGS, { recursive: true, force: true });
mkdirSync(GOLDEN_SVGS, { recursive: true });
for (const [name, svg] of samples) writeFileSync(join(GOLDEN_SVGS, name), svg);
console.log(`${Object.keys(drawings).length} drawings and ${samples.size} whole drawings in test/golden`);
