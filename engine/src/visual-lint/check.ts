import type { Box, Point } from '../render/geometry.js';
import { visualLintTexts } from '../i18n/visual-lint.js';
import type { Indexing } from './indexing.js';
import { LIMITS, blocks, ruleInfo, type Limits } from './policy.js';
import type { Confidence, Counts, Finding, Measurement, NodeItem, Pending, Profile, RouteItem, RuleId, Severity, Snapshot, Suggestion } from './types.js';

export type Texts = ReturnType<typeof visualLintTexts>;

export interface Fault {
  severity: Severity;
  /** The elements at fault, by id. */
  on: string[];
  /** Tells apart two faults of the same rule on the same elements. */
  anchor?: string;
  measurement: Measurement;
  at?: Point;
  box?: Box;
  line?: readonly Point[];
  confidence?: Confidence;
  say: (texts: Texts) => string;
  suggestions?: Omit<Suggestion, 'requiresRecheck'>[];
}

/** What a finding is called: its rule, its elements in any order, and what tells it apart. */
export const faultKey = (id: RuleId, on: readonly string[], anchor = ''): string => [id, [...on].sort().join('+'), anchor].filter(Boolean).join('|');

export const empty = (): Counts => ({ pass: 0, fail: 0, unknown: 0, suppressed: 0, na: 0 });

/** What the rules of one snapshot find and how much of it they looked at. */
export class Check {
  readonly findings: Finding[] = [];
  readonly counts: Partial<Record<RuleId, Counts>> = {};
  readonly pending: Pending[] = [];
  readonly metrics: Record<string, number> = {};
  /** How many of the counted chances each finding is. */
  readonly chances = new Map<Finding, number>();
  readonly limits: Limits;
  readonly texts = visualLintTexts();
  private readonly names = new Map<string, string>();
  private readonly paths = new Map<string, readonly (string | number)[]>();
  readonly nodes: ReadonlyMap<string, NodeItem>;
  readonly routes: ReadonlyMap<string, RouteItem>;
  private readonly worked = new Map<(check: Check) => unknown, unknown>();
  private current: RuleId = 'G01';

  constructor(
    readonly snapshot: Snapshot,
    readonly profile: Profile,
    readonly indexing: Indexing = {},
    limits: Partial<Limits> = {},
  ) {
    this.limits = { ...LIMITS[profile], ...limits };
    this.nodes = new Map(snapshot.nodes.map((n) => [n.id, n]));
    this.routes = new Map(snapshot.routes.map((r) => [r.id, r]));
    const twins = new Map<string, number>();
    for (const r of snapshot.routes) twins.set(`${r.from}>${r.to}`, (twins.get(`${r.from}>${r.to}`) ?? 0) + 1);
    for (const n of snapshot.nodes) this.know(n.id, n.name, n.path);
    for (const r of snapshot.routes) this.know(r.id, r.from === undefined ? r.id : `${r.from} -> ${r.to ?? '?'}${(twins.get(`${r.from}>${r.to}`) ?? 0) > 1 ? ` #${r.index}` : ''}`, r.path);
    for (const l of snapshot.labels) this.know(l.id, l.runs.map((run) => run.text).join(' '), l.path);
    if (snapshot.legend) this.know(snapshot.legend.id, this.texts.legend, undefined);
  }

  private know(id: string, name: string, path: readonly (string | number)[] | undefined): void {
    this.names.set(id, name);
    if (path) this.paths.set(id, path);
  }

  nameOf(id: string): string {
    return this.names.get(id) ?? id;
  }

  /** Pixels of the screen for a length of the drawing. */
  px(units: number): number {
    return units * this.snapshot.context.scale;
  }
  /** Units of the drawing for pixels of the screen. */
  units(px: number): number {
    return px / this.snapshot.context.scale;
  }

  run(id: RuleId, rule: (check: Check) => void): void {
    this.current = id;
    rule(this);
  }

  /** What a function says of this check, worked out once for all the rules that ask for it. Nobody may change it. */
  once<T>(work: (check: Check) => T): T {
    if (!this.worked.has(work)) this.worked.set(work, work(this));
    return this.worked.get(work) as T;
  }

  private count(kind: keyof Counts, by: number): void {
    const counts = (this.counts[this.current] ??= empty());
    counts[kind] += by;
  }

  /** `by` chances were measured and are right. */
  pass(by = 1): void {
    if (by > 0) this.count('pass', by);
  }

  na(): void {
    this.count('na', 1);
  }

  /** What could not be known, and what is missing to know it. */
  unknown(reason: string, by = 1): void {
    if (by <= 0) return;
    this.count('unknown', by);
    const known = this.pending.find((p) => p.id === this.current && p.reason === reason);
    if (known) known.count += by;
    else this.pending.push({ id: this.current, reason, count: by });
  }

  metric(name: string, value: number): void {
    this.metrics[name] = value;
  }

  /** `by`: how many of the chances that were counted are this fault. */
  fail({ severity, on, anchor = '', measurement, at, box, line, confidence, say, suggestions = [] }: Fault, by = 1): void {
    this.count('fail', by);
    const { context } = this.snapshot;
    const subject = [...new Set(on)].map((id) => this.nameOf(id));
    const finding: Finding = {
      key: faultKey(this.current, on, anchor),
      id: this.current,
      rule: ruleInfo(this.current).name,
      severity,
      blocking: blocks(this.current, severity, this.profile),
      subject,
      paths: [...new Set(on)].flatMap((id) => {
        const path = this.paths.get(id);
        return path ? [path] : [];
      }),
      context: { theme: context.theme, width: context.width ?? null, scenario: context.scenario ?? 'initial', timeMs: context.timeMs, ...(context.page === undefined ? {} : { page: context.page }) },
      measurement: finite(measurement),
      evidence: {
        confidence: confidence ?? 'verified',
        ...(at ? { point: [at.x, at.y] } : {}),
        ...(box ? { box: [box.x, box.y, box.width, box.height] } : {}),
        ...(line ? { line: line.map((p) => [p.x, p.y]) } : {}),
      },
      message: say(this.texts),
      suggestions: suggestions.map((s) => ({ ...s, requiresRecheck: true })),
      occurrences: [],
    };
    this.findings.push(finding);
    this.chances.set(finding, by);
  }
}

/** JSON has no infinity: what has no value is `null`. */
const finite = (m: Measurement): Measurement => Object.fromEntries(Object.entries(m).map(([key, value]) => [key, typeof value === 'number' && !Number.isFinite(value) ? null : value])) as Measurement;

export const pairsOf = (n: number): number => (n * (n - 1)) / 2;
/** Under a limit by more than the error of the numbers. */
export const isUnder = (value: number, limit: number): boolean => value < limit - 1e-6;
export const isOver = (value: number, limit: number): boolean => value > limit + 1e-6;
export const isSeen = (item: { opacity: number }): boolean => item.opacity > 0.01;
