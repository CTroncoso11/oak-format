import { describe, expect, it } from 'vitest';
import { ErSpecSchema, type ErSpec } from '../specs/er.js';
import * as erModule from './er.js';
import { CARD_MARKER, renderEr } from './er.js';
import { markerDef, markerGlyph } from './markers.js';
import { routeMeta } from './test-helpers.js';

const spec = (input: unknown): ErSpec => ErSpecSchema.parse(input);

const catalog = {
  type: 'er',
  entities: [
    { id: 'categoria', label: 'Categoría', columns: [{ name: 'id', type: 'int', key: 'pk' }, { name: 'padre', type: 'int', key: 'fk', nullable: true }] },
    { id: 'producto', columns: [{ name: 'sku', type: 'varchar(20)', key: 'pk' }, { name: 'ean', key: 'uk', note: 'código de barras' }, { name: 'nombre' }] },
    { id: 'historial', status: 'prop', columns: [] },
  ],
  relations: [
    { from: 'categoria', to: 'producto', label: 'clasifica', identifying: true },
    { from: 'producto', to: 'historial', fromCard: 'one', toCard: 'many', status: 'prop' },
    { from: 'categoria', to: 'categoria', fromCard: 'zero-one', toCard: 'zero-many' },
  ],
};

const box = (svg: string, id: string): { x: number; y: number; h: number } => {
  const m = new RegExp(`data-id="${id}" data-x="([-\\d.]+)" data-y="([-\\d.]+)" data-w="[-\\d.]+" data-h="([-\\d.]+)"`).exec(svg);
  return { x: Number(m?.[1]), y: Number(m?.[2]), h: Number(m?.[3]) };
};

describe('renderEr', () => {
  it('renders entity cards, edges with crow-foot markers and route metadata', async () => {
    const out = await renderEr(spec(catalog));
    expect(out.svg).toContain('data-oak="er"');
    expect(out.svg).toContain('<metadata class="oak-route">');
    expect(out.svg.match(/class="oak-node"/g)).toHaveLength(3);
    expect(out.svg.match(/class="oak-edge" data-index="\d"/g)).toHaveLength(3);
    expect(out.svg.match(/class="oak-edge" data-index="\d" data-from="[^"]+" data-to="[^"]+" data-kind="plain"/g)).toHaveLength(3);
    expect(out.svg).toContain('marker-start="url(#oak-er-one-base)" marker-end="url(#oak-er-zero-many-base)"');
    expect(out.svg).toContain('marker-end="url(#oak-er-many-prop)"');
    expect(out.svg).toContain('<marker id="oak-er-zero-one-base"');
    expect(out.svg).toContain('class="oak-elabel" data-index="0"');
    expect(out.svg).toContain('>Categoría<');
    expect(out.svg).toContain('>categoria<');
    expect(out.svg).toContain('código de barras');
  });

  it('marks identifying relations solid and the rest dashed', async () => {
    const out = await renderEr(spec(catalog));
    expect(out.svg).toContain('class="er-line er-tone-base" d=');
    expect(out.svg).toContain('class="er-line er-tone-prop er-nonid" d=');
  });

  it('sizes cards by column count', async () => {
    const out = await renderEr(spec(catalog));
    expect(box(out.svg, 'producto').h).toBeGreaterThan(box(out.svg, 'categoria').h);
    expect(box(out.svg, 'historial').h).toBeLessThan(box(out.svg, 'categoria').h);
  });

  it('builds a legend with cardinalities, keys and nullable marker', async () => {
    const out = await renderEr(spec(catalog));
    for (const label of ['Relación identificadora', 'Relación no identificadora', 'Cero o muchos', 'Uno o muchos', 'Clave primaria', 'Clave foránea', 'Clave única', 'Admite nulos', 'Elemento propuesto']) {
      expect(out.legend).toContain(label);
    }
    expect((await renderEr(spec({ ...catalog, legend: false }))).legend).toBe('');
  });

  it('pins entities to the given positions', async () => {
    const out = await renderEr(spec({ ...catalog, positions: { producto: { x: 600, y: 300 } } }));
    expect(box(out.svg, 'producto')).toMatchObject({ x: 600, y: 300 });
  });

  it('rejects unknown entities and duplicated ids', async () => {
    await expect(renderEr(spec({ ...catalog, relations: [{ from: 'categoria', to: 'nada' }] }))).rejects.toThrow('"nada"');
    await expect(renderEr(spec({ ...catalog, entities: [...catalog.entities, { id: 'producto' }] }))).rejects.toThrow('Id repetido');
  });

  it('marks one selection body on each entity and honours w/h overrides', async () => {
    const out = await renderEr(spec(catalog));
    for (const e of catalog.entities) {
      const group = new RegExp(`<g class="oak-node" data-id="${e.id}"[^>]*>([\\s\\S]*?)<\\/g>`).exec(out.svg)?.[1] ?? '';
      expect((group.match(/\bdata-body(?=[\s/>])/g) ?? []).length, e.id).toBe(1);
    }
    const grown = await renderEr(spec({ ...catalog, entities: catalog.entities.map((e) => (e.id === 'producto' ? { ...e, w: 260, h: 180 } : e)) }));
    expect(box(grown.svg, 'producto')).toMatchObject({ h: 180 });
    expect(/data-id="producto"[^>]*data-w="([\d.]+)"/.exec(grown.svg)?.[1]).toBe('260');
  });

  it('keeps the manual path of a relation', async () => {
    const path = { via: [{ x: 500, y: -60 }], exit: 'top', enter: 'top', labelAt: 0.4 } as const;
    const out = await renderEr(spec({ ...catalog, relations: [{ ...catalog.relations[0], ...path }, ...catalog.relations.slice(1)] }));
    expect(routeMeta(out.svg)?.edges[0]).toMatchObject({ from: 'categoria', to: 'producto', ...path });
    expect(/<g class="oak-edge" data-index="0"[^]*?<\/g>/.exec(out.svg)?.[0]).toContain('Q500 -60 ');
  });

  it('maps every cardinality to its crow-foot marker and drops CARD_GLYPH', () => {
    expect(CARD_MARKER).toEqual({
      one: 'cf-one',
      'zero-one': 'cf-zero-one',
      many: 'cf-many',
      'zero-many': 'cf-zero-many',
    });
    expect('CARD_GLYPH' in erModule).toBe(false);
  });

  it('renders the same crow-foot marker shapes and legend glyphs', async () => {
    const out = await renderEr(spec(catalog));
    const expected: readonly (readonly ['one' | 'zero-one' | 'many' | 'zero-many', string])[] = [
      ['one', 'base'],
      ['zero-many', 'base'],
      ['many', 'prop'],
      ['zero-one', 'base'],
    ];
    for (const [card, tone] of expected) {
      const glyph = markerGlyph(CARD_MARKER[card]);
      expect(glyph, card).toBeDefined();
      expect(out.svg, card).toContain(markerDef(`oak-er-${card}-${tone}`, glyph!, `er-tone-${tone}`));
    }
    const zeroMany = markerGlyph('cf-zero-many')!;
    expect(zeroMany.body).toContain('M11 7L22 1.5');
    expect(zeroMany.body).toContain('oak-mk-ring');
    expect(out.svg).toContain('<circle class="oak-mk-ring" cx="5.5" cy="7" r="3.4"/>');
    expect(out.legend).toContain('Uno o muchos');
    expect(out.legend).toContain('Cero o muchos');
    expect(out.legend).toContain('Cero o uno');
    expect(out.legend).toContain(markerGlyph('cf-many')!.body);
    expect(out.legend).toContain(markerGlyph('cf-zero-many')!.body);
  });
});
