import { describe, expect, it } from 'vitest';
import { GanttSpecSchema, type GanttSpec } from '../types.js';
import { isoDay, parseDay } from './gantt-calendar.js';
import { renderGantt } from './gantt.js';
import { count, example } from './test-helpers.js';

const plan = (extra: Record<string, unknown> = {}, sections?: unknown[]): GanttSpec =>
  GanttSpecSchema.parse({
    type: 'gantt',
    sections: sections ?? [
      {
        title: 'Diseño',
        tasks: [
          { id: 'a', name: 'Análisis', start: '2027-01-04', duration: '1w' },
          { id: 'b', name: 'Contrato', start: '2027-01-04', duration: '3d', owner: 'Legal' },
          { id: 'm', name: 'Aprobado', after: ['a', 'b'], milestone: true },
        ],
      },
      { title: 'Construcción', tasks: [{ id: 'c', name: 'Implementación', after: 'm', duration: '2w', label: 'API' }] },
    ],
    ...extra,
  });

const svgOf = (extra: Record<string, unknown> = {}, sections?: unknown[]): string => renderGantt(plan(extra, sections)).svg;

describe('gantt opt-in features', () => {
  it('renders the same with every new field at its default', () => {
    const spec = example('gantt') as Record<string, unknown>;
    const defaults = { holidays: [], markers: [], summaries: false, critical: false, barText: 'label', workload: false, baseline: {} };
    expect(renderGantt(GanttSpecSchema.parse({ ...spec, ...defaults }))).toEqual(renderGantt(GanttSpecSchema.parse(spec)));
    expect(svgOf()).not.toMatch(/g-holiday|g-summary|g-mark|g-crit|gc-|g-base|g-load|g-caret/);
  });

  it('shades holidays as thin bands in the week scale and lists them in the legend', () => {
    const out = renderGantt(plan({ scale: 'week', holidays: ['2027-01-06', '2027-01-07', '2030-01-01'] }));
    expect(count(out.svg, /class="g-holiday"/g)).toBe(2);
    expect(out.legend).toContain('Feriado');
  });

  it('shades holidays in the day scale apart from weekends', () => {
    expect(count(svgOf({ scale: 'day', holidays: ['2027-01-06'] }), /class="g-holiday"/g)).toBe(1);
  });

  it('draws a summary bracket per section from its first start to its last end', () => {
    const out = svgOf({ summaries: true }, [
      { title: 'Uno', color: 'green', tasks: [{ id: 'a', name: 'A', start: '2027-01-04', duration: '1w' }] },
      { title: 'Dos', tasks: [{ id: 'b', name: 'B', after: 'a', duration: '1w' }] },
    ]);
    expect(out).toMatch(/<g class="oak-node g-summary gc gc-green" data-path="sections\.0" data-x="[\d.]+" data-y="[\d.]+" data-w="[\d.]+" data-h="9" data-start="2027-01-04" data-end="2027-01-10" data-day="[\d.]+"><path class="g-sum"/);
    expect(out).toMatch(/<g class="oak-node g-summary" data-path="sections\.1" [^>]*data-start="2027-01-11" data-end="2027-01-17"[^>]*><path class="g-sum"/);
  });

  it('colors bars, milestones and leaving arrows by section, a task color winning', () => {
    const out = renderGantt(
      plan({}, [
        {
          title: 'S',
          color: 'blue',
          tasks: [
            { id: 'a', name: 'A', start: '2027-01-04', duration: '1w' },
            { id: 'b', name: 'B', after: 'a', duration: '1w', color: 'amber', status: 'risk' },
            { id: 'm', name: 'M', after: 'b', milestone: true },
          ],
        },
      ]),
    );
    expect(out.svg).toContain('<g class="oak-node gc gc-blue" data-id="a"');
    expect(out.svg).toContain('<g class="oak-node gc gc-amber" data-id="b"');
    expect(out.svg).toContain('<g class="oak-node gc gc-blue" data-id="m"');
    expect(count(out.svg, /class="g-dep gc gc-blue"/g)).toBe(1);
    expect(count(out.svg, /class="g-dep gc gc-amber"/g)).toBe(1);
    expect(count(out.svg, /class="g-hatch"/g)).toBe(1);
    expect(out.legend).toContain('gc gc-blue');
    expect(out.legend).toContain('> S</span>');
  });

  it('draws markers with their label, widening the timeline to show them', () => {
    const out = svgOf({ markers: [{ date: '2027-03-01', label: 'Límite' }, { date: '2027-03-01', label: 'Otro', color: 'amber' }] });
    expect(out).toMatch(
      /<g class="oak-node g-mark" data-path="markers\.0" data-x="[\d.]+" data-y="[\d.]+" data-w="[\d.]+" data-h="[\d.]+" data-start="2027-03-01" data-end="2027-03-01" data-day="[\d.]+"><rect class="g-hit" [^>]*width="10"[^>]*\/><rect class="g-hit"[^>]*\/><path class="g-marker gc gc-red"/,
    );
    expect(out).toMatch(/data-path="markers\.1" [^>]*><rect class="g-hit"[^>]*\/><rect class="g-hit"[^>]*\/><path class="g-marker gc gc-amber"/);
    expect(count(out, /class="t-marker/g)).toBe(2);
    const labelY = (label: string): number => Number(new RegExp(`y="([\\d.]+)" class="t-marker[^"]*">${label}<`).exec(out)?.[1]);
    expect(labelY('Otro')).toBeGreaterThan(labelY('Límite'));
  });

  it('moves the sections down to make room for the marker labels', () => {
    const plain = svgOf();
    const marked = svgOf({ markers: [{ date: '2027-01-06', label: 'X' }] });
    const secY = (svg: string): number => Number(/data-path="sections\.0" data-x="10" data-y="([\d.]+)"/.exec(svg)?.[1]);
    expect(secY(marked)).toBeGreaterThan(secY(plain));
  });

  it('outlines the critical path and paints its arrows red', () => {
    const out = renderGantt(plan({ critical: true }));
    expect(count(out.svg, /<rect class="g-crit"/g)).toBe(2);
    expect(count(out.svg, /<path class="g-crit"/g)).toBe(1);
    expect(count(out.svg, /class="g-dep g-dep-crit"/g)).toBe(2);
    expect(count(out.svg, /class="g-dep"/g)).toBe(1);
    expect(out.legend).toContain('Ruta crítica');
  });

  it('writes the label on the bar when it fits and beside it otherwise', () => {
    const inside = svgOf();
    expect(inside).toMatch(/class="t-sm t-white">API</);
    const beside = svgOf({}, [{ title: 'S', tasks: [{ id: 'a', name: 'A', start: '2027-01-04', duration: '1d', label: 'Una etiqueta larga' }, { id: 'z', name: 'Z', start: '2027-03-01', duration: '1d' }] }]);
    expect(beside).toMatch(/class="t-sm t-ink">Una etiqueta larga</);
  });

  it('switches the bar text with barText', () => {
    expect(svgOf({ barText: 'owner' })).toMatch(/>Legal</);
    expect(svgOf({ barText: 'name' })).toMatch(/class="t-sm t-white">Implementación</);
    expect(svgOf({ barText: 'none' })).not.toMatch(/>API</);
  });

  it('keeps the progress label and the bar text apart', () => {
    const out = svgOf({}, [{ title: 'S', tasks: [{ id: 'a', name: 'A', start: '2027-01-04', duration: '3w', progress: 40, label: 'Fase 1' }] }]);
    expect(out).toMatch(/class="t-sm t-white">Fase 1</);
    expect(out).toMatch(/class="t-sm t-white" text-anchor="end">40 %</);
  });

  it('shortens a bar text with an ellipsis when the timeline ends', () => {
    const long = 'Texto muy largo que no cabe en ninguna parte del plan '.repeat(3);
    const out = svgOf({ scale: 'day' }, [
      { title: 'S', tasks: [{ id: 'a', name: 'A', start: '2027-01-06', duration: '1d', label: long }, { id: 'z', name: 'Z', start: '2027-01-04', duration: '7d' }] },
    ]);
    expect(out).toMatch(/class="t-sm t-ink">Texto muy largo[^<]*…</);
  });

  it('takes the dates of the first hundred years', () => {
    const out = svgOf({}, [{ title: 'S', tasks: [{ id: 'a', name: 'A', start: '0050-01-01', end: '0050-02-10' }] }]);
    expect(out).toMatch(/data-start="00(49|50)-/);
    expect(isoDay(parseDay('0050-02-28') + 1)).toBe('0050-03-01');
    expect(() => parseDay('0050-02-29')).toThrow();
  });
});
