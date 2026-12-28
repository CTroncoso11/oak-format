import { describe, expect, test } from 'vitest';
import { parse, render, stringify, validate } from '../src/index.ts';

const REFUSED = {
  en: 'this color takes no transparency: write it as #rrggbb. Only a background (fill, fillTo) and a border (stroke) take #rrggbbaa',
  es: 'este color no lleva transparencia: escríbelo como #rrggbb. Solo un fondo (fill, fillTo) y un borde (stroke) llevan #rrggbbaa',
} as const;
const DRAWN_SOLID = {
  en: 'color "glass" has transparency, and here it is drawn solid: only a background (fill, fillTo) and a border (stroke) take it',
  es: 'el color "glass" tiene transparencia, y aquí se dibuja sólido: solo la llevan un fondo (fill, fillTo) y un borde (stroke)',
} as const;
const LANGS = ['en', 'es'] as const;

const dataOf = (text: string): unknown => parse(text).data;
const svgOf = async (text: string, options: Parameters<typeof render>[1] = {}): Promise<string> => (await render(text, options)).svg;
/** The frames of what moves, without their curves. */
const framesOf = (svg: string): string[] => [...svg.matchAll(/@keyframes oaks[^{]*\{((?:[^{}]*\{[^{}]*\})*)\}/g)].map(([, frames = '']) => frames.replace(/;?animation-timing-function:[^;}]*/g, ''));

