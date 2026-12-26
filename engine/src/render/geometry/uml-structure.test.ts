import { describe, expect, it } from 'vitest';
import { checkRecipes } from '../../test-utils/geometry-conformance.js';
import type { ShapeDrawing } from '../shape-geometry.js';
import { drawGeometry } from '../shape-geometry.js';
import type { Box } from '../geometry.js';
import { parseDiagram, renderDiagram } from '../index.js';
import { UML_STRUCTURE_GEOMETRY } from './uml-structure.js';

const detailPaths = (d: ShapeDrawing): string[] =>
  d.parts.flatMap((p) => (p.tag === 'path' && p.role === 'detail' ? [p.d] : []));

describe('uml-structure geometry', () => {
  checkRecipes(UML_STRUCTURE_GEOMETRY);

  it('draws the class box with square corners, a 26 px header and two compartment lines', () => {
    const d = drawGeometry('class-box', { x: 0, y: 0, width: 184, height: 104 });
    expect(d.parts[0]).toMatchObject({ tag: 'rect', rx: 0, w: 184, h: 104 });
    expect(detailPaths(d)).toContain('M0 26H184M0 65H184');
    expect(d.inner).toEqual({ x: 0, y: 26, width: 184, height: 78 });
    const empty = drawGeometry('class-box', { x: 0, y: 0, width: 184, height: 26 + 12 + 12 });
    expect(detailPaths(empty)).toContain('M0 26H184M0 38H184');
  });

  it('draws a fixed 60×18 package tab and keeps the inner box in the body below', () => {
    const box: Box = { x: 10, y: 20, width: 160, height: 100 };
    const d = drawGeometry('package', box);
    expect(d.parts[0]).toMatchObject({ tag: 'rect', x: 10, y: 20, w: 60, h: 18 });
    expect(d.parts[1]).toMatchObject({ tag: 'rect', x: 10, y: 38, w: 160, h: 82 });
    expect(d.inner).toEqual({ x: 10, y: 38, width: 160, height: 82 });
  });

  it('reserves 26 px on the right of the component for a 14×12 icon at inset 6', () => {
    const box: Box = { x: 10, y: 20, width: 160, height: 80 };
    const d = drawGeometry('component', box);
    expect(d.inner).toEqual({ x: 10, y: 20, width: 134, height: 80 });
    const icon = detailPaths(d);
    expect(icon).toContain('M154 26H164V38H154V36H150V33H154V31H150V28H154Z');
  });

  it('draws the lollipop on the right and the socket on the left with both glyphs for ports both', () => {
    const box: Box = { x: 0, y: 0, width: 180, height: 80 };
    const d = drawGeometry('component', box, { params: { ports: 'both' } });
    expect(d.parts[0]).toMatchObject({ tag: 'rect', x: 18, y: 0, w: 144, h: 80 });
    expect(d.inner).toEqual({ x: 18, y: 0, width: 118, height: 80 });
    expect(d.body).toBeUndefined();
    expect(d.parts.find((p) => p.tag === 'ellipse')).toMatchObject({ cx: 175, cy: 40, rx: 5, ry: 5 });
    const details = detailPaths(d);
    expect(details).toContain('M162 40H170');
    expect(details.some((p) => p.includes('A5 5 0 0 1 5 45'))).toBe(true);
  });

  it('draws only the side requested by the ports param', () => {
    const box: Box = { x: 0, y: 0, width: 180, height: 80 };
    const provided = drawGeometry('component', box, { params: { ports: 'provided' } });
    expect(provided.parts[0]).toMatchObject({ x: 0, w: 162 });
    expect(provided.inner).toEqual({ x: 0, y: 0, width: 136, height: 80 });
    expect(provided.parts.some((p) => p.tag === 'ellipse')).toBe(true);
    expect(detailPaths(provided).some((p) => p.includes('A5 5'))).toBe(false);
    const required = drawGeometry('component', box, { params: { ports: 'required' } });
    expect(required.parts[0]).toMatchObject({ x: 18, w: 162 });
    expect(required.parts.some((p) => p.tag === 'ellipse')).toBe(false);
    expect(detailPaths(required).some((p) => p.includes('A5 5'))).toBe(true);
  });

  it('shades the cube top and side faces with role shade and uses the front face as inner', () => {
    const d = drawGeometry('cube', { x: 0, y: 0, width: 120, height: 60 });
    const shades = d.parts.filter((p) => p.role === 'shade');
    expect(shades).toHaveLength(2);
    expect(shades.every((p) => p.tag === 'path')).toBe(true);
    expect(d.inner).toEqual({ x: 0, y: 14, width: 106, height: 46 });
  });

  it('draws the actor as a caption stick figure with a circular head and arms spanning 80% of w', () => {
    const d = drawGeometry('actor', { x: 0, y: 0, width: 40, height: 80 });
    const head = d.parts.find((p) => p.tag === 'ellipse');
    expect(head).toMatchObject({ cx: 20, cy: 10, rx: 10, ry: 10 });
    if (head?.tag === 'ellipse') expect(head.rx).toBe(head.ry);
    const limbs = d.parts.flatMap((p) => (p.tag === 'path' ? [p.d] : [])).join(' ');
    expect(limbs).toContain('M4 28H36');
    expect(limbs).toContain('L0 80');
    expect(limbs).toContain('L40 80');
    expect(d.body).toBeUndefined();
    expect(UML_STRUCTURE_GEOMETRY.actor.fit).toEqual({ mode: 'caption' });
    expect(UML_STRUCTURE_GEOMETRY.actor.minSize).toEqual({ w: 40, h: 70 });
  });

  it('draws the artifact dog-ear fold of 12 and a 10×12 document icon at the top right', () => {
    const d = drawGeometry('artifact', { x: 0, y: 0, width: 140, height: 70 });
    expect(d.parts[0]).toMatchObject({ tag: 'path', role: 'body' });
    if (d.parts[0]?.tag === 'path') expect(d.parts[0].d).toBe('M0 0H128L140 12V70H0Z');
    expect(detailPaths(d)).toContain('M124 6H131L134 9V18H124ZM131 6V9H134');
    expect(d.parts.some((p) => p.role === 'shade')).toBe(true);
  });

  it('draws lollipops and sockets with a 0.6 min(w,h) diameter and caption fit', () => {
    const box: Box = { x: 0, y: 0, width: 40, height: 40 };
    const lollipop = drawGeometry('lollipop', box);
    expect(lollipop.parts.find((p) => p.tag === 'ellipse')).toMatchObject({ cx: 28, cy: 20, rx: 12, ry: 12 });
    expect(detailPaths(lollipop)).toContain('M0 20H16');
    const socket = drawGeometry('socket', box);
    const arc = detailPaths(socket)[0] ?? '';
    expect(arc).toContain('M0 20H16');
    expect(arc).toContain('A12 12 0 0 0 28 32');
    expect(UML_STRUCTURE_GEOMETRY.lollipop.fit).toEqual({ mode: 'caption' });
    expect(UML_STRUCTURE_GEOMETRY.socket.fit).toEqual({ mode: 'caption' });
  });

  it('draws the subject with a dashed border and a top band of max(30, text + 12) as inner', () => {
    const box: Box = { x: 0, y: 0, width: 300, height: 360 };
    const short = drawGeometry('subject', box, { text: { w: 80, h: 14 } });
    expect(short.inner).toEqual({ x: 0, y: 0, width: 300, height: 30 });
    const long = drawGeometry('subject', box, { text: { w: 200, h: 40 } });
    expect(long.inner).toEqual({ x: 0, y: 0, width: 300, height: 52 });
    expect(long.parts[0]).toMatchObject({ tag: 'rect', role: 'body', dash: 'dashed' });
    expect(detailPaths(long)).toContain('M0 52H300');
    expect(UML_STRUCTURE_GEOMETRY.subject.fit).toEqual({ mode: 'band' });
  });

  it('renders the subject title bold and grows the band to fit every wrapped line', async () => {
    const long = await renderDiagram(
      parseDiagram({
        type: 'flow',
        nodes: [],
        edges: [],
        shapes: [
          {
            id: 'subject',
            kind: 'subject',
            x: 0,
            y: 0,
            width: 300,
            height: 360,
            text: 'Etiqueta bastante larga que debe envolver en varias lineas dentro de la forma',
          },
        ],
      }),
    );
    const bandY = Number(/d="M0 ([\d.]+)H300"/.exec(long.svg)?.[1]);
    expect(bandY).toBeGreaterThan(30);
    const baselines = [...long.svg.matchAll(/<text x="[\d.-]+" y="([\d.]+)" class="oak-shape-name"/g)].map((m) => Number(m[1]));
    expect(baselines.length).toBeGreaterThan(1);
    expect(Math.max(...baselines)).toBeLessThan(bandY);

    const short = await renderDiagram(
      parseDiagram({
        type: 'flow',
        nodes: [],
        edges: [],
        shapes: [{ id: 'subject', kind: 'subject', x: 0, y: 0, width: 300, height: 360, text: 'Corto' }],
      }),
    );
    expect(short.svg).toContain('d="M0 30H300"');
  });
});
