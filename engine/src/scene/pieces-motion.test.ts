import { describe, expect, it } from 'vitest';
import { parseOak } from '../dsl/index.js';
import { lookIssues } from '../model/look/names.js';
import { isObject } from '../model/model.js';
import { applyMotion } from '../motion/apply.js';
import { pageMotionOf } from '../motion/options.js';
import { readDiagram } from '../read-diagram.js';
import { renderDiagram } from '../render/index.js';

/* The pieces of the types without boxes with a `motion` of their own. */

const PULSE = 'motion pulso 1200ms\n  at 50% [scale: 1.2, fill: "#ffd54a"]\n';

const issuesIn = (data: unknown): unknown => (isObject(data) ? lookIssues(data) : undefined);

async function moving(source: string): Promise<string> {
  const { data, errors } = parseOak(source);
  expect(errors).toEqual([]);
  expect(issuesIn(data)).toEqual([]);
  const { spec } = readDiagram(data);
  return applyMotion((await renderDiagram(spec)).svg, pageMotionOf(spec));
}
const count = (svg: string, text: string): number => svg.split(text).length - 1;

const KINDS: [string, string, number][] = [
  ['a participant', `sequence format 5\n${PULSE}participant w "Web" [motion: pulso]\nparticipant a "API"\nw -> a : pide\n`, 1],
  ['a note', `sequence format 5\n${PULSE}participant w "Web"\nparticipant a "API"\nw -> a : pide\nnote over a : nota [motion: pulso]\n`, 1],
  ['an idea', `mindmap format 5\n${PULSE}root Raíz\n  Uno [motion: pulso]\n`, 1],
  ['a task and a marker', `gantt format 5\n${PULSE}marker "Hoy" [date: 2026-01-08, motion: pulso]\nsection "S"\n  a "A" [start: 2026-01-05, duration: 5d, motion: pulso]\n`, 2],
  ['a node of a sankey', `sankey format 5\n${PULSE}a "A" [motion: pulso]\nb "B"\na -> b : 10\n`, 1],
  ['a commit', `gitgraph format 5\n${PULSE}commit "uno" [motion: pulso]\n`, 1],
  // The bars of a series move together, and the dots of a line are beside it.
  ['the bars of a series', `chart bar format 5\n${PULSE}categories a, b\nseries "S" 3, 4 [motion: pulso]\n`, 1],
  ['a line with its dots', `chart line format 5\n${PULSE}categories a, b\nseries "S" 3, 4 [motion: pulso]\n`, 3],
  ['a control', `wireframe format 5\n${PULSE}screen "Login"\n  button "Entrar" [motion: pulso]\n`, 1],
  ['an event and a group', `topic pagos format 5\n${PULSE}event "Alta" [motion: pulso]\ngroup mail "Correo" [motion: pulso]\n`, 2],
];

describe('the motion of a piece of a type without boxes', () => {
  it.each(KINDS)('moves %s and changes its colour', async (_name, source, times) => {
    const svg = await moving(source);
    expect(count(svg, 'class="oak-own')).toBe(times);
    expect(svg).toMatch(/(?:fill|color):#ffd54a/);
  });

  it('comes from a style too', async () => {
    expect(count(await moving(`gitgraph format 5\n${PULSE}style node [motion: pulso]\ncommit "uno"\ncommit "dos" [motion: none]\n`), 'class="oak-own')).toBe(1);
  });

  it('starts from the colour that the piece has', async () => {
    const svg = await moving(`chart bar format 5\n${PULSE}categories a\nseries "S" 3 [motion: pulso]\n`);
    expect(svg).toMatch(/0%\{color:var\(--s0\)/);
  });

  it('says a name that the file does not have', () => {
    const { data } = parseOak('gitgraph format 5\ncommit "uno" [motion: nada]\n');
    expect(issuesIn(data)).toMatchObject([{ path: ['actions', 0, 'motion'] }]);
  });

  it('does not take what moves along a line', async () => {
    const svg = await moving('gitgraph format 5\ncommit "uno" [motion: dashes]\n').catch(() => '');
    expect(svg).not.toContain('oak-own');
  });

  it('moves a box around the place where its look puts it', async () => {
    const svg = await moving(`flow format 5\n${PULSE}a "A" [motion: pulso, shiftX: 40]\n`);
    const [x = 0, width = 0] = ['data-x', 'data-w'].map((name) => Number(new RegExp(`data-id="a"[^>]*${name}="([^"]+)"`).exec(svg)?.[1]));
    expect(svg).toContain(`transform-origin:${x + width / 2 + 40}px`);
  });
});
