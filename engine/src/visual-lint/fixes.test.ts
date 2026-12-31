import { describe, expect, it, vi } from 'vitest';
import { parseOak, toOak } from '../dsl/index.js';
import { applyPatch, fixDiagram, StalePatchError } from './fixes.js';
import { lint } from './lint.js';
import type { RuleId } from './types.js';

const LINES: readonly RuleId[] = ['G02', 'G03', 'G04', 'R02', 'R03', 'R04', 'R05', 'R07', 'R08', 'R09', 'R11'];
/** A line drawn by hand through the box in the middle. */
const THROUGH = `flow right
# the boss drew this one
a "A" @ 0,0
b "B" @ 300,0
c "C" @ 600,0

a -> c : va [via: [200 30, 500 30]] # by hand
a -> b
`;

describe('fixDiagram', () => {
  it('leaves alone what a person placed, and says why', async () => {
    const out = await fixDiagram(THROUGH, { rules: LINES, findings: (await lint(THROUGH, { rules: LINES })).findings.filter((f) => f.id === 'G03').map((f) => f.key) });
    expect(out.before.findings.some((f) => f.id === 'G03')).toBe(true);
    expect(out.patch).toBeUndefined();
    expect(out.text).toBe(THROUGH);
    expect(out.left).toEqual([{ key: expect.any(String), reason: 'manual' }]);
  });

  it('lays a manual line again with permission, and changes only its line', async () => {
    const out = await fixDiagram(THROUGH, { rules: LINES, preserveManualRoutes: false });
    expect(out.after.findings.filter((f) => f.id === 'G03')).toEqual([]);
    expect(out.patch?.revision).toBe(out.revision);
    expect(applyPatch(THROUGH, out.patch ?? { id: '', revision: '', edits: [], findings: [] })).toBe(out.text);
    const [before, after] = [THROUGH.split('\n'), out.text.split('\n')];
    expect(after.filter((line, i) => line !== before[i]).every((line) => line.startsWith('a -> '))).toBe(true);
    expect(out.text).toContain('# by hand');
    expect(out.text).toContain('# the boss drew this one');
    expect(out.changed).toContain('a -> c');
  });

  it('has nothing to do the second time', async () => {
    const once = await fixDiagram(THROUGH, { rules: LINES, preserveManualRoutes: false });
    const twice = await fixDiagram(once.text, { rules: LINES, preserveManualRoutes: false });
    expect(twice.text).toBe(once.text);
    expect(twice.patch).toBeUndefined();
  });

  it('moves apart two pieces placed one over the other, and nothing else changes', async () => {
    const text = 'flow right\na "A" @ 0,0\nb "B" @ 100,20\nc "C" @ 400,0\n\na -> c\n';
    const out = await fixDiagram(text, { rules: ['G02'] });
    expect(out.after.findings).toEqual([]);
    const [was, is] = [parseOak(text).data, parseOak(out.text).data].map((data) => ({ ...(data as Record<string, unknown>), positions: null }));
    expect(is).toEqual(was);
  });

  it('puts right a colour that cannot be read', async () => {
    const text = 'flow right format 5\na "Uno" [fill: "#ffffff", textColor: "#cccccc"]\nb "Dos"\na -> b\n';
    const out = await fixDiagram(text, { rules: ['C01'] });
    expect(out.before.findings.map((f) => f.id)).toContain('C01');
    expect(out.after.findings).toEqual([]);
    expect(out.text).not.toContain('#cccccc');
  });

  it('does the same in JSON', async () => {
    const text = `${JSON.stringify(parseOak(THROUGH).data, null, 2)}\n`;
    const out = await fixDiagram(text, { rules: LINES, preserveManualRoutes: false, format: 'json' });
    expect(out.after.findings.filter((f) => f.id === 'G03')).toEqual([]);
    const oak = await fixDiagram(THROUGH, { rules: LINES, preserveManualRoutes: false });
    expect(toOak(JSON.parse(out.text))).toBe(toOak(parseOak(oak.text).data));
  });

  it('stops at its limit and gives what it has', async () => {
    const out = await fixDiagram(THROUGH, { rules: LINES, preserveManualRoutes: false, maxCandidates: 0 });
    expect(out.patch).toBeUndefined();
    expect(out.left.map((l) => l.reason)).toContain('budget');
  });

  describe('with a limit of time', () => {
    /** Two pairs of boxes, one over the other: each pair is put right by itself. */
    const TWO = 'flow right\na "A" @ 0,0\nb "B" @ 100,20\nc "C" @ 0,400\nd "D" @ 100,420\n\na -> b\nc -> d\n';
    /** A clock that goes forward one millisecond each time that somebody looks at it. */
    const clock = () => {
      let at = 0;
      return vi.fn(() => at++);
    };

    it('gives the best that it had, and says what it did not have time for', async () => {
      const whole = await fixDiagram(TWO, { rules: ['G02'] });
      expect(whole.before.findings).toHaveLength(2);
      expect(whole.after.findings).toEqual([]);
      const out = await fixDiagram(TWO, { rules: ['G02'], limitMs: 7, now: clock() });
      expect(out.after.findings).toHaveLength(1);
      expect(out.patch?.findings).toHaveLength(1);
      expect(out.patch && applyPatch(TWO, out.patch)).toBe(out.text);
      expect(out.left).toEqual([{ key: out.after.findings[0]?.key, reason: 'time' }]);
    });

    it('proposes nothing when the time is over before it starts', async () => {
      const out = await fixDiagram(TWO, { rules: ['G02'], limitMs: 1, now: clock() });
      expect(out.patch).toBeUndefined();
      expect(out.text).toBe(TWO);
      expect(out.left.map(({ reason }) => reason)).toEqual(['time', 'time']);
    });

    it('is the same fix when there is time for all, and without a limit nobody looks at the clock', async () => {
      const now = clock();
      const free = await fixDiagram(TWO, { rules: ['G02'], now });
      expect(now).not.toHaveBeenCalled();
      expect(await fixDiagram(TWO, { rules: ['G02'], limitMs: 1000, now })).toEqual(free);
    });

    it('gives each finding its turn: one without a way out does not take the time of the next one', async () => {
      // Two lines that cross whatever side they use, and then a pair that is easy.
      const text = 'flow right\na "A"\nb "B"\nc "C"\nd "D"\ne "E"\nf "F"\ng "G"\np "P" @ 0,2000\nq "Q" @ 100,2020\na -> b\nb -> c\nb -> d\nc -> e : uno\nc -> f\nc -> g : dos\ng -> a\ne -> g : tres\na -> f\ng -> d\ne -> c\nc -> b\nf -> c : cuatro\n';
      const rules = ['G02', 'R02'] as const;
      const report = await lint(text, { rules });
      const first = { ...report, findings: [...report.findings].reverse() };
      expect(first.findings.map(({ id }) => id)).toEqual(['R02', 'G02']);
      const out = await fixDiagram(text, { rules, first, limitMs: 20, now: clock() });
      expect(out.left).toEqual([{ key: first.findings[0]?.key, reason: 'time' }]);
    });
  });

  it('starts from the report that it is given, only when it is of this text', async () => {
    const options = { rules: LINES, preserveManualRoutes: false };
    const first = await lint(THROUGH, { rules: LINES });
    const out = await fixDiagram(THROUGH, { ...options, first });
    expect(out.before).toBe(first);
    expect(out).toEqual(await fixDiagram(THROUGH, options));
    const other = await fixDiagram(`${THROUGH}# more\n`, { ...options, first });
    expect(other.before).not.toBe(first);
    expect(other.before.revision).toBe(other.revision);
  });

  it('does nothing to a file with mistakes', async () => {
    const text = 'flow right\na "A"\na -> nobody\n';
    expect(await fixDiagram(text)).toMatchObject({ text, changed: [] });
  });
});

