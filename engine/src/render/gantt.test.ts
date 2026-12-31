import { describe, expect, it } from 'vitest';
import { GanttSpecSchema, type GanttSpec } from '../types.js';
import { blockersAt, indexBlockers } from './gantt-bars.js';
import { renderGantt } from './gantt.js';
import { count, example, svgFrame } from './test-helpers.js';

interface TaskInput {
  id: string;
  name?: string;
  start?: string;
  after?: string | string[];
  duration?: string;
  end?: string;
  milestone?: boolean;
  status?: 'planned' | 'active' | 'done' | 'prop' | 'risk';
  progress?: number;
  owner?: string;
}

const gantt = (tasks: TaskInput[], extra: Record<string, unknown> = {}): GanttSpec =>
  GanttSpecSchema.parse({ type: 'gantt', sections: [{ title: 'Plan', tasks: tasks.map((t) => ({ name: t.id, ...t })) }], ...extra });

const row = (svg: string, name: string): { dates: string; duration: string } => {
  const m = new RegExp(`>${name}</text><text [^>]*class="t-sm">([^<]*)</text><text [^>]*class="t-mono" text-anchor="end">([^<]*)</text>`).exec(svg);
  if (!m) throw new Error(`row ${name} not found`);
  return { dates: m[1] ?? '', duration: m[2] ?? '' };
};

const rowOf = (tasks: TaskInput[], name: string, extra?: Record<string, unknown>): { dates: string; duration: string } =>
  row(renderGantt(gantt(tasks, extra)).svg, name);

describe('renderGantt dates', () => {
  it('counts calendar days and treats end dates as inclusive', () => {
    expect(rowOf([{ id: 'a', start: '2026-01-05', duration: '5d' }], 'a')).toEqual({ dates: '5 ene – 9 ene', duration: '5 d' });
    expect(rowOf([{ id: 'a', start: '2026-03-02', end: '2026-03-04' }], 'a')).toEqual({ dates: '2 mar – 4 mar', duration: '3 d' });
    expect(rowOf([{ id: 'a', start: '2026-03-02', end: '2026-03-02' }], 'a')).toEqual({ dates: '2 mar', duration: '1 d' });
    expect(rowOf([{ id: 'a', start: '2026-01-05', duration: '2w' }], 'a')).toEqual({ dates: '5 ene – 18 ene', duration: '14 d' });
  });

  it('skips weekends when counting workdays', () => {
    const workdays = { workdays: true };
    expect(rowOf([{ id: 'a', start: '2026-12-11', duration: '3d' }], 'a', workdays)).toEqual({ dates: '11 dic – 15 dic', duration: '3 d' });
    expect(rowOf([{ id: 'a', start: '2026-12-12', duration: '1d' }], 'a', workdays)).toEqual({ dates: '14 dic', duration: '1 d' });
    expect(rowOf([{ id: 'a', start: '2026-12-14', duration: '1w' }], 'a', workdays)).toEqual({ dates: '14 dic – 18 dic', duration: '5 d' });
    expect(rowOf([{ id: 'a', start: '2026-12-14', duration: '2w' }], 'a', workdays)).toEqual({ dates: '14 dic – 25 dic', duration: '10 d' });
  });

  it('starts a task after the latest of its predecessors', () => {
    const tasks: TaskInput[] = [
      { id: 'a', start: '2026-01-05', duration: '5d' },
      { id: 'b', after: 'a', duration: '2d' },
      { id: 'c', start: '2026-01-05', duration: '10d' },
      { id: 'd', after: ['b', 'c'], duration: '1d' },
    ];
    const svg = renderGantt(gantt(tasks)).svg;
    expect(row(svg, 'b').dates).toBe('10 ene – 11 ene');
    expect(row(svg, 'd').dates).toBe('15 ene');
    expect(count(svg, /class="g-dep"/g)).toBe(3);
  });

  it('moves a task that would start on a weekend after a predecessor to Monday', () => {
    const tasks: TaskInput[] = [
      { id: 'a', start: '2026-12-09', duration: '3d' },
      { id: 'b', after: 'a', duration: '1d' },
    ];
    expect(rowOf(tasks, 'b', { workdays: true }).dates).toBe('14 dic');
  });

  it('places milestones at the end of their predecessor or on their own date', () => {
    const tasks: TaskInput[] = [
      { id: 'a', start: '2026-01-05', duration: '5d' },
      { id: 'm', after: 'a', milestone: true },
      { id: 'n', start: '2026-02-01', milestone: true, status: 'prop' },
    ];
    const out = renderGantt(gantt(tasks));
    expect(row(out.svg, 'm')).toEqual({ dates: '9 ene', duration: 'hito' });
    expect(row(out.svg, 'n')).toEqual({ dates: '1 feb', duration: 'hito' });
    expect(count(out.svg, /<path class="g-ms" /g)).toBe(1);
    expect(count(out.svg, /<path class="g-ms-prop" /g)).toBe(1);
    expect(out.legend).toContain('Hito');
    expect(out.legend).toContain('Hito propuesto');
  });
});

