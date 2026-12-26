import { describe, expect, it } from 'vitest';
import { DiagramSpecSchema, type DiagramSpecInput } from '../types.js';
import { standaloneSvg } from '../standalone-svg.js';
import { effectsOf, motionAttrs, rotateAttr, withEffects } from './effects.js';
import { parseDiagram, renderDiagram } from './index.js';

const BOX = { x: 10, y: 20, width: 100, height: 40 };
const svgOf = async (input: DiagramSpecInput): Promise<string> => (await renderDiagram(DiagramSpecSchema.parse(input))).svg;
const CAST = /<g class="oak-cast">.*?<\/g>/gs;
const groupOf = (svg: string, cls: string, id: string): string =>
  new RegExp(`<g class="${cls}[^"]*" data-id="${id}"[^>]*>(?:<title>[^<]*</title>)?<g class="[^"]*"[^>]*>(?:<g class="[^"]*"[^>]*>)?`).exec(svg.replace(CAST, ''))?.[0] ?? '';

describe('withEffects', () => {
  it('adds nothing when no field is set or the turn is 0', () => {
    expect(withEffects({}, BOX, '<rect/>')).toBe('<rect/>');
    expect(withEffects({ rotate: 360 }, BOX, '<rect/>')).toBe('<rect/>');
    expect(rotateAttr({ rotate: 0 })).toBe('');
    expect(motionAttrs({})).toBe('');
  });

  it('puts the shadow outside the turn, around the centre of the box', () => {
    expect(withEffects({ rotate: -330, shadow: 'hard' }, BOX, '<rect/>')).toBe(
      '<g class="oak-shadow-hard"><g class="oak-cast"><rect transform="rotate(30 60 40)"/></g><g class="oak-rot" transform="rotate(30 60 40)"><rect/></g></g>',
    );
  });

  it('casts the shadow of the body alone, without its look and its text', () => {
    const drawn = '<ellipse class="n" data-body cx="60" cy="40" rx="50" ry="20" fill="none"/><text x="60" y="44">Oval</text>';
    expect(withEffects({ shadow: 'soft' }, BOX, drawn)).toBe(`<g class="oak-shadow-soft"><g class="oak-cast"><ellipse cx="60" cy="40" rx="50" ry="20"/></g>${drawn}</g>`);
  });

  it('casts the line of an open outline and nothing for a shadow set to none', () => {
    expect(withEffects({ shadow: 'soft' }, BOX, '<path d="M0 0L9 9"/>')).toContain('<g class="oak-cast"><path d="M0 0L9 9" class="oak-cast-line"/></g>');
    expect(withEffects({ shadow: 'none' }, BOX, '<rect/>')).toBe('<g class="oak-shadow-none"><rect/></g>');
  });

  it('gives a body too thin for the area of its filter the room of the whole shadow', () => {
    const thin = { x: 0, y: 0, width: 80, height: 6 };
    expect(withEffects({ shadow: 'deep' }, thin, '<rect/>')).toContain('<rect class="oak-cast-room" x="-27" y="-19" width="134" height="60"/>');
    expect(withEffects({ shadow: 'soft' }, BOX, '<rect/>')).not.toContain('oak-cast-room');
  });

  it('reads only valid fields', () => {
    expect(effectsOf({ shadow: 'soft', rotate: 10, fill: '#ffffff' })).toEqual({ shadow: 'soft', rotate: 10 });
    expect(effectsOf({ shadow: 'enorme' })).toEqual({});
  });
});

const EFFECTS = { shadow: 'deep', rotate: 30 } as const;
const MOTION = { motion: 'dot', speed: 'fast' } as const;
const EACH_TYPE: [string, DiagramSpecInput, DiagramSpecInput][] = [
  ['flow', { type: 'flow', nodes: [{ id: 'a' }, { id: 'b' }], edges: [{ from: 'a', to: 'b' }] }, { type: 'flow', nodes: [{ id: 'a', ...EFFECTS }, { id: 'b' }], edges: [{ from: 'a', to: 'b', ...MOTION }] }],
  ['architecture', { type: 'architecture', nodes: [{ id: 'a', title: 'A', source: 'src/a' }, { id: 'b', title: 'B' }], edges: [{ from: 'a', to: 'b' }] }, { type: 'architecture', nodes: [{ id: 'a', title: 'A', source: 'src/a', ...EFFECTS }, { id: 'b', title: 'B' }], edges: [{ from: 'a', to: 'b', ...MOTION }] }],
  ['er', { type: 'er', entities: [{ id: 'a' }, { id: 'b' }], relations: [{ from: 'a', to: 'b' }] }, { type: 'er', entities: [{ id: 'a', ...EFFECTS }, { id: 'b' }], relations: [{ from: 'a', to: 'b', ...MOTION }] }],
  ['class', { type: 'class', classes: [{ id: 'a' }, { id: 'b' }], relations: [{ from: 'a', to: 'b' }] }, { type: 'class', classes: [{ id: 'a', ...EFFECTS }, { id: 'b' }], relations: [{ from: 'a', to: 'b', ...MOTION }] }],
  ['state', { type: 'state', states: [{ id: 'a' }, { id: 'b' }], transitions: [{ from: 'a', to: 'b' }] }, { type: 'state', states: [{ id: 'a', ...EFFECTS }, { id: 'b' }], transitions: [{ from: 'a', to: 'b', ...MOTION }] }],
];