describe('the text of a fix', () => {
  const G03 = { rules: ['G03'] as const, preserveManualRoutes: false };
  const isSame = (a: string, b: string): boolean => a.split('\n').filter((line) => !line.includes('->')).join('\n') === b.split('\n').filter((line) => !line.includes('->')).join('\n');

  it('keeps the other connections of a chain', async () => {
    const text = 'flow right format 4\na "A" @ 0,0\nb "B" @ 300,0\nc "C" @ 600,0\nd "D" @ 600,200\n\na -> c -> d : va [via: [200 30, 500 30]]\n';
    const out = await fixDiagram(text, G03);
    expect(out.before.findings).not.toEqual([]);
    expect(out.after.findings).toEqual([]);
    expect(isSame(text, out.text)).toBe(true);
    const edges = (parseOak(out.text).data as { edges: { from: string; to: string; label: string }[] }).edges;
    expect(edges.map(({ from, to, label }) => [from, to, label])).toEqual([['a', 'c', 'va'], ['c', 'd', 'va']]);
  });

  it('keeps the attributes in the order and the words of their author', async () => {
    const text = 'flow right format 5\na "Uno" [ textColor: "#cccccc",  fill: "#ffffff", radius: 4 ] # mine\nb "Dos"\na -> b\n';
    const out = await fixDiagram(text, { rules: ['C01'] });
    expect(out.after.findings).toEqual([]);
    expect(out.text).toMatch(/^a "Uno" \[ textColor: "#[\da-f]{6}", fill: "#ffffff", radius: 4 ?\] # mine$/m);
  });

  it('changes only its page, in a text with a mark at its start and lines of Windows', async () => {
    const body = THROUGH.split('\n').slice(1).map((line) => (line === '' ? line : `  ${line}`)).join('\n');
    const text = `\uFEFF${`pages "Todo"\n\npage one "Uno"\n  flow right\n  x "X"\n  y "Y"\n  x -> y\n\npage two "Dos"\n  flow right\n${body}`.replaceAll('\n', '\r\n')}`;
    const out = await fixDiagram(text, G03);
    expect(out.before.findings).not.toEqual([]);
    expect(out.after.findings).toEqual([]);
    expect(out.patch && applyPatch(text, out.patch)).toBe(out.text);
    expect(isSame(text, out.text)).toBe(true);
    expect(out.text.startsWith('\uFEFF')).toBe(true);
    expect(out.text.replaceAll('\r\n', '')).not.toContain('\n');
  });
});

describe('applyPatch', () => {
  it('refuses a text that changed', async () => {
    const { patch } = await fixDiagram(THROUGH, { rules: LINES, preserveManualRoutes: false });
    expect(patch).toBeDefined();
    if (patch) expect(() => applyPatch(`${THROUGH}\n`, patch)).toThrow(StalePatchError);
  });
});
