import { describe, expect, it } from 'vitest';
import type { BpmnGeometry } from '../../model/kinds.js';
import type { Box } from '../geometry.js';
import { drawGeometry, type ShapePart } from '../shape-geometry.js';
import { BPMN_GEOMETRY } from './bpmn.js';
import { checkRecipes } from '../../test-utils/geometry-conformance.js';

const BOX: Box = { x: 10, y: 20, width: 120, height: 80 };

const solidPaths = (parts: readonly ShapePart[]) =>
  parts.flatMap((p) => (p.tag === 'path' && p.role === 'solid' ? [p] : []));

function numbers(d: string): number[] {
  return (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
}

function extents(d: string): { w: number; h: number } {
  const values = numbers(d);
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i + 1 < values.length; i += 2) {
    xs.push(values[i] ?? 0);
    ys.push(values[i + 1] ?? 0);
  }
  return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
}

describe('bpmn geometry', () => {
  checkRecipes(BPMN_GEOMETRY);

  it('uses box fit for tasks and caption fit for the rest', () => {
    expect(BPMN_GEOMETRY['bpmn-task'].fit).toEqual({ mode: 'box' });
    const captions: readonly BpmnGeometry[] = ['bpmn-event', 'bpmn-gateway', 'bpmn-data-object', 'bpmn-data-store'];
    for (const id of captions) expect(BPMN_GEOMETRY[id].fit).toEqual({ mode: 'caption' });
  });

  it('draws task markers and keeps the text inset at least 24 from the top', () => {
    const plain = drawGeometry('bpmn-task', BOX, { params: {} });
    expect(plain.inner.y - BOX.y).toBe(0);
    const markers = ['user', 'service', 'script', 'manual', 'send', 'receive', 'rule'];
    for (const marker of markers) {
      const marked = drawGeometry('bpmn-task', BOX, { params: { marker } });
      expect(marked.inner.y - BOX.y, marker).toBeGreaterThanOrEqual(24);
      expect(marked.parts.length, marker).toBeGreaterThan(1);
    }
  });

  it('adds the subprocess plus square and the call activity inner border', () => {
    const subprocess = drawGeometry('bpmn-task', BOX, { params: { expand: true } });
    expect(BOX.y + BOX.height - (subprocess.inner.y + subprocess.inner.height)).toBeCloseTo(18, 5);
    const plus = subprocess.parts.find((p) => p.tag === 'path' && p.role === 'detail' && p.d.includes('V'));
    expect(plus).toBeDefined();
    const call = drawGeometry('bpmn-task', BOX, { params: { thick: true } });
    expect(call.parts[0]).toMatchObject({ tag: 'rect', role: 'body', x: BOX.x, y: BOX.y, rx: 10 });
    expect(call.parts[1]).toMatchObject({ tag: 'rect', role: 'detail', x: BOX.x + 2, y: BOX.y + 2, w: BOX.width - 4, h: BOX.height - 4, rx: 8 });
  });

  it('draws start with one ring, intermediate with a double ring and end as a solid annulus', () => {
    const start = drawGeometry('bpmn-event', BOX, { params: { outline: 'start' } });
    expect(start.parts).toHaveLength(1);
    expect(start.parts[0]).toMatchObject({ tag: 'ellipse', role: 'body', rx: 40, ry: 40 });
    const intermediate = drawGeometry('bpmn-event', BOX, { params: { outline: 'catch' } });
    expect(intermediate.parts).toHaveLength(2);
    expect(intermediate.parts[1]).toMatchObject({ tag: 'ellipse', role: 'detail', rx: 37, ry: 37 });
    const end = drawGeometry('bpmn-event', BOX, { params: { outline: 'end' } });
    const annulus = end.parts[0];
    expect(annulus).toMatchObject({ tag: 'path', role: 'solid' });
    if (annulus?.tag === 'path') {
      expect(annulus.d.match(/M/g)).toHaveLength(2);
      expect(annulus.d.match(/A/g)).toHaveLength(4);
    }
    expect(end.parts.some((p) => p.role === 'solid')).toBe(true);
  });

  it('fills the throw message symbol but keeps catch message as detail', () => {
    const catchMessage = drawGeometry('bpmn-event', BOX, {
      params: { outline: 'catch', symbol: 'message' },
    });
    expect(solidPaths(catchMessage.parts)).toHaveLength(0);
    const throwMessage = drawGeometry('bpmn-event', BOX, {
      params: { outline: 'throw', symbol: 'message' },
    });
    expect(solidPaths(throwMessage.parts).length).toBeGreaterThan(0);
  });

  it('fills message and signal on throw/end and error on end, and keeps others as detail', () => {
    const catchSignal = drawGeometry('bpmn-event', BOX, { params: { outline: 'catch', symbol: 'signal' } });
    expect(solidPaths(catchSignal.parts)).toHaveLength(0);
    const throwSignal = drawGeometry('bpmn-event', BOX, { params: { outline: 'throw', symbol: 'signal' } });
    expect(solidPaths(throwSignal.parts).length).toBeGreaterThan(0);
    const catchError = drawGeometry('bpmn-event', BOX, { params: { outline: 'catch', symbol: 'error' } });
    expect(solidPaths(catchError.parts)).toHaveLength(0);
    const endError = drawGeometry('bpmn-event', BOX, { params: { outline: 'end', symbol: 'error' } });
    expect(solidPaths(endError.parts).length).toBeGreaterThan(0);
    const terminate = drawGeometry('bpmn-event', BOX, { params: { outline: 'end', symbol: 'terminate' } });
    expect(terminate.parts.some((p) => p.tag === 'ellipse' && p.role === 'solid' && p.rx === 24)).toBe(true);
    const throwLink = drawGeometry('bpmn-event', BOX, { params: { outline: 'throw', symbol: 'link' } });
    expect(solidPaths(throwLink.parts).length).toBeGreaterThan(0);
    const catchLink = drawGeometry('bpmn-event', BOX, { params: { outline: 'catch', symbol: 'link' } });
    expect(solidPaths(catchLink.parts)).toHaveLength(0);
  });

  it('draws an X for the exclusive gateway and a plus for the parallel one', () => {
    const exclusive = drawGeometry('bpmn-gateway', BOX, { params: { type: 'exclusive' } });
    const parallel = drawGeometry('bpmn-gateway', BOX, { params: { type: 'parallel' } });
    const xBars = solidPaths(exclusive.parts);
    const plusBars = solidPaths(parallel.parts);
    expect(xBars).toHaveLength(2);
    expect(plusBars).toHaveLength(2);
    for (const bar of xBars) {
      const e = extents(bar.d);
      expect(Math.abs(e.w - e.h)).toBeLessThan(0.25);
    }
    const plus = plusBars.map((bar) => extents(bar.d));
    expect(plus.some((e) => e.w > e.h * 3)).toBe(true);
    expect(plus.some((e) => e.h > e.w * 3)).toBe(true);
  });

  it('draws a thick inclusive circle at 0.45 of the half diagonal', () => {
    const inclusive = drawGeometry('bpmn-gateway', BOX, { params: { type: 'inclusive' } });
    const ring = solidPaths(inclusive.parts)[0];
    expect(ring).toBeDefined();
    if (!ring) return;
    const radii = [...ring.d.matchAll(/A([\d.]+) ([\d.]+)/g)].map((m) => Number(m[1]));
    expect(radii[0]).toBeCloseTo(0.45 * 40, 5);
  });

  it('draws the event-based double circle and the complex asterisk', () => {
    const event = drawGeometry('bpmn-gateway', BOX, { params: { type: 'event-based' } });
    expect(event.parts.filter((p) => p.tag === 'ellipse' && p.role === 'detail')).toHaveLength(2);
    expect(event.parts.some((p) => p.tag === 'path' && p.role === 'detail')).toBe(true);
    const complex = drawGeometry('bpmn-gateway', BOX, { params: { type: 'complex' } });
    expect(solidPaths(complex.parts)).toHaveLength(4);
  });

  it('folds the data object corner by 10 and fills only the output arrow', () => {
    const box: Box = { x: 0, y: 0, width: 40, height: 60 };
    const plain = drawGeometry('bpmn-data-object', box, { params: {} });
    expect(plain.parts[1]).toMatchObject({ tag: 'path', role: 'detail', d: 'M30 0V10H40' });
    const input = drawGeometry('bpmn-data-object', box, { params: { io: 'input' } });
    const output = drawGeometry('bpmn-data-object', box, { params: { io: 'output' } });
    expect(solidPaths(input.parts)).toHaveLength(0);
    expect(solidPaths(output.parts).length).toBeGreaterThan(0);
  });

  it('draws the data store with three rim arcs at the top', () => {
    const store = drawGeometry('bpmn-data-store', BOX, { params: {} });
    expect(store.parts.filter((p) => p.tag === 'path' && p.role === 'detail')).toHaveLength(3);
    expect(store.body).toBe(0);
  });
});
