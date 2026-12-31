/* Critical path over the `after` graph (CPM backward pass). Dependency free, like gantt-calendar. */
import { maxOf, minOf } from './extremes.js';
import { beforeLag, countDays, lagDays, subDays, type Calendar, type Resolved, type TaskDates } from './gantt-calendar.js';

/**
 * Total float of every task, in working days: how long it can slip without moving the plan's end. The forward pass is
 * the resolved dates; the latest finish of a task is the earliest latest start of its successors (less their lag), or
 * the plan's end.
 */
export function taskSlack<T extends TaskDates>(resolved: ReadonlyMap<string, Resolved<T>>, cal: Calendar): Map<string, number> {
  const all = [...resolved.values()];
  const projectEnd = maxOf(all.map((r) => Math.max(r.start, r.end)));
  const succs = new Map<string, string[]>();
  for (const r of all) {
    for (const p of r.preds) {
      const next = succs.get(p);
      if (next) next.push(r.task.id);
      else succs.set(p, [r.task.id]);
    }
  }

  const latestStart = new Map<string, number>();
  const latestFinish = new Map<string, number>();
  // `resolved` has each task after the ones before it, so from the last one back no task has to wait for another.
  for (const r of [...all].reverse()) {
    const { id } = r.task;
    const next = succs.get(id) ?? [];
    const lf = next.length === 0 ? projectEnd : minOf(next.map((n) => beforeLag(latestStart.get(n) ?? projectEnd, lagDays(resolved.get(n)?.task.lag, cal), cal)));
    latestFinish.set(id, lf);
    latestStart.set(id, subDays(lf, countDays(r.start, r.end, cal), cal));
  }

  const slack = new Map<string, number>();
  for (const r of all) {
    const lf = latestFinish.get(r.task.id) ?? projectEnd;
    slack.set(r.task.id, lf > r.end ? countDays(r.end, lf, cal) : 0);
  }
  return slack;
}

/** Ids of the tasks with no slack. */
export function criticalIds<T extends TaskDates>(resolved: ReadonlyMap<string, Resolved<T>>, cal: Calendar): Set<string> {
  return new Set([...taskSlack(resolved, cal)].filter(([, s]) => s === 0).map(([id]) => id));
}
