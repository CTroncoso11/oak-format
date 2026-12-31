import { describe, expect, it } from 'vitest';
import { fitDiamond } from '../size/fit.js';
import { measure } from '../text.js';
import type { GeometryParams } from '../model/kinds.js';
import { drawGeometry } from './shape-geometry.js';
import {
  c4TypeLine,
  drawFittedLabel,
  fitLabel,
  layoutLabelStack,
  type FittedLabel,
  type FitRequest,
  type LabelBlock,
  freshFit,
} from './text-fit.js';
import { AUTO_W_MAX, MAX_LINES, SHAPE_TEXT, lineHeight, textLook } from './text-style.js';

const style = { size: SHAPE_TEXT.size, weight: SHAPE_TEXT.weight };
const block = (text: string, cls = 't-lbl'): LabelBlock => ({ text, style, lineH: lineHeight(SHAPE_TEXT.size), cls });
const SHORT = 'Nota';
const LONG = 'Etiqueta bastante larga con varias palabras para obligar a partir el texto en varias lineas dentro de la forma';

function textBoxOf(fit: FittedLabel, blocks: readonly LabelBlock[]): { width: number; height: number } {
  let width = 0;
  let height = 0;
  fit.lines.forEach((lines, i) => {
    const b = blocks[i];
    if (!b) return;
    for (const line of lines) width = Math.max(width, measure(line, b.style));
    if (lines.length > 0) height += lines.length * b.lineH;
  });
  return { width, height };
}

type FitArgs = Omit<FitRequest, 'geometry' | 'params' | 'blocks' | 'floor'> & {
  geometry: FitRequest['geometry'];
  params?: GeometryParams;
  blocks?: readonly LabelBlock[];
  floor?: { w: number; h: number };
};

function fit(req: FitArgs): FittedLabel {
  const { params = {}, blocks = [block(SHORT)], floor = { w: 120, h: 60 }, ...rest } = req;
  return fitLabel({ ...rest, params, blocks, floor });
}

function expectLinesInside(fit: FittedLabel, blocks: readonly LabelBlock[]): void {
  const box = textBoxOf(fit, blocks);
  expect(box.width).toBeLessThanOrEqual(fit.textBox.width + 0.05);
  expect(box.height).toBeLessThanOrEqual(fit.textBox.height + 0.05);
  for (const lines of fit.lines) {
    for (const line of lines) {
      const b = blocks[fit.lines.indexOf(lines)];
      if (!b) continue;
      expect(measure(line, b.style)).toBeLessThanOrEqual(fit.textBox.width + 0.05);
    }
  }
}

describe('fitLabel box', () => {
  it('keeps short labels at the floor and wraps long labels inside the inner box', () => {
    const shortBlocks = [block(SHORT)];
    const short = fit({ geometry: 'rect', blocks: shortBlocks });
    expect(short.size).toEqual({ w: 120, h: 60 });
    expect(short.size.w).toBeGreaterThanOrEqual(120);
    expect(short.size.h).toBeGreaterThanOrEqual(60);
    expectLinesInside(short, shortBlocks);
    expect(short.truncated).toBe(false);

    const longBlocks = [block(LONG)];
    const long = fit({ geometry: 'rounded', blocks: longBlocks, floor: { w: 120, h: 60 } });
    expect(long.size.w).toBeGreaterThanOrEqual(120);
    expect(long.size.h).toBeGreaterThanOrEqual(60);
    expect(long.lines.flat().length).toBeGreaterThan(1);
    expectLinesInside(long, longBlocks);
    if (long.size.w < AUTO_W_MAX) expect(long.lines.flat().length).toBeLessThanOrEqual(MAX_LINES);
    const inner = drawGeometry('rounded', { x: 0, y: 0, width: long.size.w, height: long.size.h }).inner;
    expect(long.textBox.x).toBeGreaterThanOrEqual(inner.x);
    expect(long.textBox.width).toBeLessThanOrEqual(inner.width);
  });

  it('wraps at a requested width and grows only the height', () => {
    const blocks = [block(LONG)];
    const fit1 = fit({ geometry: 'rect', blocks, floor: { w: 40, h: 24 }, requested: { w: 110 } });
    expect(fit1.size.w).toBe(110);
    expect(fit1.size.h).toBeGreaterThan(24);
    expectLinesInside(fit1, blocks);
  });

  it('fits the diamond with its inner 50% × 50% box, repeating width and height when needed', () => {
    const blocks = [block(LONG)];
    const diamond = fit({ geometry: 'diamond', blocks, floor: { w: 120, h: 80 } });
    expect(diamond.size.w).toBeGreaterThanOrEqual(120);
    expect(diamond.size.h).toBeGreaterThanOrEqual(80);
    expectLinesInside(diamond, blocks);
    const inner = drawGeometry('diamond', { x: 0, y: 0, width: diamond.size.w, height: diamond.size.h }).inner;
    const box = textBoxOf(diamond, blocks);
    expect(box.width).toBeLessThanOrEqual(inner.width - 2 * 10 + 0.05);
    expect(box.height).toBeLessThanOrEqual(inner.height - 2 * 6 + 0.05);
  });

  it('honours maxLines with an ellipsis and marks the result truncated', () => {
    const blocks = [block('uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce')];
    const fitted = fit({ geometry: 'rect', blocks, floor: { w: 120, h: 60 }, requested: { w: 110 }, maxLines: 2 });
    expect(fitted.lines.flat().length).toBeLessThanOrEqual(2);
    expect(fitted.truncated).toBe(true);
    expect(fitted.lines.flat().at(-1)).toMatch(/…$/);
  });
});