describe('a background and a border with transparency', () => {
  const EVERY_PLACE = `flow format 2
color glass "#2F6DB580"
style .soft [fill: "#abc8", stroke: glass]
motion fade 1s
  at 50% [fill: "#2f6db500", stroke: "#0008"]
zone z "Zone"
  a "A" [fill: glass, stroke: "#c33c00cc", motion: fade]
b "B" [class: soft]
c "C" [fill: "#fff1e880", fillTo: "#ffb78700"]
a -> b
animate
  step
    set b [fill: "#2f6db500", stroke: "#c33c0080", over: 400ms]
    set c [fillTo: "#ffb787"]
`;

  test('are right in every place that takes them, and keep their quotes', async () => {
    for (const lang of LANGS) expect(await validate(EVERY_PLACE, { lang })).toEqual([]);
    const written = stringify(dataOf(EVERY_PLACE));
    for (const color of ['"#2F6DB580"', '"#abc8"', '"#0008"', '"#ffb78700"']) expect(written).toContain(color);
    expect(dataOf(written)).toEqual(dataOf(EVERY_PLACE));
  });

  test('draw the same without quotes, and from the data of a JSON file', async () => {
    const bare = EVERY_PLACE.replace(/"(#\w+)"/g, '$1');
    expect(dataOf(bare)).toEqual(dataOf(EVERY_PLACE));
    for (const options of [{}, { animated: true }]) {
      const svg = await svgOf(EVERY_PLACE, options);
      expect(await svgOf(bare, options)).toBe(svg);
      expect(await svgOf(stringify(JSON.parse(JSON.stringify(dataOf(EVERY_PLACE)))), options)).toBe(svg);
    }
  });

  test('are drawn as rgba', async () => {
    const svg = await svgOf(EVERY_PLACE);
    expect(svg).toContain('style="--nf:rgba(47, 109, 181, 0.502);--ns:rgba(195, 60, 0, 0.8)"');
    expect(svg).toContain('style="--nf:rgba(170, 187, 204, 0.533);--ns:rgba(47, 109, 181, 0.502)"');
    expect(svg).toContain('<stop offset="1" style="stop-color:rgba(255, 183, 135, 0)"/>');
  });

  test.each([
    ['flow', 'flow\na "A" [KEYS]\n'],
    ['architecture', 'architecture\na "A" [KEYS]\n'],
    ['C4', 'architecture\na "A" [kind: person, KEYS]\n'],
    ['state', 'state\nstate a "A" [KEYS]\n'],
    ['er', 'er\nentity a "A" [KEYS]\n  id uuid\n'],
    ['class', 'class\nclass a "A" [KEYS]\n  +id: int\n'],
  ])('%s: a colour that ends in ff draws as the one without it', async (_name, text) => {
    const drawn = (keys: string): Promise<string> => svgOf(text.replace('KEYS', keys));
    const solid = await drawn('fill: "#0b4f59", stroke: "#aabbcc"');
    expect(await drawn('fill: "#0B4F59FF", stroke: "#abcf"')).toBe(solid);
    expect(await drawn('fill: "#0b4f5980", stroke: "#abc8"')).toContain('--nf:rgba(11, 79, 89, 0.502);--ns:rgba(170, 187, 204, 0.533)');
  });

  test('goes together with opacity', async () => {
    const svg = await svgOf('flow format 2\na "A" [fill: "#2f6db580", opacity: 0.5]\n');
    expect(svg).toContain('--nf:rgba(47, 109, 181, 0.502)');
    expect(svg).toMatch(/opacity[:=]"?0?\.5/);
  });

  test('the text of a figure of C4 is the one of the page when the paper is seen under it', async () => {
    const titleOf = async (fill: string): Promise<string | undefined> => /<text[^>]*class="c4-title"[^>]*>/.exec(await svgOf(`architecture\na "A" [kind: person, fill: "${fill}"]\n`))?.[0];
    expect(await titleOf('#0b4f5922')).toContain('fill:var(--ink)');
    expect(await titleOf('#ffe9d6e6')).toContain('fill:#1e1a16');
    expect(await titleOf('#0b4f59e6')).toBe(await titleOf('#0b4f59'));
  });
});

describe('a scene with transparency', () => {
  const scene = (node: string, set: string): string => `flow format 2\na "A" [${node}]\nanimate\n  step\n    set a [${set}, over: 400ms]\n`;

  test('goes from a solid colour to a transparent one, and the text changes its tone', async () => {
    const frames = framesOf(await svgOf(scene('fill: "#0b4f59", stroke: "#b23a48"', 'fill: "#0b4f5900", stroke: "#b23a4880"'), { animated: true }));
    expect(frames).toContain('0%{fill:#0b4f59}100%{fill:rgba(11, 79, 89, 0)}');
    expect(frames).toContain('0%{stroke:#b23a48}100%{stroke:rgba(178, 58, 72, 0.502)}');
    expect(frames).toContain('0%{fill:#ffffff}100%{fill:var(--ink)}');
  });

  test('moves the stops of a gradient as rgba', async () => {
    const frames = framesOf(await svgOf(scene('fill: "#0b4f59", fillTo: "#ffffff"', 'fill: "#0b4f5980"'), { animated: true }));
    expect(frames).toContain('0%{stop-color:#0b4f59}100%{stop-color:rgba(11, 79, 89, 0.502)}');
  });

  test.each([
    ['a solid box', 'fill: "#0b4f59"', 'fill: "#112233"', false],
    ['a transparent box', 'fill: "#0b4f5980"', 'shadowY: 4', true],
    ['a box that becomes transparent', 'fill: "#0b4f59"', 'fill: "#0b4f5900"', true],
    ['a transparent second colour', 'fill: "#0b4f59", fillTo: "#0b4f5900"', 'shadowY: 4', true],
  ])('the shadow that moves is cut inside %s: %s', async (_name, node, set, isCut) => {
    const svg = await svgOf(scene(`${node}, shadow: deep`, `${set}, shadowBlur: 10`), { animated: true });
    expect(svg.includes('<mask')).toBe(isCut);
  });
});

describe('a colour that takes no transparency', () => {
  test.each([
    ['a text', 'flow\na "A" [textColor: #2f6db580]\n'],
    ['a connection', 'flow\na "A"\na -> a [color: "#2f68"]\n'],
    ['a relation', 'er format 2\nentity a "A"\n  id uuid\na ||--o{ a [color: "#2f6db580"]\n'],
    ['a shadow', 'flow format 2\na "A" [shadow: deep, shadowColor: "#2f6db580"]\n'],
    ['a free shape', 'flow\na "A"\nshape s rect "S" [color: "#2f6db580"] @ 0,200\n'],
    ['a packet', 'flow format 2\npacket p "P" [color: "#2f6db580"]\na "A"\n'],
    ['the text of a packet', 'flow format 2\npacket p "P" [textColor: "#0008"]\na "A"\n'],
    ['a style', 'flow format 2\nstyle edge [color: "#2f6db580"]\na "A"\n'],
    ['a frame', 'flow format 2\nmotion m 1s\n  at 50% [textColor: "#0008"]\na "A" [motion: m]\n'],
    ['an action', 'flow format 2\na "A"\nanimate\n  step\n    set a [textColor: "#0008"]\n'],
    ['a node of a sankey', 'sankey format 3\nnode a "A" [color: "#2f6db580"]\na -> b : 3\n'],
  ])('%s says so in both languages, and takes the one that ends in ff', async (_name, text) => {
    for (const lang of LANGS) expect((await validate(text, { lang })).map(({ message }) => message)).toEqual([REFUSED[lang]]);
    const solid = text.replace(/#(\w+)/g, (_all, digits: string) => `#${digits.slice(0, digits.length === 4 ? 3 : 6)}${digits.length === 4 ? 'F' : 'ff'}`);
    expect(await validate(solid)).toEqual([]);
  });

  test('is drawn solid when it comes from a name, with a notice', async () => {
    const text = (color: string): string => `flow format 2\ncolor glass "${color}"\na "A" [fill: glass, textColor: glass]\na -> a [color: glass]\n`;
    for (const lang of LANGS) {
      expect((await validate(text('#2f6db580'), { lang })).map(({ line, message }) => [line, message])).toEqual([[3, DRAWN_SOLID[lang]], [4, DRAWN_SOLID[lang]]]);
      const { svg, warnings } = await render(text('#2f6db580'), { lang });
      expect(warnings).toHaveLength(2);
      expect(svg).toContain('--ec:#2f6db5;');
      expect(svg).toContain('--nf:rgba(47, 109, 181, 0.502)');
    }
  });
});
