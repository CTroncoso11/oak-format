import { describe, expect, it } from 'vitest';
import { Check } from './check.js';
import { blocks, scoreOf } from './policy.js';
import { againstBaseline, baselineOf, reportOf, type Plan } from './report.js';
import { node, route, scene } from './testing.js';
import type { Exception, Report, RuleId, Severity, Snapshot } from './types.js';

const plan: Plan = { profile: 'standard', revision: 'r1', rules: ['G02'], themes: ['light'], widths: [null], pages: 1 };

interface Told {
  id?: RuleId;
  severity?: Severity;
  value?: number | null;
  threshold?: number | null;
  operator?: '>=' | '<=';
  on?: string[];
  affected?: number;
  anchor?: string;
}

const base = scene({ nodes: ['a', 'b', 'c', 'd'].map((name, i) => node(name, [i * 100, 0, 50, 50], { path: ['nodes', i] })) });

const checkOf = (told: Told[], { snapshot = base, profile = 'standard' as const, passes = 0, unknown }: { snapshot?: Snapshot; profile?: 'standard' | 'strict'; passes?: number; unknown?: RuleId } = {}): Check => {
  const check = new Check(snapshot, profile);
  for (const { id = 'G02', severity = 'critical', value = 5, threshold = 0, operator = '<=', on = ['node:a', 'node:b'], affected, anchor } of told) {
    check.run(id, () => check.fail({ severity, on, ...(anchor === undefined ? {} : { anchor }), measurement: { value, unit: 'px', operator, threshold, ...(affected === undefined ? {} : { affected }) }, say: () => 'x' }));
  }
  if (passes) check.run('G02', () => check.pass(passes));
  if (unknown) check.run(unknown, () => check.unknown('something is missing'));
  return check;
};

const inWidth = (width: number): Snapshot => ({ ...base, context: { ...base.context, width } });

describe('the state of a report', () => {
  it('passes, fails or stays incomplete', () => {
    expect(reportOf([checkOf([], { passes: 3 })], plan)).toMatchObject({ status: 'pass', ok: true, valid: true, complete: true, score: 100, coverage: { pass: 3, ratio: 1 } });
    expect(reportOf([checkOf([{}])], plan)).toMatchObject({ status: 'fail', ok: false, valid: true, score: 80 });
    expect(reportOf([checkOf([], { passes: 1, unknown: 'G04' })], plan)).toMatchObject({ status: 'incomplete', ok: false, complete: false, score: null, coverage: { ratio: 0.5 } });
    // What failed is a fact, even if another rule waits.
    expect(reportOf([checkOf([{}], { unknown: 'G04' })], plan)).toMatchObject({ status: 'fail', complete: false, score: null });
  });

  it('does not wait for a rule that only gives advice', () => {
    expect(reportOf([checkOf([], { unknown: 'P01' })], plan)).toMatchObject({ status: 'pass', complete: true });
  });

  it('says that a file that cannot be drawn is not valid', () => {
    expect(reportOf([], { ...plan, isBroken: true })).toMatchObject({ status: 'fail', valid: false, complete: false, score: null, coverage: { ratio: null } });
    expect(reportOf([checkOf([{ id: 'G01', value: null, threshold: null }])], plan).valid).toBe(false);
  });

  it('does not change the list of what was missing before', () => {
    const pending = [{ id: 'G04' as const, reason: 'something is missing', count: 1 }];
    expect(reportOf([checkOf([], { unknown: 'G04' })], { ...plan, pending }).pending[0]?.count).toBe(2);
    expect(pending[0]?.count).toBe(1);
  });
});

