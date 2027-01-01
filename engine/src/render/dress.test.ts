import { describe, expect, it } from 'vitest';
import { parseOak, toOak } from '../dsl/index.js';
import { inspect, readDiagram } from '../read-diagram.js';
import { FIVE_FILES, fiveFile } from '../test-utils/five.js';
import { FIGURES } from '../model/kinds.js';
import { cornersOf } from './dress.js';
import { figurePath } from './figures.js';
import { roundedPathData } from './geometry.js';
import { renderDiagram } from './index.js';
import { applyMotion } from '../motion/index.js';
import { reframe, viewBoxOf } from '../svg.js';

const TYPES = Object.keys(FIVE_FILES);
const HOT = 'style .hot [fill: "#2a0f1f", stroke: "#f472b6", figure: hexagon, glow: 10, glowColor: "#ec4899", scale: 1.2, shiftX: 5]';
const NODE = 'style node [fill: "#0d1b24", stroke: "#2dd4bf", subColor: "#7ba6a4", radius: 9]';
const ZONE = 'style zone [fill: "#0f1a2a80", stroke: "#2a4a5b", textColor: "#7dd3fc", titleFill: "#122635"]';
const PAGE = 'style page [fill: "#070b14", fillTo: "#101c33", aura: "#0ea5a5", auraTo: "#7c3aed", pattern: grid, pad: 40, textColor: "#e6edf7", accent: "#2dd4bf", surface: "#0d1524", series: ["#2dd4bf", "#f472b6"], font: mono]';

/** The class is only for the files that define it. */
const withHot = (styles: string): string => (styles.includes('.hot') ? styles : `${styles}\nstyle .hot [opacity: 1]`);

