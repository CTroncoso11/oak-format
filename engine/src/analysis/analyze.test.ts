import { afterEach, describe, expect, it } from 'vitest';
import { langFrom } from '../i18n/lang.js';
import { canRead } from '../read-diagram.js';
import { applyFix } from '../test-utils/apply-fix.js';
import { expectBestTime } from '../test-utils/best-time.js';
import { HOSTILE_TEXTS, ODD_TEXTS, PROTOTYPE_NAMES } from '../test-utils/hostile.js';
import { analyze } from './analyze.js';
import type { Analysis } from './types.js';

const SMALL = `architecture right format 3
title "Pedidos: «hoy»"
theme night

color marca "#C2410C"
style .critico [fill: marca, weight: thick]
motion latido 600ms
  at 50% [scale: 1.1]

zone core "Núcleo"
  api "API" [tech: nestjs, class: critico]
  db "Datos" [tech: postgres]

api -> db : "lee" [motion: dashes]
packet pedido "Pedido"

animate scene
  step : "Primero"
    send pedido api -> db [over: 1200ms]
      play latido on db
`;

/** What is true of the analysis of any text: whole places, whole edits, and a part that reads. */
function expectSound(text: string, analysis: Analysis): void {
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
  for (const problem of analysis.problems) {
    expect(problem.message).not.toBe('');
    expect(problem.line).toBeGreaterThanOrEqual(1);
    expect(problem.line).toBeLessThanOrEqual(lines.length);
    expect(problem.col).toBeGreaterThanOrEqual(1);
    expect(problem.endCol).toBeGreaterThan(problem.col);
    for (const { from, to } of problem.fixes.flatMap(({ edits }) => edits)) {
      expect(from).toBeGreaterThanOrEqual(0);
      expect(to).toBeGreaterThanOrEqual(from);
      expect(to).toBeLessThanOrEqual(text.length);
    }
  }
  if (analysis.drawable !== undefined) expect(canRead(analysis.drawable)).toBe(true);
}

const rows = (count: number, line: (at: number) => string): string => `architecture right format 3\n${Array.from({ length: count }, (_, at) => line(at)).join('\n')}\n`;

function timeOf(text: string): () => number {
  return () => {
    const start = performance.now();
    analyze(text);
    return performance.now() - start;
  };
}

afterEach(() => langFrom(() => 'es'));

describe('the analysis of a text', () => {
  it('has no problems and gives the whole drawing when all is right', () => {
    const { problems, drawable } = analyze(SMALL);
    expect(problems).toEqual([]);
    expect(drawable).toMatchObject({ type: 'architecture', title: 'Pedidos: «hoy»' });
  });

  it('is sound at each letter while a person writes the file', () => {
    for (let end = 0; end <= SMALL.length; end++) {
      const text = SMALL.slice(0, end);
      expectSound(text, analyze(text));
    }
  });

  it('is sound when a piece in the middle is missing', () => {
    for (let at = 0; at < SMALL.length; at += 3) {
      const text = SMALL.slice(0, at) + SMALL.slice(at + 7);
      expectSound(text, analyze(text));
    }
  });

  it('never throws with odd texts', () => {
    for (const odd of [...HOSTILE_TEXTS, ...ODD_TEXTS, ...PROTOTYPE_NAMES]) {
      for (const text of [odd, `flow right\n${odd}`, `flow right format 3\na "A" [fill: ${odd}]\n${odd} -> a`, `flow right format 3\nclass ${odd} [fill: red]\n${odd} "A" [class: ${odd}]`]) {
        expectSound(text, analyze(text));
      }
      expect(() => analyze(odd, 'json')).not.toThrow();
      expect(() => analyze(JSON.stringify({ type: 'flow', nodes: [{ id: odd, label: odd }], [odd]: odd }), 'json')).not.toThrow();
    }
  });

  it('never throws with a very deep or a very long text', () => {
    const texts = ['['.repeat(100_000), '{'.repeat(100_000), `mindmap\n${Array.from({ length: 3000 }, (_, at) => `${'  '.repeat(at)}n${at}`).join('\n')}`, rows(4000, () => 'a "'), ' '.repeat(500_000)];
    for (const text of texts) {
      expect(analyze(text).problems.length).toBeGreaterThan(0);
      expect(analyze(text, 'json').problems.length).toBeGreaterThan(0);
    }
  });

  it('counts the mark at the start of a file and the ends of line of Windows', () => {
    const text = `\uFEFF${SMALL.replace('critico]', 'critco]').replaceAll('\n', '\r\n')}`;
    const { problems } = analyze(text);
    expect(problems).toHaveLength(1);
    const [fix] = problems[0]?.fixes ?? [];
    if (!fix) throw new Error('no fix');
    expect(applyFix(text, fix)).toBe(`\uFEFF${SMALL.replaceAll('\n', '\r\n')}`);
  });

  it('reads JSON too', () => {
    const text = '{\n  "format": 3,\n  "type": "architecture",\n  "nodes": [{ "id": "api", "label": "API", "tech": "raect" }],\n  "edges": []\n}';
    const { problems } = analyze(text, 'json');
    expect(problems.map(({ line, col, endCol }) => text.split('\n')[line - 1]?.slice(col - 1, endCol - 1))).toEqual(['"raect"']);
    const [fix] = problems[0]?.fixes ?? [];
    if (!fix) throw new Error('no fix');
    expect(analyze(applyFix(text, fix), 'json').problems).toEqual([]);
    for (const wrong of ['', '{', 'null', '[1]', '7', '{"type": 1}', '{"type": "flow", "nodes": 3}']) expect(analyze(wrong, 'json').problems.length, wrong).toBeGreaterThan(0);
  });

  it('speaks the language of the person', () => {
    const text = SMALL.replace('nestjs', 'nestsj');
    const spanish = analyze(text).problems[0]?.message;
    langFrom(() => 'en');
    expect(analyze(text).problems[0]?.message).not.toBe(spanish);
  });

  it('is quick enough to run at each letter', () => {
    expectBestTime(3, timeOf(SMALL.replace('api ->', `${Array.from({ length: 18 }, (_, at) => `n${at} "N"`).join('\n')}\napi ->`)), 200);
    // Alone it takes under 40 ms; the rest is for a machine that also runs the other suites.
    expectBestTime(100, timeOf(rows(2000, (at) => (at % 2 === 0 ? `n${at} "Uno ${at}" [tech: react]` : `n${at - 1} -> n${Math.max(0, at - 3)} : "va"`))));
  });
});
