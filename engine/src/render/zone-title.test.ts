import { describe, expect, it } from 'vitest';
import { parseOak } from '../dsl/index.js';
import { inspect, readDiagram } from '../read-diagram.js';
import { measure } from '../text.js';
import { renderDiagram } from './index.js';

const TITLE = 'Presentation + infrastructure';
const INSIDE = 14;

async function widthOf(text: string, id: string): Promise<number> {
  const { svg } = await renderDiagram(readDiagram(parseOak(text).data).spec);
  return Number(new RegExp(`class="oak-zone[^>]*data-id="${id}"[^>]*data-w="([\\d.]+)"`).exec(svg)?.[1]);
}

it.each(['right', 'down'])('a zone holds its title over a narrow box, to the %s', async (direction) => {
  const text = `architecture ${direction}\nzone all "All" [kind: gcp]\n  zone ui "${TITLE}" [kind: plain]\n    a "A"\n  zone next "Next" [kind: plain]\n    b "B"\na -> b\n`;
  const title = measure(TITLE, { size: 10, weight: 600, letterSpacing: 0.12, upper: true });
  expect(await widthOf(text, 'ui')).toBeGreaterThanOrEqual(title + 2 * INSIDE);
  expect(await widthOf(text, 'all')).toBeGreaterThan(await widthOf(text, 'ui'));
});

it('a composite state holds its title too', async () => {
  const text = `state down\nstate big "${TITLE} and more"\n  state a "A"\n`;
  expect(await widthOf(text, 'big')).toBeGreaterThanOrEqual(measure(`${TITLE} and more`, { size: 10, weight: 600 }));
});

describe('the letters and the place of a title', () => {
  const draw = async (text: string): Promise<string> => {
    const { data, errors } = parseOak(text);
    expect(errors).toEqual([]);
    expect(inspect(data).issues).toEqual([]);
    return (await renderDiagram(readDiagram(data).spec)).svg;
  };
  const ARCH = (style: string): string => `architecture right format 5\nstyle zone [${style}]\nzone z "Zona"\n  a "A"\n`;
  const zoneTop = (svg: string): number => Number(/class="oak-zone[^>]*data-y="([-\d.]+)"/.exec(svg)?.[1]);
  const titleY = (svg: string): number => {
    const tag = /<text[^>]*>Zona<\/text>/i.exec(svg)?.[0] ?? '';
    return Number(/ y="([-\d.]+)"/.exec(tag)?.[1]);
  };

  it('inside is under the border, border is on it and above is over it', async () => {
    const [inside, border, above] = await Promise.all(['inside', 'border', 'above'].map((place) => draw(ARCH(`titlePlace: ${place}`))));
    const gap = (svg: string | undefined): number => titleY(svg ?? '') - zoneTop(svg ?? '');
    expect(gap(inside)).toBeGreaterThan(8);
    expect(Math.abs(gap(border))).toBeLessThanOrEqual(8);
    expect(gap(above)).toBeLessThan(0);
    expect(border).toContain('oak-title-plate');
  });

  it('plain keeps the letters as they are written', async () => {
    expect(await draw(ARCH('titleCase: plain'))).toMatch(/<text[^>]*text-transform:none[^>]*>Zona</);
    expect(await draw(ARCH('titleCase: upper'))).not.toMatch(/<text[^>]*text-transform:none[^>]*>Zona</);
  });

  it.each([
    'flow right format 5\nstyle zone [titlePlace: above, titleCase: plain]\nlane l "Zona"\n  a "A"\n',
    'state down format 5\nstyle zone [titlePlace: border, titleCase: plain]\nstate z "Zona"\n  state a "A"\n',
    'sequence format 5\nstyle zone [titlePlace: above, titleCase: plain]\nparticipant a "A"\nparticipant b "B"\nopt x\n  a -> b : va\nend\n',
  ])('works in the other types too (%#)', async (text) => {
    expect(await draw(text)).not.toBe(await draw(text.replace(/style zone.*\n/, '')));
  });

  it('is refused before format 5 and with another word', () => {
    expect(parseOak(ARCH('titlePlace: left')).errors).toHaveLength(1);
    expect(parseOak(ARCH('titlePlace: above').replace('format 5', 'format 4')).errors).toHaveLength(1);
  });
});
