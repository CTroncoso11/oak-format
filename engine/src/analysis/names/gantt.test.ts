import { describe, expect, it } from 'vitest';
import type { JsonObject } from '../../model/model.js';
import { knownNames, referenceIssues } from '../names.js';
import { thrownBy } from '../../test-utils/thrown-by.js';

const task = (id: string, more: JsonObject): JsonObject => ({ id, name: id, ...more });
const plan = (tasks: JsonObject[], more: JsonObject = {}): JsonObject => ({ type: 'gantt', sections: [{ title: 'S', tasks }], ...more });
const found = (diagram: JsonObject): string[] => referenceIssues(diagram).map(({ path, message }) => `${path.join('.')} | ${message}`);

const WRONG: [name: string, diagram: JsonObject, expected: string[]][] = [
  [
    'dates that do not exist, wherever they are',
    plan([task('a', { start: '2027-02-30', end: '2027-04-31' })], {
      holidays: ['2027-01-01', '2027-13-01'],
      baseline: { a: { start: '2027-01-32', end: '2027-01-02' }, other: { start: '2027-01-32', end: '2027-01-02' } },
      markers: [{ date: '2027-06-31', label: 'M' }],
      today: '2027-00-10',
    }),
    [
      'holidays.1 | Gantt: fecha inválida "2027-13-01": no existe en el calendario.',
      'sections.0.tasks.0.start | Gantt: fecha inválida "2027-02-30": no existe en el calendario.',
      'sections.0.tasks.0.end | Gantt: fecha inválida "2027-04-31": no existe en el calendario.',
      'baseline.a.start | Gantt: fecha inválida "2027-01-32": no existe en el calendario.',
      'markers.0.date | Gantt: fecha inválida "2027-06-31": no existe en el calendario.',
      'today | Gantt: fecha inválida "2027-00-10": no existe en el calendario.',
    ],
  ],
  [
    'repeated ids and dependencies that are not there',
    plan([task('a', { start: '2027-01-04', duration: '3d' }), task('a', { start: '2027-01-04', duration: '1d' }), task('b', { after: 'x', duration: '1d' }), task('c', { after: ['a', 'y', 'b'], duration: '1d' })]),
    [
      'sections.0.tasks.1.id | Gantt: el id de tarea "a" está repetido',
      'sections.0.tasks.2.after | Gantt: la tarea "b" depende de "x", que no existe',
      'sections.0.tasks.3.after.1 | Gantt: la tarea "c" depende de "y", que no existe',
    ],
  ],
  [
    'two circles, each where it closes',
    plan([task('a', { after: 'c', duration: '1d' }), task('b', { after: 'a', duration: '1d' }), task('c', { after: ['b'], duration: '1d' }), task('d', { after: 'd', duration: '1d' }), task('e', { after: 'a', duration: '1d' })]),
    ['sections.0.tasks.1.after | Gantt: dependencia circular en la tarea "a" (a → c → b → a)', 'sections.0.tasks.3.after | Gantt: dependencia circular en la tarea "d" (d → d)'],
  ],
  [
    'tasks that end before they start',
    plan([task('a', { start: '2027-01-10', end: '2027-01-04' }), task('b', { start: '2027-01-10', duration: '1w' }), task('c', { after: 'b', end: '2027-01-12' }), task('d', { after: 'c', end: '2027-01-01' })]),
    ['sections.0.tasks.0.end | Gantt: la tarea "a" termina antes de empezar', 'sections.0.tasks.2.end | Gantt: la tarea "c" termina antes de empezar'],
  ],
];

describe('the names and the dates of a gantt', () => {
  it.each(WRONG)('tells %s', async (_name, diagram, expected) => {
    expect(found(diagram)).toEqual(expected);
    expect(await thrownBy(diagram)).toEqual([referenceIssues(diagram)[0]?.message]);
  });

  it('does not blame a task for what is wrong before it, but for its own end', () => {
    const tasks = [task('b', { after: 'x', end: '2027-01-12' }), task('c', { after: 'b', start: '2027-01-20', end: '2027-01-12' })];
    expect(found(plan(tasks))).toEqual(['sections.0.tasks.0.after | Gantt: la tarea "b" depende de "x", que no existe', 'sections.0.tasks.1.end | Gantt: la tarea "c" termina antes de empezar']);
  });

  it('leaves to the schema a task that is not whole, and does not count its days', () => {
    const half = [task('a', {}), task('b', { after: 'a' }), task('c', { start: 'hoy', end: 'mañana' }), task('d', { start: '2027-01-01', duration: 'mucho' }), task('e', { after: 'd', end: '2020-01-01' }), task('f', { start: '2027-01-01', duration: `9${'0'.repeat(400)}d` }), task('g', { after: 'f', duration: '1d' })];
    expect(found(plan(half, { workdays: true, holidays: ['nunca', 3] }))).toEqual([]);
  });

  it('counts the days of a plan only up to a limit, and still finds what is wrong in it', () => {
    const chain = Array.from({ length: 2000 }, (_, i) => task(`t${i}`, { ...(i === 0 ? { start: '2027-01-04' } : { after: `t${i - 1}` }), duration: '9999w', lag: '9999w' }));
    const tasks = [...chain, task('last', { after: ['t1999', 'nobody'] })];
    const began = performance.now();
    expect(found(plan(tasks, { workdays: true }))).toEqual(['sections.0.tasks.2000.after.1 | Gantt: la tarea "last" depende de "nobody", que no existe']);
    // Each day was counted one by one, more than 10 s in all; the room is for a busy computer.
    expect(performance.now() - began).toBeLessThan(3000);
  });

  it('follows a plan of thousands of tasks, each before the one that it needs', () => {
    const tasks = Array.from({ length: 20_000 }, (_, i) => task(`t${i}`, { after: `t${i + 1}`, duration: '1d' }));
    expect(found(plan(tasks))).toEqual(['sections.0.tasks.19999.after | Gantt: la tarea "t19999" depende de "t20000", que no existe']);
  });

  it('knows the tasks that another one can go after', () => {
    expect(knownNames(plan([task('a', {}), task('b', {})]), ['sections', 0, 'tasks', 1, 'after', 0])).toEqual(['a', 'b']);
  });
});
