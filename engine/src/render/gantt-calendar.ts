import { serverTexts } from '../i18n/server.js';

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

export function parseDay(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  if (y === undefined || m === undefined || d === undefined) throw new Error(serverTexts().gantt.badDate(iso));
  const day = Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
  const back = ymd(day);
  if (back.y !== y || back.m !== m - 1 || back.d !== d) throw new Error(serverTexts().gantt.noSuchDate(iso));
  return day;
}

/** YYYY-MM-DD of a day number. */
export const isoDay = (day: number): string => new Date(day * DAY_MS).toISOString().slice(0, 10);

export const dayOf = (y: number, m: number, d = 1): number => Math.round(Date.UTC(y, m, d) / DAY_MS);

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

export const isWeekend = (day: number): boolean => ymd(day).dow >= 5;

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
  let n = 0;
  for (let d = start; d < end; d++) if (isWorkday(d, cal)) n++;
  return n;
}

/** Days per week in durations like '2w': 7 calendar days, or 5 when counting workdays. */
export const weekDays = (cal: Calendar): number => (cal.workdays ? 5 : 7);

export function durationDays(duration: string, cal: Calendar): number {
  const n = Number.parseFloat(duration);
  const perUnit = duration.endsWith('w') ? weekDays(cal) : 1;
  return Math.max(1, Math.round(n * perUnit));
}

/** Days in a lag like '2d' or '1w'; unlike a duration it may be 0. */
export function lagDays(lag: string | undefined, cal: Calendar): number {
  if (lag === undefined) return 0;
  const perUnit = lag.endsWith('w') ? weekDays(cal) : 1;
  return Math.max(0, Math.round(Number.parseFloat(lag) * perUnit));
}

/** The first day a successor may start: `lag` working days after its predecessor's end. */
export const afterLag = (end: number, lag: number, cal: Calendar): number => (lag === 0 ? end : addDays(nextWorkday(end, cal), lag, cal));

/** The inverse of afterLag: the latest end of a predecessor that lets its successor start on `start`. */
export const beforeLag = (start: number, lag: number, cal: Calendar): number => (lag === 0 ? start : subDays(start, lag, cal));

export function predecessors(task: TaskDates): string[] {
  if (task.after === undefined) return [];
  return typeof task.after === 'string' ? [task.after] : [...task.after];
}

/** Places every task: max(start, end of its predecessors + lag), non-working days skipped (see Calendar). Throws Spanish errors. */
export function resolveTasks<T extends TaskDates>(sections: readonly { tasks: readonly T[] }[], cal: Calendar): Map<string, Resolved<T>> {
  const byId = new Map<string, T>();
  for (const section of sections) {
    for (const task of section.tasks) {
      if (byId.has(task.id)) throw new Error(serverTexts().gantt.repeatedTask(task.id));
      byId.set(task.id, task);
    }
  }

  const resolved = new Map<string, Resolved<T>>();
  const stack: string[] = [];

  const visit = (id: string, from: string | undefined): Resolved<T> => {
    const cached = resolved.get(id);
    if (cached) return cached;
    const task = byId.get(id);
    if (!task) throw new Error(serverTexts().gantt.missingDependency(from ?? id, id));
    if (stack.includes(id)) {
      const cycle = [...stack.slice(stack.indexOf(id)), id].join(' → ');
      throw new Error(serverTexts().gantt.circular(id, cycle));
    }
    stack.push(id);
    const preds = predecessors(task);
    let start = task.start !== undefined ? parseDay(task.start) + (task.milestone ? 1 : 0) : Number.NEGATIVE_INFINITY;
    const lag = lagDays(task.lag, cal);
    for (const p of preds) start = Math.max(start, afterLag(visit(p, id).end, lag, cal));
    if (!task.milestone) start = nextWorkday(start, cal);

    let end: number;
    if (task.milestone) end = start;
    else if (task.end !== undefined) end = parseDay(task.end) + 1;
    else if (task.duration !== undefined) end = addDays(start, durationDays(task.duration, cal), cal);
    else throw new Error(serverTexts().gantt.noDuration(id));
    if (end <= start && !task.milestone) throw new Error(serverTexts().gantt.endsBeforeStart(id));

    stack.pop();
    const res: Resolved<T> = { task, start, end, preds };
    resolved.set(id, res);
    return res;
  };

  for (const id of byId.keys()) visit(id, undefined);
  return resolved;
}
