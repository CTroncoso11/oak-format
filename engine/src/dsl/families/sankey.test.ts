import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SankeySpecSchema } from '../../specs/sankey.js';
import { DocParser, DocWriter } from '../document.js';
import { buildTree } from '../lexer.js';
import type { JsonObject } from '../values.js';
import { sankey } from './sankey.js';

function read(body: string): { data: JsonObject; doc: DocParser } {
  const data: JsonObject = {};
  const doc = new DocParser(data);
  sankey.parse(buildTree(body), doc);
  return { data, doc };
}

function write(data: JsonObject): string {
  const w = new DocWriter(data, new Set([...sankey.keywords, 'unit', 'set']));
  sankey.write(w);
  return w.toString();
}

describe('sankey family', () => {
  it('reads nodes and links', () => {
    const { data, doc } = read('web "Sitio web" [color: teal]\nweb -> pagado : 120\nweb -> no : 0.5');
    expect(doc.errors).toEqual([]);
    expect(data).toEqual({
      nodes: [{ id: 'web', title: 'Sitio web', color: 'teal' }],
      links: [
        { from: 'web', to: 'pagado', value: 120 },
        { from: 'web', to: 'no', value: 0.5 },
      ],
    });
    expect(doc.locate(['links', 0, 'value'])).toMatchObject({ line: 2, col: 17 });
  });

  it('writes back what it read, with reserved and hostile names', () => {
    const data: JsonObject = {
      nodes: [{ id: 'data', title: 'a: "b" [c]' }, { id: 'node' }, { id: 'unit', title: '->' }, { id: '__proto__', color: '#ff0000' }],
      links: [
        { from: 'data', to: 'constructor', value: 1e21 },
        { from: 'node', to: 'toString', value: 3 },
      ],
    };
    const text = write(data);
    const again = read(text);
    expect(again.doc.errors).toEqual([]);
    expect(again.data).toEqual(data);
  });

  it('writes back a data line', () => {
    const { data, doc } = read('data pedidos [steps: [ciudad, pago, estado], sum: total, color: estado]');
    expect(doc.errors).toEqual([]);
    expect(data.data).toEqual({ from: 'pedidos', steps: ['ciudad', 'pago', 'estado'], sum: 'total', color: 'estado' });
    expect(read(write(data)).data).toEqual(data);
  });

  it.each([
    ['a -> b', 1],
    ['a -> b : ', 1],
    ['a --> b : 3', 3],
    ['a -> b : mucho', 10],
    ['a -> b : 3 4', 1],
    ['a -> b : 3 [peso: 2]', 13],
    [': 3', 1],
    ['a\n  b', 3],
  ])('reports %j at its token without throwing', (body, col) => {
    expect(read(body).doc.errors[0]).toMatchObject({ col });
  });

  it('reads the example file, and its spec is valid', () => {
    const [, ...body] = readFileSync(new URL('../../../examples/sankey-pedidos.oak', import.meta.url), 'utf8').split(/\r?\n/);
    const { data, doc } = read(body.filter((line) => !/^(title|unit) /.test(line)).join('\n'));
    expect(doc.errors).toEqual([]);
    expect(SankeySpecSchema.safeParse({ type: 'sankey', ...data }).success).toBe(true);
  });
});
