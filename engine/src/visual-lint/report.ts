import type { Check } from './check.js';
import { RANK, ruleInfo, scoreOf } from './policy.js';
import { SCHEMA, type Counts, type Exception, type Finding, type Pending, type Profile, type Report, type RuleId, type SourceSpot } from './types.js';

export interface Plan {
  profile: Profile;
  revision: string;
  rules: readonly RuleId[];
  themes: readonly string[];
  widths: readonly (number | null)[];
  pages: number;
  /** The file has mistakes that stop the drawing. */
  isBroken?: boolean;
  /** What the drawing left out of the file, for its mistakes. */
  pending?: Pending[];
  exceptions?: readonly Exception[];
  /** The day of today, as `2027-01-31`: without it, no exception ends. */
  today?: string;
  locate?: (path: readonly (string | number)[]) => SourceSpot | undefined;
}

const none = (): Counts => ({ pass: 0, fail: 0, unknown: 0, suppressed: 0, na: 0 });

/** Worse in what matters: how serious it is, and then how far it is from what was asked. */
function isWorse(a: Finding, b: Finding): boolean {
  if (RANK[a.severity] !== RANK[b.severity]) return RANK[a.severity] > RANK[b.severity];
  const off = ({ measurement: { value, threshold } }: Finding): number => (value === null || threshold === null ? 0 : Math.abs(value - threshold));
  return off(a) > off(b);
}

const covers = (e: Exception, f: Finding, today: string | undefined): boolean => e.rule === f.id && (today === undefined || e.until === undefined || e.until >= today) && e.subject.length === f.subject.length && e.subject.every((s) => f.subject.includes(s));

const isSameContext = (a: Finding['context'], b: Finding['context']): boolean => a.theme === b.theme && a.width === b.width && a.scenario === b.scenario && a.timeMs === b.timeMs && a.page === b.page;

const affectedOf = ({ measurement: { affected } }: Finding): number => (typeof affected === 'number' ? affected : 1);

/** Puts together what was seen in each context: one cause is told once, with its worst case. */
export function reportOf(checks: readonly Check[], plan: Plan): Report {
  const causes = new Map<string, Finding>();
  const byRule: Partial<Record<RuleId, Counts>> = {};
  const chances = new Map<string, number>();
  const pending: Pending[] = (plan.pending ?? []).map((p) => ({ ...p }));
  const metrics: Record<string, number> = {};
  for (const check of checks) {
    for (const [id, counts] of Object.entries(check.counts) as [RuleId, Counts][]) {
      const all = (byRule[id] ??= none());
      for (const kind of Object.keys(counts) as (keyof Counts)[]) all[kind] += counts[kind];
    }
    for (const p of check.pending) {
      const known = pending.find((q) => q.id === p.id && q.reason === p.reason);
      if (known) known.count += p.count;
      else pending.push({ ...p });
    }
    for (const [name, value] of Object.entries(check.metrics)) metrics[name] = Math.max(metrics[name] ?? -Infinity, value);
    for (const finding of check.findings) {
      const key = finding.context.page === undefined ? finding.key : `${finding.context.page}/${finding.key}`;
      chances.set(key, (chances.get(key) ?? 0) + (check.chances.get(finding) ?? 1));
      const known = causes.get(key);
      if (!known) {
        causes.set(key, { ...finding, key, occurrences: [] });
        continue;
      }
      const [worst, other] = isWorse(finding, known) ? [finding, known] : [known, finding];
      // Two lines of one text can fail in the same place: that is one cause in one context, not another occurrence.
      const occurrences = [...known.occurrences, other.context].filter((c, i, all) => !isSameContext(c, worst.context) && all.findIndex((o) => isSameContext(o, c)) === i);
      causes.set(key, { ...worst, key, occurrences });
    }
  }
  const findings = [...causes.values()].map((finding) => {
    const reason = plan.exceptions?.find((e) => covers(e, finding, plan.today))?.reason;
    const path = finding.paths[0];
    const source = path === undefined ? undefined : plan.locate?.(path);
    if (reason !== undefined) {
      const counts = (byRule[finding.id] ??= none());
      const seen = Math.min(counts.fail, chances.get(finding.key) ?? 0);
      counts.fail -= seen;
      counts.suppressed += seen;
    }
    return { ...finding, ...(source ? { source } : {}), ...(reason === undefined ? {} : { suppressed: { reason }, blocking: false }) };
  });
  findings.sort((a, b) => Number(b.blocking) - Number(a.blocking) || RANK[b.severity] - RANK[a.severity] || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const total = none();
  for (const counts of Object.values(byRule)) for (const kind of Object.keys(counts) as (keyof Counts)[]) total[kind] += counts[kind];
  const measured = total.pass + total.fail + total.suppressed;
  const active = findings.filter((f) => !f.suppressed);
  // Nobody can excuse a drawing that is broken.
  const valid = !plan.isBroken && !findings.some((f) => f.id === 'G01' && f.severity === 'critical');
  const complete = !plan.isBroken && !pending.some(({ id }) => !ruleInfo(id).isAdvice);
  const status = !valid || active.some((f) => f.blocking) ? 'fail' : complete ? 'pass' : 'incomplete';
  return {
    schema: SCHEMA,
    profile: plan.profile,
    revision: plan.revision,
    status,
    ok: status === 'pass',
    valid,
    complete,
    score: complete ? scoreOf(active.map((f) => ({ severity: f.severity, affected: affectedOf(f) }))) : null,
    scope: { rules: [...plan.rules], themes: [...plan.themes], widths: [...plan.widths], pages: plan.pages },
    coverage: { ...total, ratio: measured + total.unknown === 0 ? null : measured / (measured + total.unknown) },
    byRule,
    findings,
    pending,
    metrics,
  };
}

/* ---------- What was already there ---------- */

/** What a file had when its team began to look at it: it stays told, and only what is new or worse stops. */
export interface Baseline {
  schema: typeof SCHEMA;
  profile: Profile;
  findings: { key: string; value: number | null; operator: string }[];
}

export const baselineOf = (report: Report): Baseline => ({ schema: report.schema, profile: report.profile, findings: report.findings.map(({ key, measurement: { value, operator } }) => ({ key, value, operator })) });

/** The report without the blocks of what was there before and is not worse. `undefined` when the baseline is for other rules. */
export function againstBaseline(report: Report, baseline: Baseline): Report | undefined {
  if (baseline.schema !== report.schema || baseline.profile !== report.profile) return undefined;
  const known = new Map(baseline.findings.map((f) => [f.key, f]));
  const findings = report.findings.map((f) => {
    const old = known.get(f.key);
    const { value, operator } = f.measurement;
    // With another operator it is another measure: two heads that were near and now are one over the other.
    if (!old || !f.blocking || old.operator !== operator) return f;
    const isMore = value !== null && old.value !== null && (operator.startsWith('>') ? value < old.value - 1e-6 : value > old.value + 1e-6);
    return isMore ? f : { ...f, blocking: false, isKnown: true as const };
  });
  const status = !report.valid || findings.some((f) => f.blocking) ? 'fail' : report.complete ? 'pass' : 'incomplete';
  return { ...report, findings, status, ok: status === 'pass' };
}