describe('renderGantt drawing', () => {
  const plan = GanttSpecSchema.parse(example('gantt'));

  it('renders the example plan with one bar or diamond per task', () => {
    const out = renderGantt(plan);
    const tasks = plan.sections.flatMap((s) => s.tasks);
    const bars = count(out.svg, /<rect class="g-(planned|active|done|prop|risk)" /g);
    const diamonds = count(out.svg, /<path class="g-ms(-prop)?" /g);
    expect(bars).toBe(tasks.filter((t) => !t.milestone).length);
    expect(diamonds).toBe(tasks.filter((t) => t.milestone).length);
    for (const s of plan.sections) expect(out.svg).toContain(`>${s.title}</text>`);
    const frame = svgFrame(out.svg);
    expect(frame.width).toBe(out.width);
    expect(frame.height).toBe(out.height);
    expect(frame.viewBox).toEqual([0, 0, out.width, out.height]);
  });

  it('adds an owner column only when some task has an owner', () => {
    expect(renderGantt(plan).svg).toContain('>Responsable</tspan>');
    expect(renderGantt(gantt([{ id: 'a', start: '2026-01-05', duration: '5d' }])).svg).not.toContain('Responsable');
  });

  it('draws progress for active tasks', () => {
    const out = renderGantt(gantt([{ id: 'a', start: '2026-01-05', duration: '20d', status: 'active', progress: 70 }]));
    expect(out.svg).toContain('class="g-active-fill"');
    expect(out.svg).toContain('>70 %</text>');
  });

  it('draws the today line only when today falls inside the timeline', () => {
    const tasks: TaskInput[] = [{ id: 'a', start: '2026-01-05', duration: '10d' }];
    const inside = renderGantt(gantt(tasks, { today: '2026-01-08' }));
    expect(inside.svg).toContain('class="g-today"');
    expect(inside.svg).toContain('>Hoy</text>');
    expect(inside.legend).toContain('Hoy');
    const outside = renderGantt(gantt(tasks, { today: '2027-06-01' }));
    expect(outside.svg).not.toContain('class="g-today"');
    expect(outside.legend).not.toContain('Hoy');
  });

  it.each([
    ['day', '20d'],
    ['week', '100d'],
    ['month', '300d'],
  ] as const)('picks the %s scale automatically for a %s span', (scale, duration) => {
    const tasks: TaskInput[] = [{ id: 'a', start: '2026-01-05', duration }];
    expect(renderGantt(gantt(tasks)).svg).toBe(renderGantt(gantt(tasks, { scale })).svg);
  });

  it('shades weekends only on the day scale', () => {
    const tasks: TaskInput[] = [{ id: 'a', start: '2026-01-05', duration: '20d' }];
    const headerBands = 1;
    expect(count(renderGantt(gantt(tasks, { scale: 'day' })).svg, /class="g-band"/g)).toBeGreaterThan(headerBands);
    expect(count(renderGantt(gantt(tasks, { scale: 'week' })).svg, /class="g-band"/g)).toBe(headerBands);
  });

  it('lists only the used statuses in the legend', () => {
    const out = renderGantt(
      gantt([
        { id: 'a', start: '2026-01-05', duration: '5d', status: 'done' },
        { id: 'b', after: 'a', duration: '5d', status: 'risk' },
      ]),
    );
    expect(out.legend).toContain('Completado');
    expect(out.legend).toContain('En riesgo');
    expect(out.legend).toContain('Dependencia');
    expect(out.legend).not.toContain('En curso');
    expect(out.legend).not.toContain('Planificado');
    expect(out.legend).not.toContain('Hito');
    expect(renderGantt(gantt([{ id: 'a', start: '2026-01-05', duration: '5d' }], { legend: false })).legend).toBe('');
  });
});

