import { describe, expect, it } from 'vitest';
import { ClassSpecSchema, type ClassSpec } from '../specs/class.js';
import { classKind, parseMember } from '../size/class.js';
import { renderClass } from './class.js';

const spec = (input: unknown): ClassSpec => ClassSpecSchema.parse(input);

const model = {
  type: 'class',
  namespaces: [{ id: 'ns', title: 'dominio', classes: ['Precio', 'PrecioLista'] }],
  classes: [
    { id: 'Lista', attributes: ['- id: UUID'], methods: ['+ agregar(p: Precio): void'] },
    { id: 'Precio', stereotype: 'abstract', attributes: ['# monto: Dinero'], methods: ['+ calcular(): Dinero*'] },
    { id: 'PrecioLista', methods: ['+ calcular(): Dinero'] },
    { id: 'Regla', stereotype: 'interface', methods: ['+ aplicar(): void'] },
    { id: 'Redondeo', status: 'prop' },
  ],
  relations: [
    { from: 'Lista', to: 'Precio', kind: 'composition', fromCard: '1', toCard: '1..*' },
    { from: 'PrecioLista', to: 'Precio', kind: 'inheritance' },
    { from: 'Redondeo', to: 'Regla', kind: 'implementation' },
    { from: 'Lista', to: 'Regla', kind: 'dependency', label: 'usa' },
  ],
};

const box = (svg: string, id: string): { x: number; y: number } => {
  const m = new RegExp(`data-id="${id}" data-x="([-\\d.]+)" data-y="([-\\d.]+)"`).exec(svg);
  return { x: Number(m?.[1]), y: Number(m?.[2]) };
};

describe('parseMember', () => {
  it('splits visibility, name and signature and reads Mermaid suffixes', () => {
    expect(parseMember('+ calcular(x: int): Dinero$')).toEqual({ vis: '+', name: 'calcular', rest: '(x: int): Dinero', isStatic: true, isAbstract: false });
    expect(parseMember('#monto: Dinero')).toMatchObject({ vis: '#', name: 'monto', rest: ': Dinero' });
    expect(parseMember('aplicar()*')).toMatchObject({ vis: undefined, name: 'aplicar', rest: '()', isAbstract: true });
    expect(parseMember('CLP')).toMatchObject({ name: 'CLP', rest: '' });
  });

  it('classifies stereotypes', () => {
    expect(classKind('«interface»')).toBe('interface');
    expect(classKind('Abstracta')).toBe('abstract');
    expect(classKind('enum')).toBe('enum');
    expect(classKind('service')).toBe('class');
  });
});