/** The open heads of the messages are other ones from format 5, and their lines stop under them. */
const withoutOpenHeads = (svg: string): string =>
  svg
    .replace(/<defs><marker id="sq-w[^]*?<\/defs>/, '')
    .replace(/ style="marker-end:url\(#sq-w[^"]*"/g, '')
    .replace(/(<path class="sq-line [^"]*\be-(?:async|ret)\b[^"]*") d="[^"]*"/g, '$1');

async function drawn(text: string): Promise<string> {
  const { data, errors } = parseOak(text);
  expect(errors).toEqual([]);
  expect(inspect(data).issues).toEqual([]);
  return (await renderDiagram(readDiagram(data).spec)).svg;
}

describe.each(TYPES)('format 5 in %s', (type) => {
  it('dresses one piece, all of them and the page', async () => {
    const svg = await drawn(fiveFile(type, [PAGE, NODE, HOT].join('\n')));
    for (const mark of ['#f472b6', '#2dd4bf', '#ec4899', 'scale(1.2)', 'oak-page-back', '<pattern ', 'radialGradient', 'oak-theme-dark', '--s1:#f472b6', 'monospace']) expect(svg, mark).toContain(mark);
  });

  it('gives back the same file from its text', () => {
    const { data } = parseOak(fiveFile(type, [PAGE, NODE, ZONE, HOT].join('\n')));
    expect(parseOak(toOak(data))).toMatchObject({ data, errors: [] });
  });

  it('draws the same as before without a style, but for the open heads', async () => {
    const text = fiveFile(type).replace(', class: hot', '').replace(' [class: hot]', '');
    const [before, now] = await Promise.all([drawn(text.replace('format 5', 'format 4')), drawn(text)]);
    expect(withoutOpenHeads(now).replace('data-format="5"', 'data-format="4"')).toBe(withoutOpenHeads(before));
  });

  it('takes the look on the piece itself', async () => {
    const text = fiveFile(type).replace('class: hot', 'fill: "#123456", stroke: "#654321", figure: cut, glow: 4');
    expect(await drawn(text)).toMatch(/#123456[^]*#654321|#654321[^]*#123456/);
  });

  it('says the format that it needs', () => {
    const { errors } = parseOak(fiveFile(type).replace('format 5', 'format 4').replace('class: hot', 'glow: 4'));
    expect(errors.map(({ message }) => message)).toEqual([expect.stringMatching(/format 5/)]);
  });
});

describe.each(['flow', 'architecture', 'state', 'class', 'sequence', 'gantt', 'wireframe'])('the zones of %s', (type) => {
  it('have their background, their border and their title', async () => {
    const svg = await drawn(fiveFile(type, withHot(ZONE)));
    for (const mark of ['rgba(15, 26, 42, 0.502)', '#2a4a5b', '#7dd3fc']) expect(svg, mark).toContain(mark);
  });
});

describe.each(['flow', 'architecture', 'state', 'er', 'class', 'sequence', 'sankey'])('the connections of %s', (type) => {
  it('have their colour, their light and their label', async () => {
    const svg = await drawn(fiveFile(type, withHot('style edge [color: "#5eead4", glow: 6, corner: 20, labelFill: "#0b1220", labelStroke: "#24424a", labelColor: "#a7f3d0", labelSize: 12]')));
    for (const mark of ['#5eead4', 'drop-shadow', ...(type === 'sankey' ? [] : ['#0b1220', '#24424a', '#a7f3d0'])]) expect(svg, mark).toContain(mark);
  });
});

describe('the page', () => {
  it('is light in a dark theme when its background is', async () => {
    expect(await drawn(fiveFile('flow', withHot('style page [fill: "#fdf6e3"]')))).toMatch(/^<svg class="oak-page oak-page-light"/);
  });

  it('gives its room to the drawing', async () => {
    const widthOf = (svg: string): number => Number(/\swidth="([\d.]+)"/.exec(svg)?.[1]);
    const plain = await drawn(fiveFile('flow', 'style page [accent: "#2dd4bf"]').replace(', class: hot', ''));
    const wide = await drawn(fiveFile('flow', 'style page [accent: "#2dd4bf", pad: 30]').replace(', class: hot', ''));
    expect(widthOf(wide) - widthOf(plain)).toBe(60);
  });
});

describe('outlines and corners', () => {
  const box = { x: 10, y: 20, width: 100, height: 40 };
  it.each(FIGURES)('%s is closed and has only numbers', (figure) => {
    for (const radius of [undefined, 0, 6, 64]) expect(figurePath(figure, box, radius)).toMatch(/^M[\d.\sMLHVAaCQ-]+Z$/);
  });

  it('finds the corners of a line that it rounded', () => {
    const points = [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 80 }, { x: 120, y: 80 }];
    expect(cornersOf(roundedPathData(points, 8))).toEqual(points);
    expect(cornersOf('M0 0C1 1 2 2 3 3')).toBeUndefined();
  });
});

describe('the plate of a label', () => {
  const plate = async (page: string): Promise<number> => {
    const { data } = parseOak(`flow format 5\n${page}style edge [labelFill: "#ffffff"]\na "A"\nb "B"\na -> b : permite\n`);
    return Number(/class="edge-bg"[^>]*width="([\d.]+)"/.exec((await renderDiagram(readDiagram(data).spec)).svg)?.[1]);
  };

  it('is as wide as its text with the letter of the page', async () => {
    expect(await plate('style page [font: mono]\n')).toBeGreaterThan((await plate('')) + 4);
  });
});

it('a label over its own plate has no halo of the colour of the paper', async () => {
  const label = async (styles: string): Promise<string> => /<text[^>]*class="t-edge"[^>]*>/.exec(await drawn(`flow format 5\nstyle page [fill: "#05080f"]\nstyle edge [${styles}]\na "A"\nb "B"\na -> b : va\n`))?.[0] ?? '';
  expect(await label('labelFill: "#ffffff", labelColor: "#4c1d95"')).toContain('stroke:none');
  expect(await label('labelColor: "#4c1d95"')).not.toContain('stroke:none');
});

it.each([
  ['a box', 'a "A" [figure: pill, shadow: hard, rotate: 5]\n'],
  ['a box in the light of its own shadow', 'a "A" [figure: hexagon, shadow: soft, shadowColor: "#ff0000"]\n'],
  ['a zone', 'zone a "Z" [radius: 30, shadow: hard]\n  b "B"\n'],
])('the shadow of %s has the outline of its body', async (_, body) => {
  const svg = await drawn(`architecture format 5\n${body}`);
  const cast = /<g class="oak-cast"[^>]*>(?:<defs>.*?<\/defs>)?<path d="([^"]+)"/.exec(svg)?.[1];
  expect(cast).toBeDefined();
  expect(svg.split(` d="${cast}"`).length).toBeGreaterThan(2);
});

