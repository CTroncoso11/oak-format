import { describe, expect, it } from 'vitest';
import { parseOak } from '../dsl/index.js';
import { readDiagram } from '../read-diagram.js';
import { renderDiagram } from './index.js';
import { openHead } from './open-head.js';

const draw = async (text: string): Promise<string> => {
  const { data, errors } = parseOak(text);
  expect(errors).toEqual([]);
  return (await renderDiagram(readDiagram(data).spec)).svg;
};
const armOf = (body: string): number => Number(/stroke-width:([\d.]+)/.exec(body)?.[1]);
const NEW_HEAD = /<marker id="[^"]*-open-[^"]*"[^>]*><path class="oak-mk-line" style="stroke-width:[\d.]+;stroke-linejoin:miter"/;

describe('the open head from format 5', () => {
  it.each([1, 1.4, 2, 4, 12])('has arms wider than a line of %s px, and covers its end', (width) => {
    const { glyph, under } = openHead(width);
    expect(armOf(glyph.body)).toBeGreaterThan(width);
    expect(under).toBeGreaterThan(width / 2);
    expect(under).toBeLessThan(glyph.w);
  });

  it('keeps its form when it is made bigger', () => {
    const [one, two] = [openHead(2), openHead(2, 2)];
    expect(two.glyph.w / one.glyph.w).toBeCloseTo(2, 1);
    expect(armOf(two.glyph.body) / armOf(one.glyph.body)).toBeCloseTo(2, 1);
  });

  it.each([
    ['a connection', 'flow format 5\na "A"\nb "B"\na -> b [end: open]\n'],
    ['its start', 'flow format 5\na "A"\nb "B"\na -> b [start: open]\n'],
    ['a kind with an open head', 'architecture format 5\na "A"\nb "B"\na -> b [kind: async]\n'],
    ['an answer of a sequence', 'sequence format 5\nparticipant a "A"\nparticipant b "B"\nb --> a : va\n'],
    ['a message to itself', 'sequence format 5\nparticipant a "A"\na ->> a : va\n'],
  ])('is in %s, and not before', async (_, text) => {
    expect(await draw(text)).toMatch(NEW_HEAD);
    expect(await draw(text.replace('format 5', 'format 4'))).not.toMatch(NEW_HEAD);
  });

  it('takes the colour of its message', async () => {
    const svg = await draw('sequence format 5\nparticipant a "A"\nparticipant b "B"\nb --> a : va [color: "#b3261e", weight: 3]\n');
    expect(svg).toMatch(/<marker id="sq-w3-open[^>]*style="color:#b3261e"/);
  });

  it('is in a free arrow too', async () => {
    const { data } = parseOak('flow format 5\na "A"\n');
    const doc = { ...(data as object), shapes: [{ id: 'f', kind: 'arrow', x: 0, y: 200, x2: 120, y2: 200, end: 'open' }] };
    expect((await renderDiagram(readDiagram(doc).spec)).svg).toMatch(NEW_HEAD);
  });
});
