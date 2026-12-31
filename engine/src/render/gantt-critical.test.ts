import { describe, expect, it } from 'vitest';
import { addDays, calendarOf, countDays, durationDays, isWorkday, isoDay, lagDays, parseDay, resolveTasks, subDays, type TaskDates } from './gantt-calendar.js';
import { criticalIds, taskSlack } from './gantt-critical.js';

const plan = (tasks: TaskDates[], workdays = false, holidays: string[] = []): { slack: Map<string, number>; critical: string[] } => {
  const cal = calendarOf(workdays, holidays);
  const resolved = resolveTasks([{ tasks }], cal);
  return { slack: taskSlack(resolved, cal), critical: [...criticalIds(resolved, cal)].sort() };
};

describe('subDays', () => {
  it('steps back over weekends and holidays', () => {
    const cal = calendarOf(true, ['2026-12-25']);
    expect(isoDay(subDays(parseDay('2026-12-29'), 2, cal))).toBe('2026-12-24');
    expect(subDays(10, 3, calendarOf(false))).toBe(7);
  });

  it('undoes addDays from a working day', () => {
    const cal = calendarOf(true, ['2026-12-25']);
    const start = parseDay('2026-12-21');
    for (const n of [1, 3, 5, 9]) expect(subDays(addDays(start, n, cal), n, cal)).toBe(start);
  });
});

describe('critical path', () => {
  it('marks every task of a single chain', () => {
    const { critical, slack } = plan([
      { id: 'a', start: '2026-01-05', duration: '3d' },
      { id: 'b', after: 'a', duration: '2d' },
      { id: 'c', after: 'b', duration: '1d' },
    ]);
    expect(critical).toEqual(['a', 'b', 'c']);
    expect([...slack.values()]).toEqual([0, 0, 0]);
  });

  it('gives the shorter of two parallel branches its difference as slack', () => {
    const { critical, slack } = plan([
      { id: 'a', start: '2026-01-05', duration: '2d' },
      { id: 'long', after: 'a', duration: '5d' },
      { id: 'short', after: 'a', duration: '2d' },
      { id: 'z', after: ['long', 'short'], duration: '1d' },
    ]);
    expect(critical).toEqual(['a', 'long', 'z']);
    expect(slack.get('short')).toBe(3);
  });

  it('gives slack to predecessors of a task whose explicit start is later', () => {
    const { critical, slack } = plan([
      { id: 'a', start: '2026-01-05', duration: '2d' },
      { id: 'b', start: '2026-01-12', after: 'a', duration: '3d' },
    ]);
    expect(critical).toEqual(['b']);
    expect(slack.get('a')).toBe(5);
  });

  it('carries the path through milestones, and a milestone off the path has slack', () => {
    const { critical, slack } = plan([
      { id: 'a', start: '2026-01-05', duration: '4d' },
      { id: 'm', after: 'a', milestone: true },
      { id: 'b', after: 'm', duration: '2d' },
      { id: 'side', start: '2026-01-05', duration: '1d' },
      { id: 'ms2', after: 'side', milestone: true },
    ]);
    expect(critical).toEqual(['a', 'b', 'm']);
    expect(slack.get('ms2')).toBe(5);
  });

  it('counts slack in working days, skipping weekends and holidays', () => {
    const { critical, slack } = plan(
      [
        { id: 'a', start: '2026-12-21', duration: '2d' },
        { id: 'long', after: 'a', duration: '6d' },
        { id: 'short', after: 'a', duration: '1d' },
        { id: 'z', after: ['long', 'short'], duration: '1d' },
      ],
      true,
      ['2026-12-25'],
    );
    expect(critical).toEqual(['a', 'long', 'z']);
    expect(slack.get('short')).toBe(5);
  });

  it('treats a predecessor that ends on Friday before a Monday successor as critical', () => {
    const { critical } = plan(
      [
        { id: 'a', start: '2026-12-14', duration: '5d' },
        { id: 'b', after: 'a', duration: '2d' },
      ],
      true,
    );
    expect(critical).toEqual(['a', 'b']);
  });
});

