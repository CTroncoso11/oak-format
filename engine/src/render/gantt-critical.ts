/* Critical path over the `after` graph (CPM backward pass). Dependency free, like gantt-calendar. */
import { beforeLag, countDays, lagDays, subDays, type Calendar, type Resolved, type TaskDates } from './gantt-calendar.js';

/**
 * Total float of every task, in working days: how long it can slip without moving the plan's end. The forward pass is
 * the resolved dates; the latest finish of a task is the earliest latest start of its successors (less their lag), or
 * the plan's end.
 */
export function taskSlack<T extends TaskDates>(resolved: ReadonlyMap<string, Resolved<T>>, cal: Calendar): Map<string, number> {
  const all = [...resolved.values()];
  const projectEnd = Math.max(...all.map((r) => Math.max(r.start, r.end)));
  const succs = new Map<string, string[]>();
  for (const r of all) for (const p of r.preds) succs.set(p, [...(succs.get(p) ?? []), r.task.id]);

  const latestStart = new Map<string, number>();
  const latestFinish = new Map<string, number>();
  const visit = (id: string): number => {
    const known = latestStart.get(id);
    if (known !== undefined) return known;
    const r = resolved.get(id);
    if (!r) return projectEnd;
    const next = succs.get(id) ?? [];
    const lf = next.length === 0 ? projectEnd : Math.min(...next.map((n) => beforeLag(visit(n), lagDays(resolved.get(n)?.task.lag, cal), cal)));
    const ls = subDays(lf, countDays(r.start, r.end, cal), cal);
    latestFinish.set(id, lf);
    latestStart.set(id, ls);
    return ls;
  };

  const slack = new Map<string, number>();
  for (const r of all) {
    visit(r.task.id);
    const lf = latestFinish.get(r.task.id) ?? projectEnd;
    slack.set(r.task.id, lf > r.end ? countDays(r.end, lf, cal) : 0);
  }
  return slack;
}

/** Ids of the tasks with no slack. */
export function criticalIds<T extends TaskDates>(resolved: ReadonlyMap<string, Resolved<T>>, cal: Calendar): Set<string> {
  return new Set([...taskSlack(resolved, cal)].filter(([, s]) => s === 0).map(([id]) => id));
}