describe.each(EACH_TYPE)('%s', (_type, plain, styled) => {
  it('wraps only the node that asks for it and marks the connection', async () => {
    const svg = await svgOf(styled);
    expect(groupOf(svg, 'oak-node', 'a')).toMatch(/data-h="[\d.]+" data-rotate="30"[^>]*>(<title>src\/a<\/title>)?<g class="oak-shadow-deep"><g class="oak-rot" transform="rotate\(30 [\d.]+ [\d.]+\)">$/);
    expect(svg.match(/oak-rot/g)).toHaveLength(1);
    expect(svg).toMatch(/<g class="oak-edge"[^>]* data-kind="[^"]*" data-motion="dot" data-speed="fast">/);
  });

  it('draws the same as before without the turn, but for the frame, once the wrappers and attributes are taken out', async () => {
    const inside = (svg: string): string => svg.replace(/^<svg[^>]*>/, '');
    const { rotate: _angle, ...shadowed } = EFFECTS;
    const unturned = DiagramSpecSchema.parse(JSON.parse(JSON.stringify(styled).replace(JSON.stringify(EFFECTS).slice(1, -1), JSON.stringify(shadowed).slice(1, -1))));
    const svg = (await renderDiagram(unturned)).svg
      .replace(CAST, '')
      .replace(/<g class="oak-shadow-deep">(.*?)<\/g><\/g>(?=<g class="oak-(?:node|elabel)|<\/svg>|<metadata)/s, '$1</g>')
      .replace(/ data-(?:motion|speed)="[^"]*"/g, '');
    expect(inside(svg)).toBe(inside(await svgOf(plain)));
  });
});

describe('free shapes and composite states', () => {
  it('draws the width by name of a free arrow only with `format`, as before without it', async () => {
    const body = async (weight: string | undefined, more: Record<string, unknown>): Promise<string> => {
      const { svg } = await renderDiagram(parseDiagram({ type: 'flow', ...more, nodes: [{ id: 'a', label: 'A' }], edges: [], shapes: [{ id: 'f', kind: 'arrow', x: 0, y: 300, x2: 90, y2: 300, ...(weight ? { weight } : {}) }] }));
      return /<path class="sh-body"[^>]*>/.exec(svg)?.[0] ?? '';
    };
    expect(await body('thick', { format: 2 })).toContain('stroke-width:2.5');
    expect(await body('thin', { format: 2 })).toContain('stroke-width:1');
    expect(await body(undefined, { format: 2 })).toBe(await body(undefined, {}));
    expect(await body('thick', {})).toContain('stroke-width="2.5"');
  });

  it('wraps a shape and marks a free arrow, keeping the box of the unrotated shape', async () => {
    const svg = await svgOf({
      type: 'flow',
      nodes: [{ id: 'a' }],
      edges: [],
      shapes: [
        { id: 's', kind: 'rect', x: 40, y: 200, width: 100, height: 50, ...EFFECTS },
        { id: 'f', kind: 'arrow', x: 0, y: 300, x2: 90, y2: 300, ...MOTION },
      ],
    });
    expect(groupOf(svg, 'oak-shape', 's')).toMatch(/data-x="40" data-y="200" data-w="100" data-h="50" data-rotate="30" data-kind="rect"><g class="oak-shadow-deep"><g class="oak-rot" transform="rotate\(30 90 225\)">$/);
    expect(svg).toMatch(/<g class="oak-shape sh-arrow" data-id="f"[^>]* data-motion="dot" data-speed="fast">/);
  });

  it('gives a composite state its shadow but never turns it', async () => {
    const svg = await svgOf({ type: 'state', states: [{ id: 'c', ...EFFECTS, states: [{ id: 'in' }] }], transitions: [] });
    expect(svg).toMatch(/<g class="oak-zone" data-id="c"[^>]*><g class="oak-shadow-deep"><g class="oak-cast"><rect [^>]*\/><\/g><rect/);
    expect(svg).not.toMatch(/data-rotate|oak-rot/);
  });
});

describe('what the spec refuses', () => {
  const flow = (shape: object): unknown => ({ type: 'flow', nodes: [], edges: [], shapes: [{ id: 's', x: 0, y: 0, x2: 9, y2: 9, ...shape }] });

  it('says where each field applies and the range of the turn', () => {
    expect(() => parseDiagram(flow({ kind: 'arrow', shadow: 'soft' }))).toThrow(/no aplican a flechas libres/);
    expect(() => parseDiagram(flow({ kind: 'arrow', rotate: 4 }))).toThrow(/no aplican a flechas libres/);
    expect(() => parseDiagram(flow({ kind: 'rect', motion: 'dot' }))).toThrow(/solo aplican a flechas libres/);
    expect(() => parseDiagram(flow({ kind: 'rect', rotate: 361 }))).toThrow(/rotate va de -360 a 360/);
    expect(() => parseDiagram({ type: 'flow', nodes: [{ id: 'a', shadow: 'big' }], edges: [] })).toThrow(/shadow/);
  });
});

describe('the theme', () => {
  it('carries the filters and their rules into an exported drawing', async () => {
    const svg = standaloneSvg(await svgOf({ type: 'flow', nodes: [{ id: 'a', shadow: 'soft' }], edges: [] }), {});
    for (const kind of ['soft', 'deep', 'hard']) {
      expect(svg).toContain(`<filter id="oak-shadow-${kind}" color-interpolation-filters="sRGB"`);
      expect(svg).toContain(`svg g.oak-shadow-${kind} > g.oak-cast { filter: url(#oak-shadow-${kind}); }`);
    }
    expect(svg).toContain('svg g[class^="oak-shadow-"][class] * { filter: none; }');
  });
});
