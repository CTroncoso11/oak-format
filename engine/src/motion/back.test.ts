import { describe, expect, it } from 'vitest';
import { parseOak } from '../dsl/index.js';
import { readDiagram } from '../read-diagram.js';
import { renderDiagram } from '../render/index.js';
import { reframe, viewBoxOf } from '../svg.js';
import { applyMotion, timelineDurationMs } from './apply.js';
import { backLoopMs, backMotionCss, backMovesOf, liveBackCss } from './back.js';

const drawn = async (page: string, rest = 'a "A"\nb "B"\na -> b\n'): Promise<string> => {
  const { data } = parseOak(`flow format 5\nstyle page [${page}]\n${rest}`);
  return (await renderDiagram(readDiagram(data).spec)).svg;
};
const FULL = 'fill: "#05080f", aura: "#0e7490", auraTo: "#7e22ce", pattern: grid, patternSize: 30';

describe('the background that moves by itself', () => {
  it('is still, and draws the same, without its fields or with none', async () => {
    const still = await drawn(FULL);
    expect(backMovesOf(still)).toEqual([]);
    expect(applyMotion(still, {})).toBe(still);
    expect(await drawn(`${FULL}, patternMotion: none, auraMotion: none, speed: fast`)).toBe(still);
  });

  it('does not move what the page does not draw', async () => {
    expect(backMovesOf(await drawn('fill: "#05080f", patternMotion: drift, auraMotion: pulse'))).toEqual([]);
  });

  it('says what moves and how fast, and plays it', async () => {
    const svg = await drawn(`${FULL}, patternMotion: drift, auraMotion: pulse, speed: slow`);
    expect(backMovesOf(svg)).toEqual([{ layer: 'pattern', motion: 'drift', speed: 'slow' }, { layer: 'aura', motion: 'pulse', speed: 'slow' }]);
    const out = applyMotion(svg, {});
    expect(out).toContain('@keyframes oak-back-pattern-drift');
    expect(out).toContain('@keyframes oak-back-aura-pulse');
    expect(out).toMatch(/prefers-reduced-motion/);
    expect(out).toMatch(/@media print/);
  });

  it('goes one whole tile, over a layer that is one tile bigger and stays so in a bigger frame', async () => {
    const svg = await drawn(`${FULL}, patternMotion: drift`);
    const layer = (text: string): number[] => (/<rect class="oak-page-fill" x="([-\d.]+)" y="[-\d.]+" width="([\d.]+)"[^>]*data-layer="pattern" style="--back-x:30px;--back-y:30px;/.exec(text) ?? []).slice(1).map(Number);
    const frame = viewBoxOf(svg);
    expect(layer(svg)).toEqual([(frame?.x ?? 0) - 30, (frame?.width ?? 0) + 60]);
    expect(layer(reframe(svg, { x: -100, y: -100, width: 900, height: 900 }))).toEqual([-130, 960]);
    expect(svg).toMatch(/<g class="oak-page-back"[^>]* clip-path="url\(#oak-back-[^)]*\)">/);
  });

  it('ends its loop as it started', async () => {
    const svg = await drawn(`${FULL}, patternMotion: drift, auraMotion: drift`);
    const totalMs = timelineDurationMs(svg, {});
    const moves = backMovesOf(svg);
    expect(totalMs).toBe(backLoopMs(moves));
    const periods = [...backMotionCss(moves, totalMs).matchAll(/ ([\d.]+)ms (?:linear|ease-in-out) infinite/g)].map((m) => Number(m[1]));
    expect(periods).toHaveLength(2);
    for (const period of periods) expect(totalMs / period).toBeCloseTo(Math.round(totalMs / period), 3);
  });

  it('goes along with a preset and with the movement of a line', async () => {
    const svg = await drawn(`${FULL}, patternMotion: pulse`, 'a "A"\nb "B"\na -> b [motion: dot]\n');
    for (const options of [{}, { preset: 'pulse' as const }]) expect(applyMotion(svg, options)).toContain('@keyframes oak-back-pattern-pulse');
  });

  it('has a rule for each movement and each speed for a canvas', () => {
    expect(liveBackCss().match(/infinite}/g)).toHaveLength(12);
    expect(liveBackCss().match(/@keyframes/g)).toHaveLength(4);
  });
});
