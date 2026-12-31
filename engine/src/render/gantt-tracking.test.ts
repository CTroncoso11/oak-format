import { parseDiagram, renderDiagram } from './index.js';
import { describe, expect, it } from 'vitest';
import { GanttSpecSchema, type GanttSpec } from '../types.js';
import { renderGantt } from './gantt.js';
import { count } from './test-helpers.js';

const SECTIONS = [
  {
    title: 'Diseño',
    tasks: [
      { id: 'a', name: 'Análisis', start: '2027-01-04', duration: '1w', owner: 'Ana' },
      { id: 'b', name: 'Contrato', start: '2027-01-04', duration: '3d', owner: 'Ana' },
      { id: 'm', name: 'Aprobado', after: ['a', 'b'], milestone: true, owner: 'Ana' },
    ],
  },
  { title: 'Construcción', tasks: [{ id: 'c', name: 'Implementación', after: 'm', duration: '2w', owner: 'Luis' }] },
];

const plan = (extra: Record<string, unknown> = {}, sections: unknown[] = SECTIONS): GanttSpec => GanttSpecSchema.parse({ type: 'gantt', sections, ...extra });
const svgOf = (extra: Record<string, unknown> = {}, sections?: unknown[]): string => renderGantt(plan(extra, sections)).svg;
const collapse = (i: number): unknown[] => SECTIONS.map((s, j) => (i === j ? { ...s, collapsed: true } : s));

/** Inner markup of every task group (they hold no nested groups). */
const taskGroups = (svg: string): string[] => [...svg.matchAll(/<g class="oak-node[^"]*" data-id="[^"]*"[^>]*>(.*?)<\/g>/g)].map((m) => m[1] ?? '');
const groupOf = (svg: string, cls: string): string => new RegExp(`<g class="${cls}"[^>]*>(.*?)</g>`).exec(svg)?.[1] ?? '';
const taskY = (svg: string, id: string): number => Number(new RegExp(`data-id="${id}" data-path="[^"]*" data-x="[\\d.]+" data-y="([\\d.]+)"`).exec(svg)?.[1]);

describe('gantt baseline', () => {
  it('changes nothing when every baseline id is unknown', () => {
    const plain = renderGantt(plan());
    expect(renderGantt(plan({ baseline: {} }))).toEqual(plain);
    expect(renderGantt(plan({ baseline: { zz: { start: '2027-05-01', end: '2027-05-03' } } }))).toEqual(plain);
  });

  it('draws a gray track under the bar, outside the task group, and lifts the bars', () => {
    const svg = svgOf({ baseline: { a: { start: '2027-01-04', end: '2027-01-10' } } });
    expect(svg).toMatch(/<g class="g-base" data-task="a"><rect class="g-base-bar" [^>]*height="3" rx="1"\/><\/g>/);
    expect(taskGroups(svg).some((g) => g.includes('g-base'))).toBe(false);
    expect(taskY(svg, 'a')).toBe(taskY(svgOf(), 'a') - 3);
  });

  it('shows the slip in working days: late in red with the overrun, early in green', () => {
    const late = svgOf({ workdays: true, baseline: { a: { start: '2027-01-04', end: '2027-01-06' } } });
    expect(late).toMatch(/<rect class="g-slip-bar"/);
    expect(late).toMatch(/class="t-slip">\+2d</);
    const early = svgOf({ baseline: { a: { start: '2027-01-04', end: '2027-01-12' } } });
    expect(early).not.toMatch(/g-slip-bar/);
    expect(early).toMatch(/class="t-gain">−2d</);
    expect(svgOf({ baseline: { a: { start: '2027-01-01', end: '2027-01-10' } } })).not.toMatch(/t-slip|t-gain/);
  });

  it('marks a milestone baseline with a hollow diamond', () => {
    const svg = svgOf({ baseline: { m: { start: '2027-01-08', end: '2027-01-08' } } });
    expect(svg).toMatch(/<g class="g-base" data-task="m"><path class="g-base-ms"[^>]*\/><text [^>]*class="t-slip">\+2d</);
  });

  it('widens the timeline to the baseline dates and lists it in the legend', () => {
    const out = renderGantt(plan({ baseline: { c: { start: '2027-03-01', end: '2027-03-12' } } }));
    expect(out.svg).toMatch(/>mar( 2027)?</);
    expect(out.legend).toContain('Línea base');
  });
});

