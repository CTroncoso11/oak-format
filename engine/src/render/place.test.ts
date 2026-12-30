import { describe, expect, it } from 'vitest';
import { parseOak } from '../dsl/index.js';
import { tags } from '../motion/markup.js';
import { linePoints } from '../scene/line.js';
import { readDiagram } from '../read-diagram.js';
import { renderDiagram } from './index.js';
import { placedBox, placedPoint } from './place.js';

const draw = async (source: string): Promise<string> => {
  const { data, errors } = parseOak(source);
  expect(errors).toEqual([]);
  return (await renderDiagram(readDiagram(data).spec)).svg;
};

interface Room {
  x: number;
  y: number;
  width: number;
  height: number;
}
const roomOf = (svg: string, mark: string): Room => {
  const attrs = [...tags(svg)].find(({ raw }) => raw.includes(mark) && raw.includes('data-w'))?.attrs;
  const [x = 0, y = 0, width = 0, height = 0] = ['data-x', 'data-y', 'data-w', 'data-h'].map((key) => Number(attrs?.get(key)));
  return { x, y, width, height };
};
const lineOf = (svg: string, index = 0): { x: number; y: number }[] => {
  const edge = svg.slice(svg.search(new RegExp(`<g class="oak-edge[^>]*data-index="${index}"`)));
  return linePoints(/ d="([^"]+)"/.exec(edge)?.[1] ?? '');
};
/** How far a point is from the sides of a box. */
const offSide = ({ x, y, width, height }: Room, p: { x: number; y: number } | undefined): number => {
  if (!p) return Infinity;
  const [left, right, top, bottom] = [p.x - x, x + width - p.x, p.y - y, y + height - p.y];
  const out = Math.hypot(Math.max(0, -left, -right), Math.max(0, -top, -bottom));
  return out > 0 ? out : Math.min(left, right, top, bottom);
};

const MOVED = { shiftX: 30, shiftY: 45, scale: 1.4 };
const LOOK = 'shiftX: 30, shiftY: 45, scale: 1.4';

describe('where a look takes a box', () => {
  it('grows and moves around its middle', () => {
    expect(placedBox({ scale: 2, shiftX: 10 }, { x: 0, y: 0, width: 20, height: 10 })).toEqual({ x: 0, y: -5, width: 40, height: 20 });
    expect(placedPoint({ rotate: 90 }, { x: 0, y: 0, width: 20, height: 20 }, { x: 20, y: 10 })).toEqual({ x: 10, y: 20 });
  });

  it('gives the same box back without a move', () => {
    const box = { x: 1, y: 2, width: 3, height: 4 };
    expect(placedBox({ rotate: 20 }, box)).toBe(box);
  });
});

describe('the connections follow a box that its look moves', () => {
  it.each([
    ['flow', `flow format 5\na "A"\nb "B" [${LOOK}]\na -> b : uno\n`],
    ['architecture', `architecture format 5\na "A"\nb "B" [${LOOK}]\na -> b : uno\n`],
    ['state', `state format 5\nstate a "A"\nstate b "B" [${LOOK}]\na -> b : uno\n`],
    ['er', `er format 5\nentity a "A"\n  id int pk\nentity b "B" [${LOOK}]\n  id int pk\na ||--o{ b : uno\n`],
  ])('%s', async (_kind, source) => {
    const svg = await draw(source);
    const b = roomOf(svg, 'data-id="b"');
    const seen = placedBox(MOVED, b);
    // The head of an arrow takes some pixels of its line.
    expect(offSide(seen, lineOf(svg).at(-1))).toBeLessThan(12);
    expect(offSide(roomOf(svg, 'data-id="a"'), lineOf(svg)[0])).toBeLessThan(3);
  });

  it('and so do they when a class gives the move', async () => {
    const svg = await draw('flow format 5\nstyle .lejos [shiftY: 80]\na "A"\nb "B" [class: lejos]\na -> b\n');
    expect(offSide(placedBox({ shiftY: 80 }, roomOf(svg, 'data-id="b"')), lineOf(svg).at(-1))).toBeLessThan(12);
  });

  it('keeps the line between two boxes that do not move', async () => {
    const source = (look: string): string => `flow format 5\na "A"\nb "B"\nc "C"${look}\na -> b\nb -> c\n`;
    expect(lineOf(await draw(source(' [shiftY: 60]')))).toEqual(lineOf(await draw(source(''))));
  });

  it('gives the box its whole room when it goes out of the drawing', async () => {
    const svg = await draw('flow format 5\na "A" [shiftY: 200, rotate: 30]\nb "B"\na -> b\n');
    const [, y = 0, , height = 0] = (/viewBox="([^"]+)"/.exec(svg)?.[1] ?? '').split(' ').map(Number);
    const a = roomOf(svg, 'data-id="a"');
    const reach = (a.width * Math.sin(Math.PI / 6) + a.height * Math.cos(Math.PI / 6)) / 2;
    expect(y + height).toBeGreaterThan(a.y + a.height / 2 + 200 + reach);
  });
});

describe('the lines of the types without boxes follow their pieces too', () => {
  it('a branch of a mindmap', async () => {
    const svgOf = (look: string): Promise<string> => draw(`mindmap format 5\nroot Raíz\n  Uno${look}\n`);
    expect(await svgOf(' [shiftY: 40]')).not.toContain(/<path[^>]* d="([^"]+)"/.exec(await svgOf(''))?.[1] ?? 'none');
  });

  it('a band of a sankey', async () => {
    const bandOf = async (look: string): Promise<string> => /<path d="(M[^"]+)"[^>]*fill-opacity/.exec(await draw(`sankey format 5\na "A"${look}\nb "B"\na -> b : 10\n`))?.[1] ?? '';
    const [still, moved] = [await bandOf(''), await bandOf(' [shiftY: 40]')];
    const start = (d: string): number => Number(/^M[\d.-]+ ([\d.-]+)/.exec(d)?.[1]);
    expect(start(moved) - start(still)).toBeCloseTo(40);
  });

  it('a message of a sequence goes to the line of its participant', async () => {
    const svg = await draw('sequence format 5\nparticipant w "Web"\nparticipant a "API" [shiftX: 50]\nw -> a : pide\n');
    const head = roomOf(svg, 'data-id="a"');
    const middle = head.x + head.width / 2 + 50;
    expect(svg).toMatch(new RegExp(`class="lifeline" d="M${middle} `));
  });

  it('a line of a gitgraph', async () => {
    const svg = await draw('gitgraph format 5\ncommit "uno"\ncommit "dos" [shiftY: 25]\n');
    const dos = roomOf(svg, 'data-path="actions.1"');
    expect(svg).toContain(`${dos.y + dos.height / 2 + 25}"`);
  });

  it('a dependency of a gantt', async () => {
    const depOf = async (look: string): Promise<string> => /class="[^"]*g-dep[^"]*" d="([^"]+)"/.exec(await draw(`gantt format 5\nsection "S"\n  a "A" [start: 2026-01-05, duration: 5d]\n  b "B" [after: a, duration: 4d${look}]\n`))?.[1] ?? '';
    expect(await depOf('')).not.toBe('');
    expect(await depOf(', shiftX: 30')).not.toBe(await depOf(''));
  });
});
