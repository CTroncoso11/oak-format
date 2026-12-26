import { describe, expect, it } from 'vitest';
import { MindmapSpecSchema, type MindmapSpec } from '../specs/mindmap.js';
import { renderMindmap, specPath } from './mindmap.js';
import { layoutMindmap, splitBranches, type MindBox } from './mindmap-layout.js';

type Input = Parameters<typeof MindmapSpecSchema.parse>[0];

const leaf = (label: string): { label: string } => ({ label });

function spec(layout: 'both' | 'right'): MindmapSpec {
  const input: Input = {
    type: 'mindmap',
    layout,
    root: {
      label: 'Plataforma de precios',
      icon: 'payment',
      children: [
        { label: 'Ingesta', children: [{ tech: 'gcp.pubsub', children: [leaf('DLQ'), leaf('Orden por SKU')] }, leaf('Validación')] },
        { label: 'Motor', note: 'reglas y promociones', children: [leaf('Core API'), { label: 'IA', status: 'prop' }] },
        { label: 'Tiendas', children: [leaf('Balanzas'), leaf('POS'), { label: 'Etiquetas electrónicas con un texto bastante largo', status: 'risk' }] },
        { label: 'Analítica', children: [leaf('BigQuery')] },
        { label: 'Operación', children: [leaf('Grafana'), { label: 'Alertas', status: 'open' }] },
      ],
    },
  };
  return MindmapSpecSchema.parse(input);
}

const intersects = (a: MindBox, b: MindBox): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe('mindmap layout', () => {
  for (const layout of ['both', 'right'] as const) {
    it(`no node overlaps another (${layout})`, () => {
      const { boxes } = layoutMindmap(spec(layout));
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i];
          const b = boxes[j];
          if (a && b) expect(intersects(a, b), `${a.path} / ${b.path}`).toBe(false);
        }
      }
    });
  }

  it('balances level-1 branches on both sides', () => {
    const { boxes } = layoutMindmap(spec('both'));
    const root = boxes.find((b) => b.depth === 0);
    const firsts = boxes.filter((b) => b.depth === 1);
    expect(root).toBeDefined();
    expect(firsts.some((b) => b.side === -1)).toBe(true);
    expect(firsts.some((b) => b.side === 1)).toBe(true);
    for (const b of firsts) {
      if (root) expect(b.side > 0 ? b.x >= root.x + root.width : b.x + b.width <= root.x).toBe(true);
    }
  });

  it('keeps every branch to the right with layout right', () => {
    const { boxes } = layoutMindmap(spec('right'));
    expect(boxes.filter((b) => b.depth > 0).every((b) => b.side === 1)).toBe(true);
  });

  it('children inherit the level-1 colour', () => {
    const { boxes } = layoutMindmap(spec('both'));
    for (const b of boxes.filter((x) => x.depth > 1)) {
      const branch = boxes.find((x) => x.depth === 1 && b.path.startsWith(`${x.path}.`));
      expect(b.color).toBe(branch?.color);
    }
  });

  it('splits by weight keeping order', () => {
    expect(splitBranches([100, 100, 100, 100])).toBe(2);
    expect(splitBranches([300, 50, 50, 50, 50])).toBe(1);
    expect(splitBranches([80])).toBe(1);
  });
});

describe('mind map size overrides', () => {
  it('honours w/h overrides on the rendered box and wraps a narrow width', () => {
    const sized = MindmapSpecSchema.parse({ type: 'mindmap', root: { label: 'Mapa', w: 300, h: 120 } });
    const box = layoutMindmap(sized).boxes[0];
    expect(box?.width).toBe(300);
    expect(box?.height).toBe(120);
    const label = 'uno dos tres cuatro cinco seis siete ocho nueve diez';
    const wide = layoutMindmap(MindmapSpecSchema.parse({ type: 'mindmap', root: { label } })).boxes[0];
    const narrow = layoutMindmap(MindmapSpecSchema.parse({ type: 'mindmap', root: { label, w: 100 } })).boxes[0];
    expect((narrow?.lines.length ?? 0)).toBeGreaterThan(wide?.lines.length ?? 0);
    expect(narrow?.height ?? 0).toBeGreaterThan(wide?.height ?? 0);
  });

  it('marks one selection body on every mind map node', async () => {
    const out = await renderMindmap(spec('both'));
    for (const m of out.svg.matchAll(/<g class="oak-node[^"]*"[^>]*>([\s\S]*?)<\/g>/g)) {
      expect((m[1] ?? '').match(/\bdata-body(?=[\s/>])/g)?.length).toBe(1);
    }
  });
});

describe('renderMindmap', () => {
  it('renders nodes with path ids, tech labels and a legend', async () => {
    const out = await renderMindmap(spec('both'));
    expect(out.svg).toContain('data-oak="mindmap"');
    expect(out.svg).toContain('data-id="0"');
    expect(out.svg).toContain('data-id="0.0.0.1"');
    expect(out.svg).toContain('Pub/Sub');
    expect(out.svg).toContain('mm-link');
    expect(out.legend).toContain('Propuesta');
    expect(out.legend).toContain('Riesgo');
    expect(out.width).toBeGreaterThan(0);
  });

  it('exposes the JSON path of every node for the visual editor', async () => {
    const out = await renderMindmap(spec('both'));
    expect(out.svg).toContain('data-id="0" data-path="root"');
    expect(out.svg).toContain('data-id="0.0.0.1" data-path="root.children.0.children.0.children.1"');
    expect(specPath('0.2')).toBe('root.children.2');
  });
});
