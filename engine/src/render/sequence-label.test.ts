import { describe, expect, it } from 'vitest';
import { parseOak, toOak } from '../dsl/index.js';
import { inspect, readDiagram } from '../read-diagram.js';
import { renderDiagram } from './index.js';
import { selfLabel } from './sequence-label.js';

const file = (steps: string): string => `sequence\nparticipant a "A"\nparticipant b "B"\n${steps}\n`;

async function labelOf(steps: string, label: string): Promise<{ x: number; y: number; svg: string }> {
  const { data, errors } = parseOak(file(steps));
  expect(errors).toEqual([]);
  const { svg } = await renderDiagram(readDiagram(data).spec);
  const tag = new RegExp(`<text[^>]*>${label}</text>`).exec(svg)?.[0] ?? '';
  const read = (name: string): number => Number(new RegExp(` ${name}="([-\\d.]+)"`).exec(tag)?.[1]);
  return { x: read('x'), y: read('y'), svg };
}

describe('the place of the label of a message', () => {
  it('goes along the line, from its start to its end', async () => {
    const [start, middle, end, usual] = await Promise.all(
      ['a -> b : hola [labelAt: 0.2]', 'a -> b : hola [labelAt: 0.5]', 'a -> b : hola [labelAt: 0.8]', 'a -> b : hola'].map((s) => labelOf(s, 'hola')),
    );
    expect(start?.x).toBeLessThan(middle?.x ?? 0);
    expect(middle?.x).toBeLessThan(end?.x ?? 0);
    expect(usual?.x).toBe(middle?.x);
    expect(start?.y).toBe(end?.y);
  });

  it('counts from who sends it, also when the line goes to the left', async () => {
    const back = await labelOf('b -> a : hola [labelAt: 0.2]', 'hola');
    const there = await labelOf('a -> b : hola [labelAt: 0.2]', 'hola');
    expect(back.x).toBeGreaterThan(there.x);
  });

  it('goes around a message to itself: over, beside and under', async () => {
    const [over, beside, under] = await Promise.all([0, 0.5, 1].map((at) => labelOf(`a -> a : hola [labelAt: ${at}]`, 'hola')));
    expect(over?.y).toBeLessThan(beside?.y ?? 0);
    expect(beside?.y).toBeLessThan(under?.y ?? 0);
    expect(beside?.x).toBeGreaterThan(over?.x ?? 0);
    expect(selfLabel(0, 10, 50, 0).x).toBeCloseTo(selfLabel(1, 10, 50, 0).x);
  });

  it('is written and read again, also inside a block', () => {
    const text = file('a -> b : hola [labelAt: 0.25]\nopt x\n  b --> a : va [labelAt: 1]\nend');
    const { data } = parseOak(text);
    expect(data).toMatchObject({ steps: [{ labelAt: 0.25 }, { steps: [{ labelAt: 1 }] }] });
    expect(parseOak(toOak(data)).data).toEqual(data);
  });

  it('must be from 0 to 1', () => {
    expect(inspect(parseOak(file('a -> b : hola [labelAt: 1.2]')).data).issues.length).toBeGreaterThan(0);
  });
});