it('the shadow of a lane is whole at the border of the drawing', async () => {
  const svg = await drawn('flow right format 5\nstyle zone [radius: 30, shadow: hard]\nlane a "A"\n  b "B"\n');
  const [, left = 0, width = 0] = /viewBox="([-\d.]+) [-\d.]+ ([\d.]+)/.exec(svg)?.map(Number) ?? [];
  const [, x = 0, laneWidth = 0] = /class="oak-lane"[^>]*data-x="([-\d.]+)"[^>]*data-w="([\d.]+)"/.exec(svg)?.map(Number) ?? [];
  expect(laneWidth).toBeGreaterThan(0);
  expect(left + width - (x + laneWidth)).toBeGreaterThanOrEqual(5);
});

it('the shadow of a block of a sequence is not seen through it', async () => {
  const svg = await drawn('sequence format 5\nstyle zone [radius: 20, shadow: hard]\nparticipant a "A"\nparticipant b "B"\nopt x\n  a -> b : va\nend\n');
  expect(svg).toMatch(/<g class="oak-shadow-hard"><g class="oak-cast"[^>]*><path d="[^"]+"\/><\/g><\/g><path[^>]*class="sq-frame-box"/);
  expect(/<path[^>]*class="sq-frame-box"[^>]*>/.exec(svg)?.[0]).not.toContain('drop-shadow');
});

it('the mark of a key keeps its own ink', async () => {
  const svg = await drawn('er format 5\nstyle node [textColor: "#ffffff", subColor: "#e0e7ff"]\nentity a "A"\n  id int [pk]\n');
  expect(/<text[^>]*er-key-t-pk[^>]*>/.exec(svg)?.[0]).not.toContain('#e0e7ff');
});

