import { describe, expect, it } from 'vitest';
import { lint } from '../visual-lint/lint.js';
import { circleRoom } from './fan.js';

const CROWDED: readonly string[] = ['port-crowding', 'arrowhead-collision'];

function drawing(type: 'flow' | 'state', direction: string, count: number): string {
  const ids = Array.from({ length: count }, (_, i) => `n${i}`);
  const lines = ids.map((id) => `${type === 'state' ? 'state ' : ''}${id} "Step ${id}"`);
  return [`${type} ${direction}`, `${type === 'state' ? 'state ' : ''}a "First"`, ...lines, 'end fin', ...ids.flatMap((id) => [`a -> ${id}`, `${id} -> fin`]), ''].join('\n');
}

describe('a circle where many lines arrive', () => {
  it.each(
    (['flow', 'state'] as const).flatMap((type) => ['down', 'right'].flatMap((direction) => [2, 3, 4, 5].map((count) => [type, direction, count] as const))),
  )('%s %s with %i lines: the arrowheads fit apart', async (type, direction, count) => {
    const { valid, findings } = await lint(drawing(type, direction, count), { format: 'oak' });
    expect(valid).toBe(true);
    expect(findings.filter(({ rule }) => CROWDED.includes(rule)).map(({ message }) => message)).toEqual([]);
  });

  it('with one line keeps its size, and it stops growing', () => {
    expect([0, 1].map(circleRoom)).toEqual([0, 0]);
    expect(circleRoom(50)).toBe(circleRoom(7));
  });
});
