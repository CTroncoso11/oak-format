import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { followImports } from '../../testing/import-graph.js';
import { lookTexts } from '../../i18n/look.js';
import { colorProblems, formatProblem, styleProblems, togetherProblems } from './rules.js';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '../..');

describe('the rules of a look', () => {
  it('need no package, so a page can read the text without Zod', () => {
    expect(followImports(['model/look/rules.ts', 'model/look/definitions.ts'], { base: SRC }).packages).toEqual([]);
    expect(followImports(['dsl/index.ts'], { base: SRC }).packages).toEqual([]);
  });

  it('say the values that a property takes', () => {
    expect(styleProblems('.a', { order: 1, line: 'wavy', shadow: 'soft' })).toEqual([{ path: ['line'], message: 'line: solid, dashed, dotted' }]);
    expect(styleProblems('.a', { order: 1, font: 3 })).toEqual([{ path: ['font'], message: 'font: sans, serif, mono, hand' }]);
  });

  it('give each problem on its property, and those of the selector on the style', () => {
    expect(styleProblems('.a', { order: 'x', fill: null })).toEqual([{ path: ['order'], message: lookTexts().order }, { path: ['fill'], message: lookTexts().value }]);
    expect(styleProblems('critico', { order: 1 })).toEqual([{ path: [], message: lookTexts().badSelector('critico') }]);
    expect(colorProblems('Marca', '#c33c00')).toEqual([{ path: [], message: lookTexts().badName('Marca') }]);
    expect(colorProblems('marca', '#c33c00')).toEqual([]);
  });

  it('let speed go with an animation of the file only when there is a packet for it to move', () => {
    expect(togetherProblems({ speed: 'fast', motion: 'latido' })).toEqual([{ path: ['speed'], message: lookTexts().speedWithOwnMotion }]);
    expect(togetherProblems({ speed: 'fast', motion: 'latido', carry: 'pedido' })).toEqual([]);
    expect(togetherProblems({ speed: 'fast', motion: 'dot', carry: 'pedido' })).toEqual([{ path: ['carry'], message: lookTexts().carryWithDot }]);
  });

  it.each([undefined, null, '2', 1, 2.5, Number.NaN])('take no format %s', (format) => {
    expect(formatProblem(format)).toBe(lookTexts().formatNumber);
  });
});
