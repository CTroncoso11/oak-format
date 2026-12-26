import { describe, expect, it } from 'vitest';
import type { Dataset } from '../model/data/types.js';
import { SankeySpecSchema } from '../specs/sankey.js';
import { renderSankey, sankeyContent } from './sankey.js';

const spec = (more: object) => SankeySpecSchema.parse({ type: 'sankey', ...more });
const pedidos: Dataset = {
  columns: [
    { name: 'id', type: 'number' },
    { name: 'ciudad', type: 'text' },
    { name: 'pago', type: 'text' },
    { name: 'estado', type: 'text' },
    { name: 'total', type: 'number' },
  ],
  rows: [
    [1, 'Santiago', 'tarjeta', 'pagado', 100],
    [2, 'Santiago', 'tarjeta', 'rechazado', 50],
    [3, 'Temuco', 'caja', 'pagado', 50],
  ],
};
const query = { from: 'pedidos', steps: ['ciudad', 'pago', 'estado'], sum: 'total', color: 'estado' };

describe('sankey schema', () => {
  it('reports loops on the link that closes them, with a code', () => {
    const found = SankeySpecSchema.safeParse({ type: 'sankey', links: [{ from: 'a', to: 'b', value: 1 }, { from: 'b', to: 'a', value: 1 }] });
    expect(found.success).toBe(false);
    expect(found.error?.issues[0]).toMatchObject({ path: ['links', 1], params: { code: 'sankey-loop' } });
  });

  it('refuses values of 0, repeated nodes, too many links and links with data', () => {
    const bad = (more: object): boolean => !SankeySpecSchema.safeParse({ type: 'sankey', ...more }).success;
    expect(bad({ links: [{ from: 'a', to: 'b', value: 0 }] })).toBe(true);
    expect(bad({ nodes: [{ id: 'a' }, { id: 'a' }] })).toBe(true);
    expect(bad({ links: Array.from({ length: 201 }, () => ({ from: 'a', to: 'b', value: 1 })) })).toBe(true);
    expect(bad({ links: Array.from({ length: 31 }, (_, i) => ({ from: `a${i}`, to: `b${i}`, value: 1 })) })).toBe(true);
    expect(bad({ data: { from: 'pedidos', steps: 'ciudad' } })).toBe(true);
    expect(bad({ data: query, links: [{ from: 'a', to: 'b', value: 1 }] })).toBe(true);
  });
});

describe('sankey drawing', () => {
  it('draws bands with their ends, titles, values and percents, escaped', async () => {
    const out = await renderSankey(
      spec({ unit: '$', nodes: [{ id: 'web', title: '<Web> & "app"', color: 'teal' }], links: [{ from: 'web', to: 'ok', value: 3000 }, { from: 'web', to: 'no', value: 1000 }] }),
    );
    expect(out.svg).toContain('data-from="web" data-to="ok"');
    expect(out.svg).toContain('&lt;Web&gt; &amp; &quot;app&quot;');
    expect(out.svg).toContain('$3.000 · 75 %');
    expect(out.svg).toContain('<title>&lt;Web&gt; &amp; &quot;app&quot; a no: $1.000 (25 % del total)</title>');
    expect(out.svg).toContain('var(--c-teal,');
    expect(out.svg).toContain('data-path="nodes.0"');
    expect(out.svg).not.toMatch(/NaN|undefined/);
  });

  it('writes its words in the language of the diagram', async () => {
    const out = await renderSankey(spec({ links: [{ from: 'a', to: 'b', value: 2 }] }));
    expect(out.width).toBeGreaterThan(0);
    expect((await renderSankey(spec({}))).svg).toContain('No hay datos');
  });

  it('colours the bands of a dataset by the color step', async () => {
    const content = sankeyContent(spec({ data: query }), { pedidos });
    expect(content.groups).toEqual(['pagado', 'rechazado']);
    expect(content.groupLevel).toBe(2);
    expect(content.links.filter((l) => l.group === 'rechazado').map((l) => l.value)).toEqual([50, 50]);
    const out = await renderSankey({ ...spec({ data: query }), datasets: { pedidos } });
    expect(out.svg).toContain('data-from="0:Santiago" data-to="1:tarjeta"');
    expect(out.svg).toContain('>estado<');
    expect(out.legend).toContain('rechazado');
  });

  it('takes the title and colour of a written node for its value', async () => {
    const out = await renderSankey({ ...spec({ data: query, nodes: [{ id: 'Santiago', title: 'Capital', color: 'red' }] }), datasets: { pedidos } });
    expect(out.svg).toContain('>Capital<');
    expect(out.svg).toContain('var(--c-red,');
  });

  it('says that there is no data for an unknown dataset, even a name of Object', async () => {
    const out = await renderSankey({ ...spec({ data: { from: 'constructor', steps: ['a', 'b'] } }), datasets: {} });
    expect(out.svg).toContain('No hay datos');
  });
});