describe('renderClass', () => {
  it('renders classes, namespaces as zones and edges with route metadata', async () => {
    const out = await renderClass(spec(model));
    expect(out.svg).toContain('data-oak="class"');
    expect(out.svg).toContain('<metadata class="oak-route">');
    expect(out.svg.match(/class="oak-node"/g)).toHaveLength(5);
    expect(out.svg).toContain('class="oak-zone" data-id="ns"');
    expect(out.svg.match(/class="oak-edge" data-index="\d"/g)).toHaveLength(4);
    expect(out.svg).toContain('class="oak-elabel" data-index="3"');
    expect(out.svg).toContain('«abstract»');
    expect(out.svg).toContain('cls-name cls-name-abstract cls-italic');
    expect(out.svg).toContain('cls-name cls-name-interface"');
  });

  it('uses the right UML ends', async () => {
    const out = await renderClass(spec(model));
    expect(out.svg).toMatch(/data-index="0"[^>]*><path class="cls-line cls-tone" d="[^"]+" marker-start="url\(#oak-cls-diamond-filled\)"/);
    expect(out.svg).toMatch(/data-index="1"[^>]*><path class="cls-line cls-tone" d="[^"]+" marker-start="url\(#oak-cls-triangle\)"/);
    expect(out.svg).toMatch(/data-index="2"[^>]*><path class="cls-line cls-tone cls-dash" d="[^"]+" marker-start="url\(#oak-cls-triangle\)"/);
    expect(out.svg).toMatch(/data-index="3"[^>]*><path class="cls-line cls-tone cls-dash" d="[^"]+" marker-end="url\(#oak-cls-open\)"/);
    expect(out.svg).toContain('>1..*<');
  });

  it('lays generalisations out with the parent upstream', async () => {
    const out = await renderClass(spec(model));
    expect(box(out.svg, 'Precio').y).toBeLessThan(box(out.svg, 'PrecioLista').y);
    expect(box(out.svg, 'Regla').y).toBeLessThan(box(out.svg, 'Redondeo').y);
  });

  it('lists the relation kinds used in the legend', async () => {
    const out = await renderClass(spec(model));
    for (const label of ['Generalización', 'Realización', 'Composición', 'Dependencia', 'Interfaz', 'Elemento propuesto']) expect(out.legend).toContain(label);
    expect(out.legend).not.toContain('Agregación');
  });

  it('pins classes to the given positions', async () => {
    const out = await renderClass(spec({ ...model, positions: { Lista: { x: 500, y: 40 } } }));
    expect(box(out.svg, 'Lista')).toMatchObject({ x: 500, y: 40 });
  });

  it('draws the new UML kinds, objects and label-only shapes with one selection body', async () => {
    const rich = spec({
      type: 'class',
      classes: [
        { id: 'obj', kind: 'object', label: 'objeto: Clase', attributes: ['campo = valor'], methods: ['metodoOculto()'] },
        { id: 'pkg', kind: 'package', label: 'Paquete', stereotype: 'domain', attributes: ['oculto'] },
        { id: 'comp', kind: 'component', label: 'Componente' },
        { id: 'nod', kind: 'node', label: 'Nodo' },
        { id: 'act', kind: 'actor', label: 'Actor' },
        { id: 'uc', kind: 'usecase', label: 'Caso de uso' },
        { id: 'note', kind: 'note', label: 'Nota' },
      ],
      relations: [],
    });
    const out = await renderClass(rich);
    for (const c of rich.classes) {
      const group = new RegExp(`<g class="oak-node" data-id="${c.id}"[^>]*>([\\s\\S]*?)<\\/g>`).exec(out.svg)?.[1] ?? '';
      expect((group.match(/\bdata-body(?=[\s/>])/g) ?? []).length, c.id).toBe(1);
    }
    const group = (id: string): string => new RegExp(`<g class="oak-node" data-id="${id}"[^>]*>([\\s\\S]*?)<\\/g>`).exec(out.svg)?.[1] ?? '';
    expect(group('obj')).toContain('cls-static');
    expect(group('obj')).toContain('campo');
    expect(group('obj')).not.toContain('metodoOculto');
    expect(group('pkg')).toContain('«domain»');
    expect(group('pkg')).not.toContain('oculto');
    expect(group('pkg')).toContain('class="oak-body" data-body');
    expect(group('act')).toContain('class="oak-body" data-body');
    expect(group('uc')).toMatch(/<ellipse[^>]*data-body/);
    expect(group('comp')).toMatch(/<rect[^>]*data-body/);
  });

  it('honours w and h overrides and wraps a narrow label shape', async () => {
    const fixed = await renderClass(spec({ type: 'class', classes: [{ id: 'p', kind: 'package', label: 'Paquete', w: 240, h: 160 }], relations: [] }));
    const box = (svg: string, id: string): { width: number; height: number } => {
      const m = new RegExp(`data-id="${id}"[^>]*data-w="([\\d.]+)" data-h="([\\d.]+)"`).exec(svg);
      return { width: Number(m?.[1]), height: Number(m?.[2]) };
    };
    expect(box(fixed.svg, 'p')).toEqual({ width: 240, height: 160 });
    const label = 'uno dos tres cuatro cinco seis siete ocho nueve diez';
    const wide = await renderClass(spec({ type: 'class', classes: [{ id: 'x', kind: 'note', label }], relations: [] }));
    const narrow = await renderClass(spec({ type: 'class', classes: [{ id: 'x', kind: 'note', label, w: 80 }], relations: [] }));
    expect(box(narrow.svg, 'x').height).toBeGreaterThanOrEqual(box(wide.svg, 'x').height);
    const lines = (svg: string): number => (new RegExp(`<g class="oak-node" data-id="x"[^>]*>([\\s\\S]*?)<\\/g>`).exec(svg)?.[1] ?? '').match(/class="t-lbl/g)?.length ?? 0;
    expect(lines(narrow.svg)).toBeGreaterThan(lines(wide.svg));
  });

  it('always draws the three compartments for class-like shapes, even when empty', async () => {
    const groupOf = (svg: string, id: string): string =>
      new RegExp(`<g class="oak-node" data-id="${id}"[^>]*>([\\s\\S]*?)<\\/g>`).exec(svg)?.[1] ?? '';
    const sepCount = (svg: string, id: string): number => (groupOf(svg, id).match(/class="cls-sep /g) ?? []).length;
    const headOf = (svg: string, id: string): number =>
      Number(/class="[^"]*cls-head[^"]*"[^>]*height="([\d.]+)"/.exec(groupOf(svg, id))?.[1]);
    const heightOf = (svg: string, id: string): number =>
      Number(new RegExp(`data-id="${id}"[^>]*data-h="([\\d.]+)"`).exec(svg)?.[1]);

    const expectHeight = (svg: string, id: string, expected: number): void => {
      expect(Math.abs(heightOf(svg, id) - expected), id).toBeLessThan(1);
    };
    const empty = await renderClass(spec({ type: 'class', classes: [{ id: 'Vacia' }], relations: [] }));
    expect(sepCount(empty.svg, 'Vacia')).toBe(2);
    expectHeight(empty.svg, 'Vacia', headOf(empty.svg, 'Vacia') + 12 + 12);

    const onlyAttrs = await renderClass(
      spec({ type: 'class', classes: [{ id: 'SoloDatos', attributes: ['- x: int'] }], relations: [] }),
    );
    expect(sepCount(onlyAttrs.svg, 'SoloDatos')).toBe(2);
    expect(groupOf(onlyAttrs.svg, 'SoloDatos')).toContain('x');
    expectHeight(onlyAttrs.svg, 'SoloDatos', headOf(onlyAttrs.svg, 'SoloDatos') + 10 + 15 + 12);

    const onlyMethods = await renderClass(
      spec({ type: 'class', classes: [{ id: 'SoloMetodos', methods: ['+ hacer(): void'] }], relations: [] }),
    );
    expect(sepCount(onlyMethods.svg, 'SoloMetodos')).toBe(2);
    expectHeight(onlyMethods.svg, 'SoloMetodos', headOf(onlyMethods.svg, 'SoloMetodos') + 12 + 10 + 15);

    const variants = [
      { id: 'Abstracta', stereotype: 'abstract' },
      { id: 'Interfaz', stereotype: 'interface' },
      { id: 'Enum', stereotype: 'enumeration', attributes: ['A'] },
      { id: 'Dato', stereotype: 'dataType' },
    ];
    const all = await renderClass(spec({ type: 'class', classes: variants, relations: [] }));
    for (const v of variants) {
      expect(sepCount(all.svg, v.id), v.id).toBe(2);
      expectHeight(all.svg, v.id, headOf(all.svg, v.id) + (v.attributes ? 10 + 15 : 12) + 12);
    }
  });

  it('keeps two compartments with one separator for objects', async () => {
    const out = await renderClass(
      spec({
        type: 'class',
        classes: [
          { id: 'obj', kind: 'object', label: 'objeto: Clase', attributes: ['campo = valor'], methods: ['oculto()'] },
          { id: 'objVacio', kind: 'object', label: 'vacio: Clase' },
        ],
        relations: [],
      }),
    );
    const groupOf = (id: string): string =>
      new RegExp(`<g class="oak-node" data-id="${id}"[^>]*>([\\s\\S]*?)<\\/g>`).exec(out.svg)?.[1] ?? '';
    const heightOf = (id: string): number =>
      Number(new RegExp(`data-id="${id}"[^>]*data-h="([\\d.]+)"`).exec(out.svg)?.[1]);
    const headOf = (id: string): number =>
      Number(/class="[^"]*cls-head[^"]*"[^>]*height="([\d.]+)"/.exec(groupOf(id))?.[1]);
    for (const id of ['obj', 'objVacio']) {
      expect((groupOf(id).match(/class="cls-sep /g) ?? []).length, id).toBe(1);
    }
    expect(groupOf('obj')).toContain('campo');
    expect(groupOf('obj')).not.toContain('oculto');
    expect(Math.abs(heightOf('obj') - (headOf('obj') + 10 + 15))).toBeLessThan(1);
    expect(Math.abs(heightOf('objVacio') - (headOf('objVacio') + 12))).toBeLessThan(1);
  });

  it('rejects bad namespaces', async () => {
    await expect(renderClass(spec({ ...model, namespaces: [{ id: 'x', title: 'x', classes: ['Nada'] }] }))).rejects.toThrow('"Nada"');
    await expect(
      renderClass(spec({ ...model, namespaces: [{ id: 'a', title: 'a', classes: ['Lista'] }, { id: 'b', title: 'b', classes: ['Lista'] }] })),
    ).rejects.toThrow('dos namespaces');
  });
});
