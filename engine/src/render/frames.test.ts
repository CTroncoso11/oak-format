import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseOak } from '../dsl/index.js';
import { readDiagram } from '../read-diagram.js';
import type { DiagramSpec } from '../types.js';
import { svgFrame } from './test-helpers.js';
import { beforeDraw, heatMoments, heatSpecAt, withFrames, withHeat } from './frames.js';
import { renderDiagram } from './index.js';

const specOf = (source: string): DiagramSpec => {
  const parsed = parseOak(source);
  if (parsed.errors.length > 0) throw new Error(JSON.stringify(parsed.errors));
  return readDiagram(parsed.data).spec;
};
const example = (name: string): DiagramSpec => specOf(readFileSync(new URL(`../../examples/${name}.oak`, import.meta.url), 'utf8'));
const drawBare = ({ traces: _traces, ...spec }: DiagramSpec) => renderDiagram(spec);

const arch = (spec: DiagramSpec) => {
  if (spec.type !== 'architecture') throw new Error(spec.type);
  return spec;
};

const HEAT = `dataset d
  columns id number, on text, t number, v number
  row 1, a, 1, 100
  row 2, a, 2, 10
  row 3, __proto__, 2, 5
  row 4, constructor, 2, 50
heat v [data: d, on: on, time: t]`;

describe('latency', () => {
  it('joins the latency to the label, or writes it alone', () => {
    expect(arch(beforeDraw(example('tiempos'))).edges.map((e) => e.label)).toEqual(['GET /inicio · 20 ms', '120 ms', '35 ms']);
  });

  it('writes numbers in the language of the diagram and keeps 0', () => {
    const spec = specOf('architecture right format 3\nlang en\na "A"\nb "B"\na -> b [latency: 1500ms]\nb -> a [latency: 0ms]');
    expect(arch(beforeDraw(spec)).edges.map((e) => e.label)).toEqual(['1,500 ms', '0 ms']);
  });

  it('keeps the condition of a decision in brackets and the latency outside', async () => {
    const spec = specOf('flow format 3\nd "¿Hay?" [kind: decision]\na "A"\nb "B"\nc "C"\nd -> a : si [latency: 5ms]\nd -> b : "[no]" [latency: 6ms]\nd -> c [latency: 7ms]');
    const { svg } = await renderDiagram(spec);
    expect(svg).toContain('[si] · 5 ms');
    expect(svg).toContain('[no] · 6 ms');
    expect(svg).not.toContain('[[no]');
    expect(svg).toContain('>7 ms<');
  });

  it('leaves a file without format 3 alone', async () => {
    const spec = specOf('architecture right format 2\na "A"\nb "B"\na -> b : x');
    expect(beforeDraw(spec)).toEqual(spec);
    const drawn = await renderDiagram(spec);
    expect(withFrames(spec, drawn)).toBe(drawn);
  });
});

describe('heat', () => {
  it('paints the boxes with a value and leaves the others', () => {
    const spec = arch(withHeat(example('mapa-de-calor')));
    const byId = new Map(spec.nodes.map((n) => [n.id, n]));
    expect(byId.get('tienda')).toMatchObject({ lines: ['latency: 420'], fill: '#F6AE76', textColor: '#1E1A16' });
    expect(byId.get('correo')?.fill).toBeUndefined();
    expect(byId.get('correo')?.lines).toEqual([]);
  });

  it('gives the moments and a diagram for each, on one scale', () => {
    const spec = example('mapa-de-calor');
    expect(heatMoments(spec)).toEqual([9, 13, 18]);
    const noon = arch(beforeDraw(heatSpecAt(spec, 13)));
    expect(noon.nodes[0]?.lines).toEqual(['latency: 780']);
    expect(spec.datasets?.dia?.rows).toHaveLength(12);
  });

  it('uses the worst of every moment without max, and takes odd names as data', () => {
    const spec = specOf(`architecture right format 3\na "A"\nconstructor "C"\ntoString "T"\n${HEAT}`);
    const [a, c, t] = arch(withHeat(spec)).nodes;
    expect(a?.lines).toEqual(['v: 10']);
    expect(a?.fill).toBe('#FDF0E2');
    expect(c?.fill).toBe('#F6AE76');
    expect(t?.fill).toBeUndefined();
  });

  it('paints flow boxes but not a start without text', () => {
    const spec = specOf(`flow format 3\na "A"\nconstructor [kind: start]\na -> constructor\n${HEAT}`);
    const painted = withHeat(spec);
    if (painted.type !== 'flow') throw new Error(painted.type);
    expect(painted.nodes[0]).toMatchObject({ sub: 'v: 10' });
    expect(painted.nodes[1]?.fill).toBeUndefined();
  });
});

describe('withFrames', () => {
  it('puts the traces under the drawing and grows the frame', async () => {
    const spec = example('tiempos');
    const base = await drawBare(spec);
    const out = await renderDiagram(spec);
    expect(out.height).toBeGreaterThan(base.height);
    expect(svgFrame(out.svg).height).toBe(out.height);
    expect(svgFrame(out.svg).viewBox[3]).toBeGreaterThan(svgFrame(base.svg).viewBox[3]);
    expect(out.svg).toContain('>API → Catálogo<');
    expect(out.svg).toContain('Total: 140 ms · dentro del límite');
    expect(out.svg.indexOf('data-oak=')).toBeLessThan(out.svg.indexOf('data-frame="trace"'));
  });

  it('is at least 320 wide and centres a narrow drawing', async () => {
    const spec = specOf('architecture down format 3\na "A"\nb "B"\na -> b [latency: 3ms]\ntrace "t"\n  a -> b\n  a.x -> b');
    const base = await drawBare(spec);
    const out = await renderDiagram(spec);
    expect(out.width).toBeGreaterThanOrEqual(320);
    expect(svgFrame(out.svg).viewBox[0]).toBeLessThan(svgFrame(base.svg).viewBox[0]);
    expect(out.svg).toContain('A · x → B');
  });

  it('adds the legend of the heat with the moment, in the language of the diagram', async () => {
    const out = await renderDiagram(heatSpecAt(example('mapa-de-calor'), 13));
    expect(out.svg).toContain('data-frame="heat"');
    expect(out.svg).toContain('>latency · hora 13<');
    expect(out.svg).toContain('>Más 900<');
    expect(out.svg).not.toMatch(/NaN|undefined/);
  });
});