it('the legend of a chart has the colours of its series', async () => {
  const { data } = parseOak('chart bar format 5\ncategories: [ene, feb]\nseries Ventas 1, 2 [fill: "#fde047"]\nseries Costos 2, 1\n');
  const { legend } = await renderDiagram(readDiagram(data).spec);
  expect(legend).toMatch(/ch-c0" style="color:#fde047"/);
  expect(legend).not.toMatch(/ch-c1" style=/);
});

it('a light without a colour takes the one of the border, or of the line', async () => {
  const { data } = parseOak('flow format 5\nstyle node [glow: 6]\nstyle edge [glow: 4]\na "A" [stroke: "#22d3ee"]\nb "B"\na -> b [color: "#ff00ff"]\n');
  const { svg } = await renderDiagram(readDiagram(data).spec);
  expect(svg).toMatch(/--ns:#22d3ee[^>]*><rect[^>]*drop-shadow\([^)]*var\(--ns,var\(--accent\)\)/);
  expect(svg).toMatch(/--ec:#ff00ff[^>]*drop-shadow\([^)]*var\(--ec,var\(--accent\)\)/);
});

it('the background of the page grows with the frame of the drawing', async () => {
  const { data } = parseOak('flow format 5\nstyle page [fill: "#05080f", aura: "#0e7490", pattern: dots]\na "A"\n');
  const { svg } = await renderDiagram(readDiagram(data).spec);
  const layers = reframe(svg, { x: -5, y: -6, width: 700, height: 800 }).match(/<rect class="oak-page-fill"[^>]*>/g) ?? [];
  expect(layers).toHaveLength(3);
  for (const layer of layers) expect(layer).toContain('x="-5" y="-6" width="700" height="800"');
});

it('the text of a step is written over the background of the page', async () => {
  const { data } = parseOak('flow format 5\nstyle page [fill: "#05080f", pattern: grid]\na "A"\nb "B"\na -> b\nanimate\n  step a : "Va"\n  step b : "Llega"\n');
  const spec = readDiagram(data).spec;
  const moving = applyMotion((await renderDiagram(spec)).svg, { preset: 'walkthrough', spec: spec.animate });
  expect(moving).toContain('oak-captions');
  expect(moving.indexOf('oak-page-back')).toBeLessThan(moving.indexOf('class="oak-cam"') < 0 ? Infinity : moving.indexOf('class="oak-cam"'));
  expect(moving).toContain(`class="oak-page-fill" x="${viewBoxOf(moving)?.x}" y="${viewBoxOf(moving)?.y}" width="${viewBoxOf(moving)?.width}" height="${viewBoxOf(moving)?.height}"`);
});

describe('the title over a band with a colour of its own', () => {
  const tabText = async (style: string): Promise<string | undefined> => {
    const { data } = parseOak(`sequence format 5\nstyle zone [${style}]\nparticipant a "A"\nparticipant b "B"\nopt sin saldo\n  a -> b : va\nend\n`);
    return /<text[^>]*class="sq-tab-t"[^>]*>/.exec((await renderDiagram(readDiagram(data).spec)).svg)?.[0];
  };

  it('reads on the tab of a fragment', async () => {
    expect(await tabText('titleFill: "#fde2c4"')).toContain('fill:#1e1a16');
    expect(await tabText('titleFill: "#122635"')).toContain('fill:#ffffff');
    expect(await tabText('fill: "#122635", titleFill: "#fde2c4"')).toContain('fill:#1e1a16');
    expect(await tabText('titleFill: "#fde2c420"')).toContain('fill:var(--ink)');
  });

  it('keeps the colour that the person gives to it', async () => {
    expect(await tabText('titleFill: "#fde2c4", textColor: "#5c2a17"')).toContain('fill:#5c2a17');
  });
});

describe('the tab of a block of a sequence', () => {
  const FILE = (style: string): string => `sequence format 5\nstyle zone [${style}]\nparticipant a "A"\nparticipant b "B"\nopt sin saldo\n  a -> b : va\nend\n`;
  const tab = (svg: string): string => /<path[^>]*class="sq-tab"[^>]*>/.exec(svg)?.[0] ?? '';

  it('follows the round corner of its frame', async () => {
    const square = tab(await drawn(FILE('radius: 0')));
    const round = tab(await drawn(FILE('radius: 20')));
    expect(square).not.toBe('');
    expect(round).not.toBe(square);
  });

  it.each(['cut', 'hexagon', 'ellipse', 'pill'])('does not go out of a frame with the figure %s', async (figure) => {
    const svg = await drawn(FILE(`figure: ${figure}`));
    expect(tab(svg)).not.toBe(tab(await drawn(FILE('radius: 0'))));
  });
});

it('a dot at the start of a line is whole from format 5', async () => {
  const file = (format: number): string => `flow right format ${format}\nstyle edge [start: circle-filled]\na "A"\nb "B"\na -> b\n`;
  expect(await drawn(file(5))).not.toBe(await drawn(file(4)));
});

describe('what is written over a screen', () => {
  const titleOf = (svg: string): string => /<text[^>]*wf-screen-title[^>]*>/.exec(svg)?.[0] ?? '';
  const screen = (style: string): Promise<string> => drawn(`wireframe format 5\nscreen "Login" [${style}]\n  title Hello\n`);

  it('keeps the colour of the page when the screen has a dark background', async () => {
    const svg = await screen('fill: "#1e1b4b"');
    expect(titleOf(svg)).not.toContain('fill:');
    expect(/<g class="[^"]*oak-screen-own[^>]*>/.exec(svg)?.[0]).not.toContain('--ink');
    expect(svg).toMatch(/--ink:#ffffff/i);
  });

  it('takes the colour that the screen says', async () => {
    expect(titleOf(await screen('fill: "#1e1b4b", textColor: "#db2777"'))).toContain('fill:#db2777 !important');
  });
});

it('the box that takes the clicks of a participant has no border of its own', async () => {
  const svg = await drawn('sequence format 5\nparticipant a "A" [stroke: "#a78bfa", weight: 3, glow: 12]\nparticipant b "B"\na -> b : go\n');
  const hit = /<rect[^>]*fill="transparent"[^>]*>/.exec(svg)?.[0] ?? '';
  expect(hit).toContain('stroke="none"');
  expect(hit).not.toContain('style=');
});
