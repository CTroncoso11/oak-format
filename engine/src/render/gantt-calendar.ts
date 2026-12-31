import { dslTexts } from '../i18n/dsl.js';
import { serverTexts } from '../i18n/server.js';
import { PLAN_SPAN_MAX } from '../model/limits.js';

/* Gantt calendar and dependency resolution (UTC day numbers). Dependency free: the live panel imports it too. */

export const DAY_MS = 86_400_000;

/** The date fields of a task that decide where it is drawn. */
export interface TaskDates {
  id: string;
  start?: string | undefined;
  after?: string | readonly string[] | undefined;
  lag?: string | undefined;
  duration?: string | undefined;
  end?: string | undefined;
  milestone?: boolean | undefined;
}

/**
 * Where a task lands: `start` is its first day and `end` the day after its last one. A milestone has
 * `start === end` = the day after its date (it sits at the end of that day).
 */
export interface Resolved<T extends TaskDates = TaskDates> {
  task: T;
  start: number;
  end: number;
  preds: string[];
}

export function ymd(day: number): { y: number; m: number; d: number; dow: number } {
  const dt = new Date(day * DAY_MS);
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth(), d: dt.getUTCDate(), dow: (dt.getUTCDay() + 6) % 7 };
}

/** The day number of a date, or what is wrong with it. */
export function dayIn(iso: string): number | string {
  const [y, m, d] = iso.split('-').map(Number);
  if (y === undefined || m === undefined || d === undefined) return serverTexts().gantt.badDate(iso);
  const day = dayOf(y, m - 1, d);
  const back = ymd(day);
  return back.y !== y || back.m !== m - 1 || back.d !== d ? serverTexts().gantt.noSuchDate(iso) : day;
}

export function parseDay(iso: string): number {
  const day = dayIn(iso);
  if (typeof day === 'string') throw new Error(day);
  return day;
}

/** YYYY-MM-DD of a day number. */
export const isoDay = (day: number): string => new Date(day * DAY_MS).toISOString().slice(0, 10);

/** `Date.UTC` takes the years 0 to 99 for those of 1900. */
export const dayOf = (y: number, m: number, d = 1): number => Math.round(new Date(0).setUTCFullYear(y, m, d) / DAY_MS);

/** The first day that YYYY-MM-DD cannot write; a plan can end right before it. */
const PAST_YEARS = dayOf(10_000, 0);

/**
 * Which days count. `workdays` skips Saturdays and Sundays; `holidays` (day numbers) are skipped in both modes, as
 * Mermaid's `excludes` does: a task never starts on one and its duration does not count it.
 */
export interface Calendar {
  workdays: boolean;
  holidays: ReadonlySet<number>;
}

export const calendarOf = (workdays: boolean, holidays: readonly string[] = []): Calendar => ({
  workdays,
  holidays: new Set(holidays.map(parseDay)),
});

/** Day 0 is a Thursday. A date for each day would be slow: a plan asks this for all of its days. */
export const isWeekend = (day: number): boolean => (((day + 3) % 7) + 7) % 7 >= 5;

const plain = (cal: Calendar): boolean => !cal.workdays && cal.holidays.size === 0;

export const isWorkday = (day: number, cal: Calendar): boolean => !(cal.workdays && isWeekend(day)) && !cal.holidays.has(day);

/** A day drawn as non-working in the timeline: any weekend, and the plan's holidays. */
export const isRestDay = (day: number, cal: Calendar): boolean => isWeekend(day) || cal.holidays.has(day);

export function nextWorkday(day: number, cal: Calendar): number {
  let d = day;
  while (!isWorkday(d, cal)) d++;
  return d;
}

export function prevWorkday(day: number, cal: Calendar): number {
  let d = day;
  while (!isWorkday(d, cal)) d--;
  return d;
}

export function addDays(start: number, days: number, cal: Calendar): number {
  if (plain(cal)) return start + days;
  let d = start;
  let left = days;
  while (left > 0) {
    if (isWorkday(d, cal)) left--;
    d++;
  }
  return d;
}

