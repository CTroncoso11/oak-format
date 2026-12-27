import type { LookIssue } from '../../model/look/issues.js';
import { isObject, type Json, type JsonObject } from '../../model/model.js';
import { dayIn, resolveTasks, type TaskDates, type TaskProblem } from '../../render/gantt-calendar.js';
import { nameIn, piecesIn, wordsIn, type Path } from './pieces.js';

/** A task with what the schema accepts of it, and where it is. */
interface PlacedTask extends TaskDates {
  path: Path;
  /** The path of each name of `after`. */
  afterPaths: Path[];
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Longer ones are not of a plan, and to count their working days one by one takes too long. */
const DURATION = /^\d{1,4}(\.\d+)?[dw]$/;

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
      lag: textLike(element.lag, DURATION),
      ...(hasEnd ? { end: textLike(element.end, ISO_DATE), duration: textLike(element.duration, DURATION) } : {}),
      milestone: element.milestone === true,
      path,
      afterPaths: after.map(({ path: at }) => at),
    },
  ];
}

const pathOf = ({ task, field, index }: TaskProblem<PlacedTask>): Path => (index === undefined ? undefined : task.afterPaths[index]) ?? [...task.path, field];

export const taskIds = (diagram: JsonObject): string[] => piecesIn(diagram, 'sections').flatMap(({ element }) => piecesIn(element, 'tasks').flatMap((task) => nameIn(task.element.id) ?? []));

export function ganttIssues(diagram: JsonObject): LookIssue[] {
  const sections = piecesIn(diagram, 'sections').map(({ element, path }) => ({ tasks: piecesIn(element, 'tasks', path).flatMap((task) => taskIn(task.element, task.path)) }));
  if (sections.length === 0) return [];
  const holidays = wordsIn(diagram, 'holidays');
  const free = holidays.map(({ name }) => (ISO_DATE.test(name) ? dayIn(name) : undefined)).filter((day) => typeof day === 'number');
  const tasks: LookIssue[] = [];
  resolveTasks(sections, { workdays: diagram.workdays === true, holidays: new Set(free) }, (problem) => {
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
