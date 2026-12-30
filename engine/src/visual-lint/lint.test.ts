import { describe, expect, it } from 'vitest';
import { parseOak } from '../dsl/index.js';
import { lint } from './lint.js';
import type { Report } from './types.js';

// A box that is always white, with the ink of each theme: the light one of the dark theme does not read on it.
const text = `flow
direction LR
a "Uno" [fill: #ffffff]
b "Dos" [fill: #ffffff]
a -> b
`;
const at = (report: Report, id: string) => report.findings.filter((f) => f.id === id);

describe('one cause in two themes', () => {
  it('is told once, by the rule that looks at both', async () => {
    const report = await lint(text, { themes: ['light', 'dark'], rules: ['C01', 'C04'] });
    expect(at(report, 'C04')).toHaveLength(1);
    expect(at(report, 'C04')[0]).toMatchObject({ severity: 'critical', context: { theme: 'dark' }, measurement: { theme: 'dark', other: 'light', affected: 2 } });
    expect(at(report, 'C01')).toEqual([]);
    expect(report.byRule.C01?.fail).toBe(0);
    expect(report.byRule.C04?.fail).toBe(2);
  });
  it('is one finding with all its widths', async () => {
    const [finding, ...rest] = at(await lint(text, { themes: ['light', 'dark'], widths: [400, 200], rules: ['C04'] }), 'C04');
    expect(rest).toEqual([]);
    expect([finding?.context.width, ...(finding?.occurrences.map((c) => c.width) ?? [])].sort()).toEqual([200, 400]);
  });
  it('stays in C01 when nobody asks for C04, or for one theme', async () => {
    expect(at(await lint(text, { themes: ['light', 'dark'], rules: ['C01'] }), 'C01')).toHaveLength(1);
    const dark = await lint(text, { themes: ['dark'], rules: ['C01', 'C04'] });
    expect(at(dark, 'C01')).toHaveLength(1);
    expect(dark.byRule.C04).toBeUndefined();
  });
});

describe('what moves', () => {
  const still = 'architecture right format 3\npacket dot [size: 10]\na "A"\nb "B"\na -> b\n';
  const moving = `${still}animate scene\n  step : "It goes"\n    send dot a -> b [over: 200ms]\n`;
  const pages = JSON.stringify({ type: 'pages', pages: [still, moving].map((text, i) => ({ id: `p${i}`, name: `P${i}`, diagram: parseOak(text).data })) });
  it('is told with the path of its page', async () => {
    const report = await lint(pages, { format: 'json', rules: ['M02'] });
    expect(report.valid).toBe(true);
    const packet = at(report, 'M02').find((f) => f.measurement.value === 200);
    expect(packet?.paths[0]).toEqual(['pages', 1, 'diagram', 'animate', 'steps', 0, 'actions', 0]);
    expect(report.byRule.M02?.na).toBe(1);
  });
  it('is looked at once at its own size, whatever the widths are', async () => {
    const [own, narrow] = await Promise.all([lint(moving, { rules: ['M02'] }), lint(moving, { rules: ['M02'], widths: [200, 100] })]);
    expect(at(own, 'M02').length).toBeGreaterThan(0);
    expect(at(narrow, 'M02')).toEqual(at(own, 'M02'));
  });
  it('looks only at the rounds that it is asked for', async () => expect(at(await lint(moving, { rules: ['M02'], scenarios: ['other'] }), 'M02')).toEqual([]));
});