/** The inverse of addDays: the day from which `days` working days end right before `end`. */
export function subDays(end: number, days: number, cal: Calendar): number {
  if (plain(cal)) return end - days;
  let d = end;
  let left = days;
  while (left > 0) {
    d--;
    if (isWorkday(d, cal)) left--;
  }
  return d;
}

export function countDays(start: number, end: number, cal: Calendar): number {
  if (plain(cal)) return end - start;
  if (end <= start) return 0;
  // Whole weeks have the same days wherever they start, and a plan can be centuries long.
  const weeks = Math.floor((end - start) / 7);
  let n = weeks * weekDays(cal);
  for (let d = start + weeks * 7; d < end; d++) if (!(cal.workdays && isWeekend(d))) n++;
  for (const day of cal.holidays) if (day >= start && day < end && !(cal.workdays && isWeekend(day))) n--;
  return n;
}

/** Days per week in durations like '2w': 7 calendar days, or 5 when counting workdays. */
export const weekDays = (cal: Calendar): number => (cal.workdays ? 5 : 7);

/** Longer than this is not of a plan, and its days are counted one by one. */
const isTooLong = (span: string): boolean => Number.parseFloat(span) >= PLAN_SPAN_MAX + 1;

/** The amount of '5d' or '2w'. It can come from a document that no schema has read yet. */
function amountOf(span: string): number {
  if (isTooLong(span)) throw new Error(dslTexts().spec.longSpan(PLAN_SPAN_MAX));
  return Number.parseFloat(span);
}

export function durationDays(duration: string, cal: Calendar): number {
  const n = amountOf(duration);
  const perUnit = duration.endsWith('w') ? weekDays(cal) : 1;
  return Math.max(1, Math.round(n * perUnit));
}

/** Days in a lag like '2d' or '1w'; unlike a duration it may be 0. */
export function lagDays(lag: string | undefined, cal: Calendar): number {
  if (lag === undefined) return 0;
  const perUnit = lag.endsWith('w') ? weekDays(cal) : 1;
  return Math.max(0, Math.round(amountOf(lag) * perUnit));
}

/** The first day a successor may start: `lag` working days after its predecessor's end. */
export const afterLag = (end: number, lag: number, cal: Calendar): number => (lag === 0 ? end : addDays(nextWorkday(end, cal), lag, cal));

/** The inverse of afterLag: the latest end of a predecessor that lets its successor start on `start`. */
export const beforeLag = (start: number, lag: number, cal: Calendar): number => (lag === 0 ? start : subDays(start, lag, cal));

export function predecessors(task: TaskDates): string[] {
  if (task.after === undefined) return [];
  return typeof task.after === 'string' ? [task.after] : [...task.after];
}

/** What stops one task: `field` is the wrong one, and `index` its place in `after`. */
export interface TaskProblem<T extends TaskDates = TaskDates> {
  task: T;
  field: 'id' | 'start' | 'after' | 'lag' | 'duration' | 'end';
  index?: number;
  message: string;
}

const refuse = ({ message }: TaskProblem): void => {
  throw new Error(message);
};

/** A task that is being placed: what is known of its start, and which task before it comes next. */
interface Waiting<T extends TaskDates> {
  task: T;
  preds: string[];
  next: number;
  start: number;
  isKnown: boolean;
}

/**
 * Places every task: max(start, end of its predecessors + lag), non-working days skipped (see Calendar). It throws at the first
 * problem, unless `report` takes them: then a wrong task is not placed, and those after it are not blamed for that.
 */
