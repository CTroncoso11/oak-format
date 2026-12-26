import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { diagnose, parseSource, type Diagnostic } from './source-map.js';
import { DiagramSpecSchema } from './types.js';

function tree(text: string): NonNullable<ReturnType<typeof parseSource>['tree']> {
  const p = parseSource(text);
  if (!p.tree) throw new Error('JSON de prueba inválido');
  return p.tree;
}

function zodErrorFor(text: string): z.ZodError {
  const r = DiagramSpecSchema.safeParse(JSON.parse(text));
  if (r.success) throw new Error('se esperaba un error de validación');
  return r.error;
}

const at = (d: Diagnostic | undefined): [number, number, number] | undefined => (d ? [d.line, d.col, d.endCol] : undefined);

describe('parseSource', () => {
  it('returns data and tree for valid JSON', () => {
    const p = parseSource('{\n  "a": [1, 2],\n  "b": { "c": null }\n}');
    expect(p.errors).toEqual([]);
    expect(p.data).toEqual({ a: [1, 2], b: { c: null } });
    expect(p.tree?.type).toBe('object');
  });

  it.each([
    ['empty text', '', 'JSON: se esperaba un valor', [1, 1, 2]],
    ['whitespace only', '   \n ', 'JSON: se esperaba un valor', [2, 2, 3]],
    ['missing comma between properties', '{\n  "a": 1\n  "b": 2\n}', 'JSON: falta ","', [3, 3, 6]],
    ['missing colon', '{"a" 1}', 'JSON: falta ":"', [1, 6, 7]],
    ['unclosed object', '{\n "a": 1', 'JSON: falta "}"', [2, 8, 9]],
    ['unclosed array', '[1, 2', 'JSON: falta "]"', [1, 6, 7]],
    ['trailing comma', '{"a":1,}', 'JSON: se esperaba un nombre de propiedad', [1, 8, 9]],
    ['non-string key', '{1: 2}', 'JSON: se esperaba un nombre de propiedad', [1, 2, 3]],
    ['line comment', '{\n // hola\n "a": 1}', 'JSON: comentario no permitido en JSON', [2, 2, 9]],
    ['missing value', '{"a": }', 'JSON: se esperaba un valor', [1, 7, 8]],
    ['bare word', '{"a": tru}', 'JSON: símbolo inválido', [1, 7, 10]],
    ['unterminated string', '{"a": "abc', 'JSON: string sin cerrar', [1, 7, 11]],
    ['invalid escape', '{"a": "\\q"}', 'JSON: escape inválido', [1, 7, 11]],
    ['invalid unicode escape', '{"a":"\\u12"}', 'JSON: secuencia unicode inválida', [1, 6, 12]],
    ['raw control character in a string', '{"a": "x\ty"}', 'JSON: carácter inválido', [1, 7, 12]],
  ])('reports %s with a Spanish message on the right line/col', (_name, text, message, pos) => {
    const p = parseSource(text);
    expect(p.data).toBeUndefined();
    expect(p.errors).toHaveLength(1);
    expect(p.errors[0]?.message).toBe(message);
    expect(at(p.errors[0])).toEqual(pos);
    expect(p.errors[0]?.path).toBe('');
  });

  it('reports only the first syntax error', () => {
    expect(parseSource('{"a" 1, "b" 2, "c" 3}').errors).toHaveLength(1);
  });

  it('keeps the span inside the line of the error', () => {
    const d = parseSource('{\n  "a": "sin cerrar\n}').errors[0];
    expect(d?.line).toBe(2);
    expect(d && d.endCol > d.col).toBe(true);
    expect(d?.endCol).toBeLessThanOrEqual('  "a": "sin cerrar'.length + 1);
  });
});

