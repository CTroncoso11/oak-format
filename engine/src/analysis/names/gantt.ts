import type { LookIssue } from '../../model/look/issues.js';
import { SHORT_PLAN_SPAN } from '../../model/duration.js';
import { isObject, type Json, type JsonObject } from '../../model/model.js';
import { dayIn, durationDays, lagDays, resolveTasks, type Calendar, type TaskDates, type TaskProblem } from '../../render/gantt-calendar.js';
import { nameIn, piecesIn, wordsIn, type Path } from './pieces.js';

/** A task with what the schema accepts of it, and where it is. */
interface PlacedTask extends TaskDates {
  path: Path;
  /** The path of each name of `after`. */
  afterPaths: Path[];
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The days that all the tasks of a plan can count together, some 2700 years: many long tasks, one after another, would stop who writes. */
const MOST_DAYS = 1_000_000;

const textLike = (v: Json | undefined, pattern: RegExp): string | undefined => (typeof v === 'string' && pattern.test(v) ? v : undefined);

/** What is not in the calendar; a text that is no date at all is of the schema. */
function dateIssues(v: Json | undefined, path: Path): LookIssue[] {
  const date = textLike(v, ISO_DATE);
  const day = date === undefined ? undefined : dayIn(date);
  return typeof day === 'string' ? [{ path, message: day }] : [];
}

function taskIn(element: JsonObject, path: Path): PlacedTask[] {
  const id = nameIn(element.id);
  if (id === undefined) return [];
  const single = nameIn(element.after);
  const after = single === undefined ? wordsIn(element, 'after', path) : [{ name: single, path: [...path, 'after'] }];
  const start = textLike(element.start, ISO_DATE);
  // Without a start or with a wrong end nobody knows when it ends: with neither `end` nor `duration` it has no place, and it stops no other task.
  const hasEnd = (start !== undefined || element.after !== undefined) && (element.end === undefined || textLike(element.end, ISO_DATE) !== undefined);
  return [
    {
      id,
      start,
      after: after.map(({ name }) => name),
      lag: textLike(element.lag, SHORT_PLAN_SPAN),
      ...(hasEnd ? { end: textLike(element.end, ISO_DATE), duration: textLike(element.duration, SHORT_PLAN_SPAN) } : {}),
      milestone: element.milestone === true,
      path,
      afterPaths: after.map(({ path: at }) => at),
    },
  ];
}

/** The tasks, without the durations that no longer fit in `MOST_DAYS`: nobody knows when those end. */
function countable(tasks: readonly PlacedTask[], cal: Calendar): PlacedTask[] {
  let days = 0;
  return tasks.map((task) => {
    // The lag is counted again after each task that it goes after.
    days += (task.duration === undefined ? 0 : durationDays(task.duration, cal)) + lagDays(task.lag, cal) * task.afterPaths.length;
    return days > MOST_DAYS ? { ...task, duration: undefined, lag: undefined } : task;
  });
}

const pathOf = ({ task, field, index }: TaskProblem<PlacedTask>): Path => (index === undefined ? undefined : task.afterPaths[index]) ?? [...task.path, field];

export const taskIds = (diagram: JsonObject): string[] => piecesIn(diagram, 'sections').flatMap(({ element }) => piecesIn(element, 'tasks').flatMap((task) => nameIn(task.element.id) ?? []));

export function ganttIssues(diagram: JsonObject): LookIssue[] {
  const sections = piecesIn(diagram, 'sections').map(({ element, path }) => ({ tasks: piecesIn(element, 'tasks', path).flatMap((task) => taskIn(task.element, task.path)) }));
  if (sections.length === 0) return [];
  const holidays = wordsIn(diagram, 'holidays');
  const free = holidays.map(({ name }) => (ISO_DATE.test(name) ? dayIn(name) : undefined)).filter((day) => typeof day === 'number');
  const cal: Calendar = { workdays: diagram.workdays === true, holidays: new Set(free) };
  const tasks: LookIssue[] = [];
  resolveTasks([{ tasks: countable(sections.flatMap((section) => section.tasks), cal) }], cal, (problem) => {
    // A task without an end is of the schema.
    if (problem.field !== 'duration') tasks.push({ path: pathOf(problem), message: problem.message });
  });
  const ids = new Set(taskIds(diagram));
  const agreed = isObject(diagram.baseline) ? Object.entries(diagram.baseline) : [];
  return [
    ...holidays.flatMap(({ name, path }) => dateIssues(name, path)),
    ...tasks,
    ...agreed.flatMap(([id, dates]) => (ids.has(id) && isObject(dates) ? [...dateIssues(dates.start, ['baseline', id, 'start']), ...dateIssues(dates.end, ['baseline', id, 'end'])] : [])),
    ...piecesIn(diagram, 'markers').flatMap(({ element, path }) => dateIssues(element.date, [...path, 'date'])),
    ...dateIssues(diagram.today, ['today']),
  ];
}