describe('the score', () => {
  it('is the one of the example of the design', () => {
    const causes: { severity: Severity; affected: number }[] = [{ severity: 'critical', affected: 1 }, { severity: 'high', affected: 1 }, { severity: 'high', affected: 1 }, { severity: 'medium', affected: 4 }];
    expect(scoreOf(causes)).toBe(59.5);
    const report = reportOf([checkOf([{ id: 'C01' }, { id: 'R02', severity: 'high' }, { id: 'R02', severity: 'high', on: ['node:c', 'node:d'] }, { id: 'P01', severity: 'medium', affected: 4 }])], plan);
    expect(report.score).toBe(59.5);
    expect(report.status).toBe('fail');
  });

  it('never goes under zero, and the information costs nothing', () => {
    expect(scoreOf(Array.from({ length: 9 }, () => ({ severity: 'critical' as const, affected: 1000 })))).toBe(0);
    expect(scoreOf([{ severity: 'info', affected: 50 }])).toBe(100);
    expect(scoreOf([{ severity: 'critical', affected: 16 }])).toBe(60);
    expect(scoreOf([{ severity: 'critical', affected: 1000 }])).toBe(60);
  });

  it('stops by profile', () => {
    expect((['draft', 'standard', 'presentation', 'strict'] as const).map((p) => blocks('G02', 'critical', p))).toEqual([false, true, true, true]);
    expect((['draft', 'standard', 'presentation', 'strict'] as const).map((p) => blocks('R02', 'high', p))).toEqual([false, false, true, true]);
    expect((['draft', 'standard', 'presentation', 'strict'] as const).map((p) => blocks('G01', 'critical', p))).toEqual([true, true, true, true]);
    expect(blocks('P01', 'medium', 'strict')).toBe(false);
  });
});

describe('the contexts of one cause', () => {
  it('tells the worst one and keeps the others', () => {
    const { findings } = reportOf([checkOf([{ value: 5 }], { snapshot: inWidth(900) }), checkOf([{ value: 9 }], { snapshot: inWidth(400) }), checkOf([{ value: 7 }], { snapshot: inWidth(700) })], plan);
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ measurement: { value: 9 }, context: { width: 400 } });
    expect(findings[0]?.occurrences.map((o) => o.width)).toEqual([900, 700]);
  });

  it('puts how serious it is before the number', () => {
    const { findings } = reportOf([checkOf([{ severity: 'medium', value: 50 }], { snapshot: inWidth(900) }), checkOf([{ value: 1 }], { snapshot: inWidth(400) })], plan);
    expect(findings[0]?.severity).toBe('critical');
  });

  it('does not call another occurrence what fails twice in the same place', () => {
    const { findings, byRule } = reportOf([checkOf([{ value: 5 }, { value: 9 }])], plan);
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ measurement: { value: 9 }, occurrences: [] });
    expect(byRule.G02?.fail).toBe(2);
  });

  it('gives the same list for any order of the rules', () => {
    const told: Told[] = [{ id: 'R02', severity: 'high' }, { id: 'G02' }, { id: 'G02', on: ['node:c', 'node:d'] }, { id: 'P01', severity: 'info' }];
    const keys = (list: Told[]): string[] => reportOf([checkOf(list)], plan).findings.map((f) => f.key);
    expect(keys([...told].reverse())).toEqual(keys(told));
    expect(keys(told)).toEqual(['G02|node:a+node:b', 'G02|node:c+node:d', 'R02|node:a+node:b', 'P01|node:a+node:b']);
  });
});