describe('diagnose with a ZodError', () => {
  const text = [
    '{',
    '  "type": "flow",',
    '  "nodes": [',
    '    { "id": "ok" },',
    '    { "id": "mal id", "icon": "nope" }',
    '  ],',
    '  "edges": []',
    '}',
  ].join('\n');

  it('places each issue on the property that holds the bad value', () => {
    const ds = diagnose(text, tree(text), zodErrorFor(text));
    expect(ds.map((d) => d.path).sort()).toEqual(['nodes.1.icon', 'nodes.1.id']);
    const id = ds.find((d) => d.path === 'nodes.1.id');
    expect(at(id)).toEqual([5, 7, 21]);
    expect(id?.message).toBe('id: solo letras, números, _ . -');
    expect(ds.find((d) => d.path === 'nodes.1.icon')?.line).toBe(5);
  });

  it('falls back to the closest existing parent when the key is missing', () => {
    const missing = '{\n  "type": "flow",\n  "nodes": [\n    { "kind": "start" }\n  ],\n  "edges": []\n}';
    const [d] = diagnose(missing, tree(missing), zodErrorFor(missing));
    expect(d?.path).toBe('nodes.0.id');
    expect(d?.message).toBe('Entrada inválida: se esperaba texto, recibido indefinido');
    expect(d?.line).toBe(4);
    expect(d?.col).toBe(5);
  });

  it('uses the root and "(raíz)" for an issue without a path', () => {
    const plain = '{\n  "x": 1\n}';
    const err = z.string().safeParse(1);
    if (err.success) throw new Error('unreachable');
    expect(diagnose(plain, tree(plain), err.error)).toEqual([{ line: 1, col: 1, endCol: 2, message: err.error.issues[0]?.message, path: '(raíz)' }]);
  });

  it('points a missing top-level key at the whole document', () => {
    const noEdges = '{\n  "type": "flow",\n  "nodes": [{ "id": "a" }]\n}';
    const [d] = diagnose(noEdges, tree(noEdges), zodErrorFor(noEdges));
    expect(d?.path).toBe('edges');
    expect(d?.line).toBe(1);
  });
});

describe('diagnose with a render error naming a quoted value', () => {
  const text = [
    '{',
    '  "type": "flow",',
    '  "nodes": [{ "id": "a" }],',
    '  "lanes": [{ "id": "l", "title": "L", "nodes": ["a", "b"] }],',
    '  "positions": { "b": { "x": 1, "y": 2 } },',
    '  "edges": [',
    '    { "from": "a", "to": "b" }',
    '  ]',
    '}',
  ].join('\n');

  it('prefers the occurrence inside edges for "Conexión" messages', () => {
    const [d] = diagnose(text, tree(text), new Error('Conexión a → b: no existe el nodo "b".'));
    expect(d?.path).toBe('edges.0.to');
    expect(at(d)).toEqual([7, 20, 29]);
  });

  it('uses the first string occurrence for other messages and skips property keys', () => {
    const [d] = diagnose(text, tree(text), new Error('Carril "l": no existe el nodo "b".'));
    expect(d?.path).toBe('lanes.0.nodes.1');
    expect(d?.line).toBe(4);
  });

  it('uses the last quoted name when the message has several', () => {
    const [d] = diagnose(text, tree(text), new Error('Gantt: la tarea "zz" depende de "l", que no existe'));
    expect(d?.path).toBe('lanes.0.id');
  });

  it('falls back to line 1 when the name is not in the text or there are no quotes', () => {
    expect(diagnose(text, tree(text), new Error('no existe el nodo "fantasma"'))).toEqual([
      { line: 1, col: 1, endCol: 2, message: 'no existe el nodo "fantasma"', path: '' },
    ]);
    expect(diagnose(text, tree(text), 'falló')).toEqual([{ line: 1, col: 1, endCol: 2, message: 'falló', path: '' }]);
  });

  it('handles CRLF line endings', () => {
    const crlf = text.replace(/\n/g, '\r\n');
    const [d] = diagnose(crlf, tree(crlf), new Error('Conexión a → b: no existe el nodo "b".'));
    expect(at(d)).toEqual([7, 20, 29]);
  });
});