export function resolveTasks<T extends TaskDates>(sections: readonly { tasks: readonly T[] }[], cal: Calendar, report: (problem: TaskProblem<T>) => void = refuse): Map<string, Resolved<T>> {
  const byId = new Map<string, T>();
  const repeated = new Set<string>();
  for (const section of sections) {
    for (const task of section.tasks) {
      if (byId.has(task.id)) {
        repeated.add(task.id);
        report({ task, field: 'id', message: serverTexts().gantt.repeatedTask(task.id) });
      } else byId.set(task.id, task);
    }
  }

  const visited = new Map<string, Resolved<T> | undefined>();
  /** The tasks that wait for the ones before them, the last one at the end. It is a list because a plan can be longer than the stack of calls. */
  const open = new Map<string, Waiting<T>>();

  const wrong = (from: Waiting<T>, field: TaskProblem['field'], message: string, index?: number): void => {
    from.isKnown = false;
    report({ task: from.task, field, message, ...(index === undefined ? {} : { index }) });
  };
  const dayOfField = (from: Waiting<T>, field: 'start' | 'end', iso: string): number | undefined => {
    const day = dayIn(iso);
    if (typeof day === 'number') return day;
    wrong(from, field, day);
    return undefined;
  };

  const wait = (task: T): Waiting<T> => {
    const from: Waiting<T> = { task, preds: predecessors(task), next: 0, start: Number.NEGATIVE_INFINITY, isKnown: true };
    const day = task.start === undefined ? undefined : dayOfField(from, 'start', task.start);
    if (day !== undefined) from.start = day + (task.milestone ? 1 : 0);
    if (task.lag !== undefined && isTooLong(task.lag)) wrong(from, 'lag', dslTexts().spec.longSpan(PLAN_SPAN_MAX));
    open.set(task.id, from);
    return from;
  };
  /** Takes the tasks before one until it finds one that has no place yet. */
  const nextBefore = (from: Waiting<T>): T | undefined => {
    const { task, preds } = from;
    const lag = from.isKnown ? lagDays(task.lag, cal) : 0;
    for (; from.next < preds.length; from.next++) {
      const name = preds[from.next] ?? '';
      const before = byId.get(name);
      if (!before) wrong(from, 'after', serverTexts().gantt.missingDependency(task.id, name), from.next);
      else if (open.has(name)) {
        const trail = [...open.keys()];
        wrong(from, 'after', serverTexts().gantt.circular(name, [...trail.slice(trail.indexOf(name)), name].join(' → ')), from.next);
      } else if (!visited.has(name)) return before;
      else {
        const found = visited.get(name);
        if (found && !repeated.has(name)) from.start = Math.max(from.start, afterLag(found.end, lag, cal));
        else from.isKnown = false;
      }
    }
    return undefined;
  };
  const place = (from: Waiting<T>): Resolved<T> | undefined => {
    const { task, preds } = from;
    const start = task.milestone ? from.start : nextWorkday(from.start, cal);
    let end: number | undefined;
    if (task.milestone) end = start;
    else if (task.end !== undefined) {
      const last = dayOfField(from, 'end', task.end);
      end = last === undefined ? undefined : last + 1;
    } else if (task.duration !== undefined && isTooLong(task.duration)) wrong(from, 'duration', dslTexts().spec.longSpan(PLAN_SPAN_MAX));
    else if (task.duration !== undefined) end = addDays(start, durationDays(task.duration, cal), cal);
    else wrong(from, 'duration', serverTexts().gantt.noDuration(task.id));
    if (end === undefined) return undefined;
    if (from.isKnown && end > PAST_YEARS) wrong(from, 'end', serverTexts().gantt.badDate(String(ymd(end).y)));
    // What is known of the start is the earliest it can be: a task that ends before that is wrong anyway.
    if (end <= start && !task.milestone && (from.isKnown || Number.isFinite(start))) wrong(from, 'end', serverTexts().gantt.endsBeforeStart(task.id));
    return from.isKnown ? { task, start, end, preds } : undefined;
  };

  for (const task of byId.values()) {
    const trail = visited.has(task.id) ? [] : [wait(task)];
    for (let from = trail.at(-1); from; from = trail.at(-1)) {
      const before = nextBefore(from);
      if (before) trail.push(wait(before));
      else {
        visited.set(from.task.id, place(from));
        open.delete(from.task.id);
        trail.pop();
      }
    }
  }
  return new Map([...visited].flatMap(([id, found]) => (found ? [[id, found]] : [])));
}