describe('renderGantt editing hooks', () => {
  it('marks the svg as a gantt and wraps sections, bars and diamonds in selectable groups', () => {
    const out = renderGantt(
      gantt([
        { id: 'a', start: '2026-01-05', duration: '5d' },
        { id: 'm', after: 'a', milestone: true },
      ]),
    ).svg;
    expect(out).toContain('data-oak="gantt"');
    expect(out).toMatch(/<g class="oak-node" data-path="sections\.0" data-x="10" data-y="[\d.]+" data-w="[\d.]+" data-h="24"><rect class="g-sec"/);
    expect(out).toMatch(/<g class="oak-node" data-id="a" data-path="sections\.0\.tasks\.0" [^>]*data-h="14" data-start="2026-01-05" data-end="2026-01-09" data-day="[\d.]+"><rect class="g-planned"/);
    expect(out).toMatch(/<g class="oak-node" data-id="m" data-path="sections\.0\.tasks\.1" [^>]*data-w="12" data-h="12" data-start="2026-01-09" data-end="2026-01-09" data-day="[\d.]+" data-ms="1"><path class="g-ms"/);
  });

  it('gives each task box the extent of its bar and the scale in units per day', () => {
    const out = renderGantt(gantt([{ id: 'a', start: '2026-01-05', duration: '5d' }, { id: 'b', start: '2026-01-12', duration: '2d' }])).svg;
    const box = (id: string): { x: number; w: number; day: number } => {
      const m = new RegExp(`data-id="${id}" [^>]*data-x="([\\d.]+)" [^>]*data-w="([\\d.]+)" [^>]*data-day="([\\d.]+)"`).exec(out);
      return { x: Number(m?.[1]), w: Number(m?.[2]), day: Number(m?.[3]) };
    };
    const a = box('a');
    const b = box('b');
    expect(a.w).toBeCloseTo(5 * a.day, 0);
    expect(b.x - a.x).toBeCloseTo(7 * a.day, 0);
  });
});

describe('renderGantt errors', () => {
  it('rejects malformed dates and durations at validation time', () => {
    expect(() => gantt([{ id: 'a', start: '2026/01/05', duration: '5d' }])).toThrow('fecha: YYYY-MM-DD');
    expect(() => gantt([{ id: 'a', start: '2026-01-05', duration: '5 days' }])).toThrow('duración: 5d o 2w');
    expect(() => gantt([{ id: 'a', duration: '5d' }])).toThrow('tarea: falta start o after');
    expect(() => gantt([{ id: 'a', start: '2026-01-05' }])).toThrow('tarea: falta duration o end');
  });

  it('rejects impossible calendar dates', () => {
    expect(() => renderGantt(gantt([{ id: 'a', start: '2026-02-30', duration: '1d' }]))).toThrow('fecha inválida');
  });

  it('names unknown predecessors, cycles, duplicates and inverted ranges in Spanish', () => {
    expect(() => renderGantt(gantt([{ id: 'a', after: 'zz', duration: '1d' }]))).toThrow('Gantt: la tarea "a" depende de "zz", que no existe');
    expect(() =>
      renderGantt(
        gantt([
          { id: 'a', after: 'b', duration: '1d' },
          { id: 'b', after: 'a', duration: '1d' },
        ]),
      ),
    ).toThrow('Gantt: dependencia circular en la tarea "a" (a → b → a)');
    expect(() =>
      renderGantt(
        gantt([
          { id: 'a', start: '2026-01-05', duration: '1d' },
          { id: 'a', start: '2026-01-06', duration: '1d' },
        ]),
      ),
    ).toThrow('Gantt: el id de tarea "a" está repetido');
    expect(() => renderGantt(gantt([{ id: 'a', start: '2026-01-05', end: '2026-01-01' }]))).toThrow('Gantt: la tarea "a" termina antes de empezar');
  });
});

describe('a plan of centuries', () => {
  const plan = (scale: string, end: string): string =>
    renderGantt(GanttSpecSchema.parse({ type: 'gantt', scale, sections: [{ title: 'S', tasks: [{ id: 'a', name: 'A', start: '1000-01-01', end }] }] })).svg;

  it.each(['day', 'week'])('goes by months when it has too many of the scale "%s"', (scale) => {
    expect(plan(scale, '9999-12-31').length).toBeLessThan(5_000_000);
  });

  it('keeps the scale that it asks for when it can be drawn', () => {
    expect(svgFrame(plan('day', '1020-01-01')).width).toBeGreaterThan(14_000);
  });
});

describe('the texts beside the bars', () => {
  it('keep off the arrows of the rows near them, however tall the plan is', () => {
    let seed = 3;
    const random = (most: number): number => (seed = (seed * 16_807) % 2_147_483_647) % most;
    const arrows = Array.from({ length: 800 }, () => {
      const [x, y] = [random(900), random(20_000)];
      return random(2) === 0 ? [{ x, y }, { x, y: y + random(random(10) === 0 ? 15_000 : 200) }, { x: x + random(90), y }] : [{ x, y }, { x: x + random(200), y }];
    });
    const index = indexBlockers(arrows);
    for (let yc = -10; yc < 21_000; yc += 13) {
      const all = arrows.flatMap((pts) =>
        pts.slice(1).flatMap((b, i) => {
          const a = pts[i] ?? b;
          if (a.x === b.x && Math.min(a.y, b.y) <= yc + 6 && Math.max(a.y, b.y) >= yc - 6) return [{ from: a.x - 1, to: a.x + 1 }];
          return a.y === b.y && Math.abs(a.y - yc) <= 6 ? [{ from: Math.min(a.x, b.x), to: Math.max(a.x, b.x) }] : [];
        }),
      );
      expect(blockersAt(index, yc)).toEqual(all);
    }
  });
});