describe('the exceptions', () => {
  const excuse: Exception = { rule: 'G02', subject: ['b', 'a'], reason: 'they are one card', until: '2027-01-31' };
  const run = (told: Told[], today?: string, exceptions = [excuse]): Report => reportOf([checkOf(told, { passes: 1 })], { ...plan, exceptions, ...(today === undefined ? {} : { today }) });

  it('covers its rule and its elements, in any order, and stays told', () => {
    expect(run([{}], '2027-01-31')).toMatchObject({ status: 'pass', score: 100, findings: [{ blocking: false, suppressed: { reason: excuse.reason }, measurement: { value: 5 } }], coverage: { pass: 1, fail: 0, suppressed: 1, ratio: 1 } });
  });

  it('ends with its day', () => {
    expect(run([{}], '2027-02-01').status).toBe('fail');
    expect(run([{}]).status).toBe('pass');
  });

  it('covers nothing else', () => {
    expect(run([{ on: ['node:a', 'node:c'] }]).status).toBe('fail');
    expect(run([{ on: ['node:a', 'node:b', 'node:c'] }]).status).toBe('fail');
    expect(run([{ id: 'G03' }]).status).toBe('fail');
  });

  it('does not make a broken drawing a good one', () => {
    expect(run([{ id: 'G01', value: null, threshold: null }], undefined, [{ ...excuse, rule: 'G01' }])).toMatchObject({ valid: false, status: 'fail' });
  });

  it('takes from the failures only the ones it covers', () => {
    // Two crossings of one pair are one chance that failed; the other pair is not excused.
    const check = new Check(base, 'standard');
    check.run('R02', () => {
      const fault = (on: string[], anchor: string): Parameters<Check['fail']>[0] => ({ severity: 'high', on, anchor, measurement: { value: 2, unit: 'count', operator: '=', threshold: 0 }, say: () => 'x' });
      check.fail(fault(['node:a', 'node:b'], '0'), 1);
      check.fail(fault(['node:a', 'node:b'], '1'), 0);
      check.fail(fault(['node:c', 'node:d'], ''), 1);
    });
    expect(reportOf([check], { ...plan, exceptions: [{ rule: 'R02', subject: ['a', 'b'], reason: 'known' }] }).byRule.R02).toMatchObject({ fail: 1, suppressed: 1 });
  });
});

describe('the baseline', () => {
  const report = (told: Told[]): Report => reportOf([checkOf(told)], plan);
  const against = (now: Told[], old: Told[]): Report | undefined => againstBaseline(report(now), baselineOf(report(old)));

  it('lets pass what was there and is not worse', () => {
    expect(against([{ value: 5 }], [{ value: 5 }])).toMatchObject({ status: 'pass', findings: [{ isKnown: true, blocking: false }] });
    expect(against([{ value: 3 }], [{ value: 5 }])?.status).toBe('pass');
  });

  it('stops what is new or worse, in the sense of its operator', () => {
    expect(against([{ value: 6 }], [{ value: 5 }])?.status).toBe('fail');
    expect(against([{ value: 5 }, { on: ['node:c', 'node:d'] }], [{ value: 5 }])?.status).toBe('fail');
    expect(against([{ value: 1, operator: '>=' }], [{ value: 2, operator: '>=' }])?.status).toBe('fail');
    expect(against([{ value: 3, operator: '>=' }], [{ value: 2, operator: '>=' }])?.status).toBe('pass');
  });

  it('does not compare two measures of different things', () => {
    expect(against([{ value: 0.6 }], [{ value: 1.9, operator: '>=', severity: 'medium' }])?.status).toBe('fail');
  });

  it('is only for its own profile', () => {
    expect(againstBaseline(report([{}]), { ...baselineOf(report([{}])), profile: 'strict' })).toBeUndefined();
  });
});

describe('the JSON', () => {
  it('has no number that JSON does not know, and names each element', () => {
    const check = checkOf([{ value: Infinity, threshold: NaN }, { on: ['edge:0'], id: 'R01' }], { snapshot: { ...base, routes: [route(0, 'a>b', [[50, 25], [100, 25]], { path: ['edges', 0] })] } });
    const report = reportOf([check], { ...plan, locate: (path) => ({ from: 0, to: 1, line: Number(path[1]) + 1, col: 1, endCol: 2 }) });
    expect(JSON.parse(JSON.stringify(report))).toEqual(report);
    expect(report.findings.find((f) => f.id === 'G02')).toMatchObject({ subject: ['a', 'b'], measurement: { value: null, threshold: null }, source: { line: 1 }, paths: [['nodes', 0], ['nodes', 1]] });
    expect(report.findings.find((f) => f.id === 'R01')?.subject).toEqual(['a -> b']);
  });
});
