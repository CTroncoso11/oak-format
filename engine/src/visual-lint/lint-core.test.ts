import { describe, expect, it } from 'vitest';
import { lint, revisionOf } from './lint.js';
import type { RuleId } from './types.js';

const GOOD = 'flow right\n\na "Uno"\nb "Dos"\n\na -> b : va\n';
const GEOMETRY: RuleId[] = ['G01', 'G02', 'G03', 'G04', 'G05', 'G06', 'R01', 'R02', 'R03'];
// Two boxes that a person put one over the other.
const OVER = 'flow right\n\na "Uno 🎉 acción"\nb "Dos"\n\npositions\n  a 0, 0 locked\n  b 20, 10 locked\n';

describe('lint', () => {
  it('passes a good file', async () => {
    const report = await lint(GOOD, { rules: GEOMETRY });
    expect(report).toMatchObject({ schema: 'oak-visual/1', status: 'pass', ok: true, valid: true, complete: true, score: 100, findings: [], scope: { pages: 1, themes: ['light'], widths: [null], rules: GEOMETRY } });
    expect(report.revision).toBe(revisionOf(GOOD));
  });

  it('gives the same report twice', async () => {
    expect(JSON.stringify(await lint(OVER))).toBe(JSON.stringify(await lint(OVER)));
  });

  it('says where the file says it', async () => {
    const { findings } = await lint(OVER, { rules: ['G02'], uri: 'x.oak' });
    expect(findings).toMatchObject([{ id: 'G02', source: { uri: 'x.oak', line: 3, col: 1 } }]);
    const { from, to } = findings[0]?.source as { from: number; to: number };
    expect(OVER.slice(from, to).startsWith('a')).toBe(true);
  });

  it('counts the places in the text as it is: with a BOM, with CRLF and with an emoji', async () => {
    for (const text of [`\uFEFF${OVER}`, OVER.replaceAll('\n', '\r\n'), `\uFEFF# 🎉🎉\r\n${OVER.replaceAll('\n', '\r\n')}`]) {
      const { source } = (await lint(text, { rules: ['G02'] })).findings[0] ?? {};
      expect(source, JSON.stringify(text)).toBeDefined();
      expect(text.slice(source?.from, source?.to).startsWith('a'), JSON.stringify(text.slice(source?.from, source?.to))).toBe(true);
      expect(text.slice(0, source?.from).split('\n').length).toBe(source?.line);
    }
  });

  it('is incomplete for a file with a mistake that can be drawn in part', async () => {
    const report = await lint(`${GOOD}b -> nadie : x\n`, { rules: GEOMETRY });
    expect(report).toMatchObject({ ok: false, complete: false, score: null });
    expect(report.status).not.toBe('pass');
    expect(report.pending.length).toBeGreaterThan(0);
  });

  it('throws nothing for a text that is not a diagram', async () => {
    for (const text of ['', '\uFEFF', 'esto no es nada {{{', '{"type":']) expect((await lint(text)).ok, JSON.stringify(text)).toBe(false);
  });

  it('looks at each theme and width, and tells one cause once', async () => {
    const report = await lint(OVER, { rules: ['G02'], themes: ['light', 'dark'], widths: [900, 100] });
    expect(report.scope).toMatchObject({ themes: ['light', 'dark'], widths: [900, 100] });
    expect(report.findings).toHaveLength(1);
    expect(report.findings[0]?.occurrences.length).toBeGreaterThan(0);
  });

  it('takes an exception', async () => {
    const subject = (await lint(OVER, { rules: ['G02'] })).findings[0]?.subject ?? [];
    const exceptions = [{ rule: 'G02' as const, subject, reason: 'juntos' }];
    expect(await lint(OVER, { rules: ['G02'], exceptions })).toMatchObject({ status: 'pass', findings: [{ suppressed: { reason: 'juntos' } }] });
  });

  it('tells the page of a file with several', async () => {
    const text = `pages "Dos" [format: 3]\n\npage uno "Uno"\n${GOOD.replace(/^(?=.)/gm, '  ')}\npage dos "Dos"\n${OVER.replace(/^(?=.)/gm, '  ')}`;
    const report = await lint(text, { rules: ['G02'] });
    expect(report.scope.pages).toBe(2);
    expect(report.findings).toHaveLength(1);
    expect(report.findings[0]?.paths[0]?.slice(0, 2)).toEqual(['pages', 1]);
    expect(report.findings[0]?.source?.line).toBeGreaterThan(text.split('\n').findIndex((line) => line.startsWith('page dos')));
  });

  it('reads JSON too', async () => {
    const text = JSON.stringify({ type: 'flow', nodes: [{ id: 'a', label: 'Uno' }, { id: 'b', label: 'Dos' }], edges: [], positions: { a: { x: 0, y: 0, locked: true }, b: { x: 20, y: 10, locked: true } } }, null, 2);
    const { findings } = await lint(text, { rules: ['G02'], format: 'json' });
    expect(findings).toHaveLength(1);
    expect(text.slice(findings[0]?.source?.from)).toMatch(/^\{\s*"id": "a"/);
  });
});