describe('fitLabel preferred height growth', () => {
  it('grows height first on vertical arrows and widens only past the tall limit', () => {
    const short = fit({ geometry: 'block-arrow', params: { direction: 'up' }, blocks: [block('Corto')], floor: { w: 72, h: 120 } });
    expect(short.size).toEqual({ w: 72, h: 120 });
    const longBlocks = [block(LONG)];
    const long = fit({ geometry: 'block-arrow', params: { direction: 'up' }, blocks: longBlocks, floor: { w: 72, h: 120 } });
    expect(long.size.w).toBeLessThanOrEqual(72 * 1.3);
    expect(long.size.h).toBeGreaterThan(120);
    expect(long.lines.flat().length).toBeGreaterThan(1);
    const medium = fit({ geometry: 'block-arrow', params: { direction: 'up' }, blocks: [block(LONG.split(' ').slice(0, 12).join(' '))], floor: { w: 72, h: 120 } });
    expect(medium.size.w).toBe(72);
    expect(medium.size.h).toBeGreaterThan(120);
    const inner = drawGeometry('block-arrow', { x: 0, y: 0, width: long.size.w, height: long.size.h }, { params: { direction: 'up' } }).inner;
    const box = textBoxOf(long, longBlocks);
    expect(box.width).toBeLessThanOrEqual(inner.width + 0.05);
    expect(box.height).toBeLessThanOrEqual(inner.height + 0.05);
  });

  it('keeps horizontal arrows growing width instead of height', () => {
    const longBlocks = [block(LONG)];
    const horizontal = fit({ geometry: 'block-arrow', params: { direction: 'right' }, blocks: longBlocks, floor: { w: 120, h: 60 } });
    expect(horizontal.size.w).toBeGreaterThan(120);
    expect(horizontal.size.h).toBeLessThan(120);
  });
});