describe('lag', () => {
  const starts = (tasks: TaskDates[], workdays = false, holidays: string[] = []): Record<string, string> => {
    const resolved = resolveTasks([{ tasks }], calendarOf(workdays, holidays));
    return Object.fromEntries([...resolved].map(([id, r]) => [id, isoDay(r.task.milestone ? r.start - 1 : r.start)]));
  };

  it('leaves a gap of calendar days after the predecessor', () => {
    expect(starts([{ id: 'a', start: '2026-01-05', duration: '3d' }, { id: 'b', after: 'a', lag: '2d', duration: '1d' }]).b).toBe('2026-01-10');
  });

  it('counts the gap in working days, skipping weekends and holidays', () => {
    const tasks: TaskDates[] = [
      { id: 'a', start: '2026-12-14', duration: '5d' },
      { id: 'b', after: 'a', lag: '2d', duration: '1d' },
      { id: 'w', after: 'a', lag: '1w', duration: '1d' },
    ];
    expect(starts(tasks, true)).toMatchObject({ b: '2026-12-23', w: '2026-12-28' });
    expect(starts(tasks, true, ['2026-12-22']).b).toBe('2026-12-24');
  });

  it('applies the lag after the latest of several predecessors', () => {
    const out = starts([
      { id: 'a', start: '2026-01-05', duration: '3d' },
      { id: 'c', start: '2026-01-05', duration: '5d' },
      { id: 'd', after: ['a', 'c'], lag: '1d', duration: '1d' },
    ]);
    expect(out.d).toBe('2026-01-11');
  });

  it('changes nothing with 0d or without after', () => {
    const out = starts([
      { id: 'a', start: '2026-01-05', duration: '3d' },
      { id: 'b', after: 'a', lag: '0d', duration: '1d' },
      { id: 'c', start: '2026-01-05', lag: '3d', duration: '1d' },
      { id: 'm', after: 'a', lag: '2d', milestone: true },
    ]);
    expect(out).toMatchObject({ b: '2026-01-08', c: '2026-01-05', m: '2026-01-09' });
  });

  it('keeps a chain through a lagged link critical', () => {
    const { critical, slack } = plan([
      { id: 'a', start: '2026-01-05', duration: '3d' },
      { id: 'b', after: 'a', lag: '2d', duration: '2d' },
      { id: 'side', start: '2026-01-05', duration: '6d' },
      { id: 'z', after: ['b', 'side'], duration: '1d' },
    ]);
    expect(critical).toEqual(['a', 'b', 'z']);
    expect(slack.get('side')).toBe(1);
  });

  it('keeps a lagged chain critical across a weekend and a holiday', () => {
    const { critical } = plan(
      [
        { id: 'a', start: '2026-12-14', duration: '5d' },
        { id: 'b', after: 'a', lag: '2d', duration: '2d' },
      ],
      true,
      ['2026-12-22'],
    );
    expect(critical).toEqual(['a', 'b']);
  });
});

describe('a long plan', () => {
  it('has a critical path also with more tasks in a row than the stack holds', () => {
    const tasks: TaskDates[] = Array.from({ length: 12_000 }, (_, i) => ({ id: `t${i}`, duration: '1d', ...(i === 0 ? { start: '2026-01-05' } : { after: `t${i - 1}` }) }));
    const cal = calendarOf(false);
    expect(criticalIds(resolveTasks([{ tasks }], cal), cal).size).toBe(12_000);
  });
});

describe('countDays', () => {
  it('counts the same as day by day', () => {
    const start = parseDay('2026-01-01');
    for (const cal of [calendarOf(true), calendarOf(false, ['2026-01-06', '2026-01-10']), calendarOf(true, ['2026-01-06', '2026-01-10', '2026-02-02'])])
      for (let from = 0; from < 14; from++)
        for (let to = -3; to < 60; to++) {
          let n = 0;
          for (let day = start + from; day < start + to; day++) if (isWorkday(day, cal)) n++;
          expect(countDays(start + from, start + to, cal)).toBe(n);
        }
  });
});

describe('a time that is not of a plan', () => {
  const work = calendarOf(true);
  const plan = (task: Partial<TaskDates>): (() => unknown) => () => resolveTasks([{ tasks: [{ id: 'a', start: '2026-01-05', duration: '1d' }, { id: 'b', after: 'a', duration: '1d', ...task }] }], work);

  it('is refused and not counted day by day', () => {
    expect(plan({ duration: '99999999999d' })).toThrow(/9999d/);
    expect(plan({ lag: '99999999999d' })).toThrow(/9999d/);
    expect(() => durationDays('10000w', work)).toThrow(/9999d/);
    expect(() => lagDays('10000d', work)).toThrow(/9999d/);
    expect(plan({ duration: '9999d', lag: '9999d' })).not.toThrow();
  });

  it('is said of its own field, and the other tasks keep their place', () => {
    const problems: string[] = [];
    const resolved = resolveTasks([{ tasks: [{ id: 'a', start: '2026-01-05', duration: '1d' }, { id: 'b', after: 'a', lag: '123456d', duration: '1d' }, { id: 'c', after: 'a', duration: '2d' }] }], work, ({ task, field }) => problems.push(`${task.id}.${field}`));
    expect(problems).toEqual(['b.lag']);
    expect([...resolved.keys()]).toEqual(['a', 'c']);
  });

  it('cannot take a plan past the years that a date can write', () => {
    const tasks: TaskDates[] = Array.from({ length: 60 }, (_, i) => ({ id: `t${i}`, duration: '9999w', ...(i === 0 ? { start: '2026-01-05' } : { after: `t${i - 1}` }) }));
    expect(() => resolveTasks([{ tasks }], calendarOf(false))).toThrow(/Gantt/);
  });
});