describe('gantt collapsed sections', () => {
  it('has a triangle that folds each open section, only for the editor', async () => {
    const spec = parseDiagram({ type: 'gantt', sections: collapse(0) });
    const folds = async (editor: boolean): Promise<number> => count((await renderDiagram(spec, { editor })).svg, /class="g-fold"/g);
    expect(await folds(true)).toBe(SECTIONS.length - 1);
    expect(await folds(false)).toBe(0);
  });

  it('keeps the header group, adds a caret and a task count, and hides the rows', () => {
    const svg = svgOf({}, collapse(0));
    expect(svg).toMatch(/<g class="oak-node" data-path="sections\.0" data-x="10" data-y="[\d.]+" data-w="[\d.]+" data-h="24"><rect class="g-sec"[^>]*\/><path class="g-caret"/);
    expect(svg).toMatch(/class="t-sm">3 tareas</);
    expect(svg).not.toMatch(/data-path="sections\.0\.tasks/);
    expect(svg).not.toMatch(/>Análisis</);
    expect(svg).toMatch(/data-path="sections\.1\.tasks\.0"/);
  });

  it('draws the summary of a collapsed section even without summaries', () => {
    const svg = svgOf({}, collapse(0));
    expect(count(svg, /class="oak-node g-summary"/g)).toBe(1);
    expect(svg).toMatch(/data-path="sections\.0" [^>]*data-start="2027-01-04" data-end="2027-01-10"[^>]*><path class="g-sum"/);
  });

  it('links arrows to the summary and drops those inside the section', () => {
    expect(count(svgOf(), /class="g-dep"/g)).toBe(3);
    expect(count(svgOf({}, collapse(0)), /class="g-dep"/g)).toBe(1);
    expect(count(svgOf({}, collapse(1)), /class="g-dep"/g)).toBe(3);
    expect(count(svgOf({}, [{ ...SECTIONS[0], collapsed: true }, { ...SECTIONS[1], collapsed: true }]), /class="g-dep"/g)).toBe(1);
  });

  it('still places and marks the visible tasks from every task', () => {
    const plainSvg = svgOf({ critical: true });
    const svg = svgOf({ critical: true }, collapse(0));
    const startOf = (s: string): string => /data-id="c"[^>]*data-start="([^"]*)"/.exec(s)?.[1] ?? '';
    expect(startOf(svg)).toBe(startOf(plainSvg));
    expect(svg).toMatch(/data-id="c"[^>]*>[^]*?<rect class="g-crit"/);
    expect(svg).toMatch(/class="g-dep g-dep-crit"/);
  });
});

describe('gantt workload', () => {
  it('adds a lane per owner, counting their overlapping tasks per period', () => {
    const svg = svgOf({ workload: true, scale: 'week' });
    const lane = groupOf(svg, 'g-load');
    expect(count(svg, /<g class="g-load">/g)).toBe(1);
    expect(lane).toContain('>Carga por persona<');
    expect(lane.indexOf('>Ana<')).toBeLessThan(lane.indexOf('>Luis<'));
    expect(lane).not.toMatch(/oak-node|data-path|data-id/);
    expect(lane).toMatch(/<rect class="g-load-cell gc gc-amber"[^>]*\/><text [^>]*class="t-load gc gc-amber" text-anchor="middle">2</);
    expect(lane).toMatch(/class="g-load-cell gc gc-gray"/);
    expect(lane).not.toMatch(/gc-red/);
  });

  it('paints three or more overlapping tasks red and skips milestones', () => {
    const tasks = ['x', 'y', 'z'].map((id) => ({ id, name: id, start: '2027-01-04', duration: '3d', owner: 'Ana' }));
    const svg = svgOf({ workload: true, scale: 'day' }, [{ title: 'S', tasks: [...tasks, { id: 'm', name: 'M', after: 'x', milestone: true, owner: 'Eva' }] }]);
    const lane = groupOf(svg, 'g-load');
    expect(count(lane, /class="g-load-cell gc gc-red"/g)).toBe(3);
    expect(lane).not.toContain('>Eva<');
  });

  it('draws nothing without owners, and grows the plan by the lane', () => {
    const noOwner = SECTIONS.map((s) => ({ ...s, tasks: s.tasks.map(({ owner: _owner, ...t }) => t) }));
    expect(renderGantt(plan({ workload: true }, noOwner))).toEqual(renderGantt(plan({}, noOwner)));
    expect(renderGantt(plan({ workload: true })).height).toBeGreaterThan(renderGantt(plan()).height);
  });
});

describe('gantt multiple predecessors', () => {
  it('draws an arrow from every predecessor into the task', () => {
    const svg = svgOf({}, [
      {
        title: 'S',
        tasks: [
          { id: 'a', name: 'A', start: '2027-01-04', duration: '2d' },
          { id: 'b', name: 'B', start: '2027-01-04', duration: '4d' },
          { id: 'c', name: 'C', start: '2027-01-05', duration: '1d' },
          { id: 'd', name: 'D', after: ['a', 'b', 'c'], duration: '2d' },
        ],
      },
    ]);
    const box = /data-id="d" data-path="[^"]*" data-x="([\d.]+)" data-y="([\d.]+)" data-w="([\d.]+)" data-h="([\d.]+)"/.exec(svg)?.slice(1).map(Number) ?? [];
    const [x = 0, y = 0, w = 0, h = 0] = box;
    const ends = [...svg.matchAll(/<path class="g-dep" d="[^"]*?([\d.]+) ([\d.]+)"/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }));
    expect(ends).toHaveLength(3);
    for (const p of ends) expect(p.x >= x - 2 && p.x <= x + w && p.y >= y - 2 && p.y <= y + h, JSON.stringify(p)).toBe(true);
  });
});