describe('fitLabel aspect', () => {
  it('gives a square that fits the inscribed square', () => {
    const blocks = [block('Conector hacia la pagina siguiente 12')];
    const fitted = fit({ geometry: 'circle', blocks, floor: { w: 40, h: 40 }, fixedAspect: true, maxLines: 2 });
    expect(fitted.size.w).toBe(fitted.size.h);
    expect(fitted.size.w).toBeGreaterThanOrEqual(40);
    const inner = drawGeometry('circle', { x: 0, y: 0, width: fitted.size.w, height: fitted.size.h }).inner;
    expect(fitted.textBox.x).toBeGreaterThanOrEqual(inner.x + 10 - 0.01);
    expect(fitted.textBox.width).toBeLessThanOrEqual(inner.width - 20 + 0.05);
    expect(fitted.textBox.height).toBeLessThanOrEqual(inner.height - 12 + 0.05);
    expectLinesInside(fitted, blocks);
    expect(fitted.lines.flat().length).toBeLessThanOrEqual(2);
  });

  it('stays at or above the floor when the label is short', () => {
    const blocks = [block('A')];
    const fitted = fit({ geometry: 'circle', blocks, floor: { w: 40, h: 40 } });
    expect(fitted.size.w).toBe(fitted.size.h);
    expect(fitted.size.w).toBeGreaterThanOrEqual(40);
    expect(fitted.truncated).toBe(false);
    expectLinesInside(fitted, blocks);
  });

  it('cuts connector text to two lines with an ellipsis', () => {
    const blocks = [block('Conector hacia la pagina siguiente con un texto muy largo 123')];
    const fitted = fitLabel({ geometry: 'circle', params: {}, blocks, floor: { w: 40, h: 40 }, maxLines: 2 });
    expect(fitted.lines.flat().length).toBe(2);
    expect(fitted.truncated).toBe(true);
    expect(fitted.lines.flat().at(-1)).toMatch(/…$/);
  });
});

describe('fitLabel caption', () => {
  it('keeps the figure size and puts the label in a band below', () => {
    const blocks = [block(LONG)];
    const fitted = fit({ geometry: 'circle-solid', blocks, floor: { w: 24, h: 24 }, requested: { w: 30, h: 30 } });
    expect(fitted.figure.width).toBe(30);
    expect(fitted.figure.height).toBe(30);
    expect(fitted.size.w).toBeGreaterThanOrEqual(30);
    expect(fitted.size.h).toBeGreaterThanOrEqual(30 + 4);
    expect(fitted.figure.x).toBeCloseTo((fitted.size.w - 30) / 2, 5);
    expect(fitted.textBox.y).toBeGreaterThanOrEqual(30 + 4);
    expectLinesInside(fitted, blocks);
  });

  it('keeps a smaller figure at the floor when no label is present', () => {
    const blocks = [block('')];
    const fitted = fit({ geometry: 'circle-solid', blocks, floor: { w: 24, h: 24 } });
    expect(fitted.size).toEqual({ w: 24, h: 24 });
    expect(fitted.figure).toEqual({ x: 0, y: 0, width: 24, height: 24 });
    expect(fitted.lines.flat()).toEqual([]);
  });
});

describe('fitLabel band and none', () => {
  it('wraps at the band width, keeps the height and grows the width', () => {
    const blocks = [block('Etiqueta de banda bastante larga para partirse en varias palabras')];
    const fitted = fit({ geometry: 'boundary', blocks, floor: { w: 100, h: 80 } });
    expect(fitted.size.h).toBe(80);
    expect(fitted.size.w).toBeGreaterThanOrEqual(100);
    expectLinesInside(fitted, blocks);
    const inner = drawGeometry('boundary', { x: 0, y: 0, width: fitted.size.w, height: fitted.size.h }).inner;
    expect(fitted.textBox.x).toBeGreaterThanOrEqual(inner.x + 10 - 0.01);
  });

  it('ignores labels for none recipes and applies the max rule', () => {
    const blocks = [block('ignorada')];
    const fitted = fit({ geometry: 'bar', blocks, floor: { w: 60, h: 8 } });
    expect(fitted.lines.flat()).toEqual([]);
    expect(fitted.size).toEqual({ w: 60, h: 8 });
    const requested = fit({ geometry: 'bar', blocks, floor: { w: 60, h: 8 }, requested: { w: 80, h: 20 } });
    expect(requested.size).toEqual({ w: 80, h: 20 });
  });
});

