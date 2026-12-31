import { describe, expect, it } from 'vitest';
import { parseOak } from '../dsl/index.js';
import { readDiagram } from '../read-diagram.js';
import { renderDiagram, withoutEditor } from '../render/index.js';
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

describe('a drawing that is already made', () => {
  const FLOW = 'flow right\na "One"\nb "Two"\na -> b\n';
  const GANTT = JSON.stringify({ type: 'gantt', sections: [{ title: 'Work', tasks: [{ id: 'one', name: 'One', start: '2026-01-01', duration: '5d' }] }] });
  const NOTHING = { svg: '<svg xmlns="http://www.w3.org/2000/svg" data-oak="flow" viewBox="0 0 10 10" width="10" height="10"></svg>', width: 10, height: 10, legend: '' };
  const drawnFor = (source: string, editor: boolean) => renderDiagram(readDiagram(source.startsWith('{') ? JSON.parse(source) : parseOak(source).data).spec, { editor });

  it('gives the same report, also when the one of the editor is given without what is only for it', async () => {
    // The caret that folds the section is only for the editor.
    expect((await drawnFor(GANTT, true)).svg).toContain('g-fold');
    for (const source of [FLOW, GANTT]) {
      const format = source.startsWith('{') ? 'json' : 'oak';
      const report = await lint(source, { format });
      expect(withoutEditor(await drawnFor(source, true))).toEqual(await drawnFor(source, false));
      expect(await lint(source, { format, drawn: { text: source, rendered: withoutEditor(await drawnFor(source, true)) } })).toEqual(report);
    }
  });

  it('is used only for its text, its page and the options of the review', async () => {
    const report = await lint(FLOW);
    const withDrawn = (more: object) => lint(FLOW, { drawn: { text: FLOW, rendered: NOTHING, ...more } });
    // An empty drawing gives another report: that is how it shows that it was used.
    expect(await withDrawn({})).not.toEqual(report);
    for (const other of [{ text: `${FLOW}\n` }, { page: 'p' }, { options: { editor: true } }]) expect(await withDrawn(other)).toEqual(report);
  });

  it('serves the page that it is of, and no other', async () => {
    const diagram = { type: 'flow', nodes: [{ id: 'a', label: 'One' }, { id: 'b', label: 'Two' }], edges: [{ from: 'a', to: 'b' }] };
    const file = JSON.stringify({ type: 'pages', pages: [{ id: 'p', name: 'P', diagram }, { id: 'q', name: 'Q', diagram }] });
    const [p, q] = [await lint(file, { format: 'json', page: 'p' }), await lint(file, { format: 'json', page: 'q' })];
    const drawn = { text: file, page: 'p', rendered: NOTHING };
    expect(await lint(file, { format: 'json', page: 'p', drawn })).not.toEqual(p);
    expect(await lint(file, { format: 'json', page: 'q', drawn })).toEqual(q);
  });
});