describe('label stack and C4 type line', () => {
  const tl = textLook({}, SHAPE_TEXT.size);

  it('lays out stereotype, title, type and description with the specified gaps and styles', () => {
    const blocks = layoutLabelStack(
      'uml',
      { stereotype: '«device»', title: 'Sensor', type: '[Thing]', description: ['linea uno', 'linea dos'] },
      tl,
    );
    expect(blocks.map((b) => b.cls)).toEqual(['oak-stereo', 'oak-shape-name', 'oak-type', 'oak-desc']);
    expect(blocks.map((b) => b.style.size)).toEqual([11, 12.5, 11, 11]);
    expect(blocks[0]?.gapBefore).toBeUndefined();
    expect(blocks[1]?.gapBefore).toBe(2);
    expect(blocks[2]?.gapBefore).toBe(2);
    expect(blocks[3]?.gapBefore).toBe(6);
    expect(blocks[0]?.lineH).toBeCloseTo(lineHeight(11), 5);
    expect(blocks[3]?.text).toBe('linea uno\nlinea dos');
    const noStereo = layoutLabelStack('uml', { title: 'Sensor' }, tl);
    expect(noStereo).toHaveLength(1);
    expect(noStereo[0]?.gapBefore).toBeUndefined();
    const italic = layoutLabelStack('uml', { title: 'Abstracta', italic: true }, tl);
    expect(italic[0]?.cls).toContain('cls-italic');
    const c4 = layoutLabelStack('c4', { title: 'API', type: '[Container: Node.js]' }, tl);
    expect(c4[0]?.style.size).toBe(16);
    expect(c4[0]?.cls).toBe('c4-title');
    expect(c4[1]?.cls).toBe('oak-type');
  });

  it('follows the C4 type line rule, stripping one pair of brackets', () => {
    expect(c4TypeLine(undefined, undefined)).toBeUndefined();
    expect(c4TypeLine('Container', undefined)).toBe('[Container]');
    expect(c4TypeLine(undefined, '[Container: NestJS]')).toBe('[Container: NestJS]');
    expect(c4TypeLine('Container', '[Container: NestJS]')).toBe('[Container: NestJS]');
    expect(c4TypeLine('Container', 'NestJS')).toBe('[Container: NestJS]');
    expect(c4TypeLine('Software System', '[Container: NestJS]')).toBe('[Software System: Container: NestJS]');
    expect(c4TypeLine('Person', '[]')).toBe('[Person]');
  });

  it('draws fitted lines inside the text box with the block classes', () => {
    const blocks = layoutLabelStack('c4', { title: 'API', type: '[Container]' }, tl);
    const fitted = fit({ geometry: 'rounded', blocks, floor: { w: 160, h: 80 } });
    const markup = drawFittedLabel(fitted, blocks, { x: 10, y: 20 }, tl);
    expect(markup).toContain('class="c4-title"');
    expect(markup).toContain('class="oak-type"');
    expect(markup).toContain('>API</text>');
    expect(markup).toContain('>[Container]</text>');
    const x = /<text x="([-\d.]+)"/.exec(markup)?.[1];
    expect(Number(x)).toBeGreaterThanOrEqual(10 + fitted.textBox.x - 0.01);
  });
});

describe('the fits that are kept', () => {
  const request = { geometry: 'diamond', params: {}, blocks: [{ text: 'Is it paid already?', style: { size: 12 }, lineH: 15, cls: 't-lbl' }], floor: { w: 60, h: 40 } } as const;

  it('are the same as the ones made again, and a new one for each datum', () => {
    const requests: FitRequest[] = [request, { ...request, geometry: 'rect' }, { ...request, params: { radius: 9 } }, { ...request, floor: { w: 200, h: 40 } }, { ...request, requested: { w: 300 } }, { ...request, maxLines: 1, requested: { w: 60 } }, { ...request, blocks: [{ ...request.blocks[0], style: { size: 20 } }] }];
    for (const one of [...requests, ...requests]) expect(fitLabel(one)).toEqual(freshFit(one));
    expect(fitDiamond(request)).toEqual(fitDiamond(request));
    expect(fitDiamond(request).size.w).not.toBe(fitDiamond({ ...request, blocks: [{ ...request.blocks[0], text: 'Is it?' }] }).size.w);
  });

  it('cannot be changed by who gets them', () => {
    const before = structuredClone(fitLabel(request));
    const got = fitLabel(request);
    got.size.w = 1;
    got.textBox.x = -50;
    (got.lines as string[][])[0]?.push('more');
    expect(fitLabel(request)).toEqual(before);
  });

  it('cut a last line without room for one letter to its mark', () => {
    expect(fitLabel({ ...request, geometry: 'rect', maxLines: 1, floor: { w: 10, h: 10 }, requested: { w: 10 }, blocks: [{ ...request.blocks[0], text: `${'x'.repeat(30_000)} tail` }] }).truncated).toBe(true);
  });
});
