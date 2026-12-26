import { describe, expect, it } from 'vitest';
import type { BodyFormat } from '../types.js';
import { readBody } from './read.js';
import type { BodyNode, BodyToken, BodyView } from './types.js';

function view(format: BodyFormat, text: string, type?: string): BodyView {
  const read = readBody({ format, text, ...(type ? { type } : {}) });
  if ('problem' in read) throw new Error(`${read.problem} at ${read.line}`);
  return read;
}
const whole = (tokens: BodyToken[][]): string => tokens.map((line) => line.map((t) => t.text).join('')).join('\n');
const covered = (tokens: BodyToken[][]): string => tokens.map((line) => line.map((t) => (t.private ? '•' : t.text)).join('')).join('\n');
const child = (node: BodyNode, ...keys: (string | number)[]): BodyNode => {
  const [key, ...rest] = keys;
  if (key === undefined) return node;
  const next = typeof key === 'number' ? node.children?.[key] : node.children?.find((c) => c.key === key);
  if (!next) throw new Error(`no ${key}`);
  return child(next, ...rest);
};
const problem = (format: BodyFormat, text: string): [string, number | undefined] => {
  const read = readBody({ format, text });
  return 'problem' in read ? [read.problem, read.line] : ['none', undefined];
};

describe('json', () => {
  it('keeps long digits, lines and names like __proto__', () => {
    const text = '{\n  "id": 123456789012345678901234567890,\n  "__proto__": {"constructor": 1.50},\n  "ok": true,\n  "n": null\n}';
    const { tree, tokens } = view('json', text);
    expect(child(tree, 'id')).toMatchObject({ kind: 'number', value: '123456789012345678901234567890', line: 2 });
    expect(child(tree, '__proto__', 'constructor').value).toBe('1.50');
    expect(child(tree, 'n').kind).toBe('null');
    expect(whole(tokens)).toBe(text);
  });
  it('covers the whole object or list under a private name', () => {
    const { tree, tokens } = view('json', '{"tarjeta": {"n": "4111",\n "mes": [1, 2]}, "a": "b", "token": "x"}');
    expect(child(tree, 'tarjeta', 'mes', 1).private).toBe(true);
    expect(child(tree, 'a').private).toBe(false);
    expect(covered(tokens)).toBe('{"tarjeta": •\n •, "a": "b", "token": •}');
  });
  it('gives a table for a list of objects without leaking nested values', () => {
    const { table } = view('json', '[{"a": 1, "c": {"rut": "1-9"}}, {"b": "x", "rut": "2-7"}]');
    expect(table).toEqual({ columns: ['a', 'c', 'b', 'rut'], rows: [['1', '{"rut":"•••"}', '', ''], ['', '', 'x', '2-7']] });
  });
  it('gives the GraphQL view of a query', () => {
    const { graphql } = view('json', JSON.stringify({ query: 'mutation {\n  login(password: "hola") { id }\n}' }));
    expect(covered(graphql ?? [])).toBe('mutation {\n  login(password: •) { id }\n}');
    expect(view('json', '{"query": "zapatillas"}').graphql).toBeUndefined();
  });
  it('says where it breaks and still hides', () => {
    expect(problem('json', '{\n "a": 1,\n}')).toEqual(['json-syntax', 3]);
    expect(problem('json', '[01]')[0]).toBe('json-syntax');
    expect(problem('json', '['.repeat(5000))[0]).toBe('too-deep');
    const read = readBody({ format: 'json', text: '{"token": "abc",' });
    expect(covered(read.tokens)).toBe('•');
  });
});

describe('xml', () => {
  const text =
    '<?xml version="1.0"?>\n<pedido id="7" rut="1-9">\n  <!-- hola -->\n  <password tipo="md5">abc &amp; def</password>\n  <productos><producto>1</producto><producto>2</producto></productos>\n  <tarjeta><numero>4111</numero></tarjeta>\n  <nota><![CDATA[<b>]]></nota><vacio/>\n</pedido>';
  it('reads attributes, lists, CDATA and entities', () => {
    const { tree, tokens } = view('xml', text);
    expect(tree.key).toBe('pedido');
    expect(child(tree, '@id')).toMatchObject({ kind: 'number', value: '7', line: 2 });
    expect(child(tree, 'productos').kind).toBe('list');
    expect(child(tree, 'password', '#texto').value).toBe('abc & def');
    expect(child(tree, 'nota').value).toBe('<b>');
    expect(whole(tokens)).toBe(text);
  });
  it('covers attributes and elements with attributes', () => {
    const shown = covered(view('xml', text).tokens);
    expect(shown).toContain('rut="•"');
    expect(shown).toContain('<password tipo="•">•</password>');
    expect(shown).toContain('<tarjeta>•</tarjeta>');
    expect(shown).not.toMatch(/4111|abc|md5|1-9/);
  });
  it('hides pass and cvv attributes', () => {
    expect(covered(view('xml', "<a pass='x' cvv=\"123\"/>").tokens)).toBe("<a pass='•' cvv=\"•\"/>");
  });
  it('gives problems', () => {
    expect(problem('xml', '<a>\n<b>\n</a>')).toEqual(['xml-tag', 3]);
    expect(problem('xml', '<a></a><b/>')[0]).toBe('xml-syntax');
    expect(problem('xml', '<a>')[0]).toBe('xml-tag');
    expect(problem('xml', 'hola')[0]).toBe('xml-syntax');
    expect(problem('xml', '<a>'.repeat(3000))[0]).toBe('too-deep');
  });
});

describe('yaml', () => {
  const text = [
    '---',
    '# pedido',
    'cliente:',
    '  nombre: "Ana \\"A\\""  # comentario',
    "  correo: 'ana@mail.cl'",
    'productos:',
    '- nombre: Zapatillas',
    '  precio: 45990',
    '- - a',
    '  - ~',
    'tarjeta:',
    '  numero: 4111',
    '  # viejo 5555',
    'nota: |',
    '  uno',
    '  dos',
    '',
    'largo: >-',
    '  tres',
    '  cuatro',
    'vacio: []',
    'url: http://a.cl/x#y',
  ].join('\n');
  it('reads nested maps, lists, quotes and blocks', () => {
    const { tree, tokens } = view('yaml', text);
    expect(child(tree, 'cliente', 'nombre').value).toBe('Ana "A"');
    expect(child(tree, 'productos', 0, 'precio')).toMatchObject({ kind: 'number', line: 8 });
    expect(child(tree, 'productos', 1, 1).kind).toBe('null');
    expect(child(tree, 'nota').value).toBe('uno\ndos\n');
    expect(child(tree, 'largo').value).toBe('tres cuatro');
    expect(child(tree, 'vacio').children).toEqual([]);
    expect(child(tree, 'url').value).toBe('http://a.cl/x#y');
    expect(whole(tokens)).toBe(text);
  });
  it('covers by indentation', () => {
    const shown = covered(view('yaml', text).tokens);
    expect(shown).toContain('  correo: •\n');
    expect(shown).toContain('tarjeta:\n  •\n  •\nnota');
    expect(shown).not.toMatch(/ana@|4111|5555/);
  });
  it('covers a private list and block', () => {
    expect(covered(view('yaml', 'tokens:\n- a\n- b\nclave: |\n  x\n  y\nz: 1').tokens)).toBe('tokens:\n•\n•\nclave: •\n  •\n  •\nz: 1');
  });
  it('names what it does not read', () => {
    expect(problem('yaml', 'a: [1, 2]')[0]).toBe('yaml-unsupported');
    expect(problem('yaml', 'a: &x 1')[0]).toBe('yaml-unsupported');
    expect(problem('yaml', 'a: uno\n  dos')[0]).toBe('yaml-unsupported');
    expect(problem('yaml', 'a: 1\n---\nb: 2')[0]).toBe('yaml-unsupported');
    expect(problem('yaml', 'a:\n\tb: 1')).toEqual(['yaml-indent', 2]);
    expect(problem('yaml', 'a:\n    b: 1\n  c: 2')[0]).toBe('yaml-indent');
    expect(problem('yaml', 'a: 1\nsuelto')[0]).toBe('yaml-syntax');
    expect(problem('yaml', 'a: "sin fin')[0]).toBe('yaml-syntax');
  });
});

describe('csv, form and multipart', () => {
  it('reads csv and covers the column', () => {
    const text = 'id;correo;nota\r\n1;a@b.cl;"dos\r\n""líneas"""\r\n2;;';
    const { table, tokens, tree } = view('csv', text);
    expect(table).toEqual({ columns: ['id', 'correo', 'nota'], rows: [['1', 'a@b.cl', 'dos\r\n"líneas"'], ['2', '', '']] });
    expect(child(tree, 0, 'correo').private).toBe(true);
    expect(covered(tokens).split('\n')[1]).toBe('1;•;"dos');
    expect(whole(tokens)).toBe(text.replaceAll('\r', ''));
    expect(problem('csv', 'a,b\n1,2,3')).toEqual(['csv-cells', 2]);
    expect(problem('csv', 'a\n"x')[0]).toBe('csv-quote');
  });
  it('decodes a form and covers its fields', () => {
    const { tree, tokens } = view('form', 'nombre=Ana+Mar%C3%ADa&pass=1%202&item=1&item=2&solo');
    expect(child(tree, 'nombre').value).toBe('Ana María');
    expect(child(tree, 'item').kind).toBe('list');
    expect(child(tree, 'solo').value).toBe('');
    expect(covered(tokens)).toBe('nombre=Ana+Mar%C3%ADa&pass=•&item=1&item=2&solo');
    expect(problem('form', 'a=%zz')[0]).toBe('form-encoding');
  });
  const parts = [
    '--x',
    'Content-Disposition: form-data; name="pedido"',
    'Content-Type: application/json',
    '',
    '{"total": 1, "token": "abc"}',
    '--x',
    'Content-Disposition: form-data; name="clave"',
    '',
    'secreta',
    '--x',
    'Content-Disposition: form-data; name="boleta"; filename="b.pdf"',
    'Content-Type: application/pdf',
    '',
    'PDFñ',
    '--x--',
  ];
  it.each(['\n', '\r\n'])('reads multipart with %j', (eol) => {
    const { tree, tokens } = view('multipart', parts.join(eol), 'multipart/form-data; boundary=x');
    expect(child(tree, 'pedido', 'total')).toMatchObject({ value: '1', line: 5 });
    expect(child(tree, 'clave')).toMatchObject({ value: 'secreta', private: true });
    expect(child(tree, 'boleta', 'filename').value).toBe('b.pdf');
    expect(child(tree, 'boleta', 'type').value).toBe('application/pdf');
    expect(child(tree, 'boleta', 'bytes').value).toBe('5');
    expect(covered(tokens)).toContain('{"total": 1, "token": •}');
    expect(covered(tokens)).not.toMatch(/abc|secreta/);
    expect(whole(tokens)).toBe(parts.join('\n'));
  });
  it('finds the boundary itself and gives problems', () => {
    expect(view('multipart', parts.join('\n')).tree.children).toHaveLength(3);
    expect(problem('multipart', 'hola')[0]).toBe('multipart-boundary');
    expect(problem('multipart', '--x\nContent-Disposition: form-data; name="a"\n\n1')[0]).toBe('multipart-part');
  });
});

describe('what is private in the code', () => {
  it.each<[format: 'sql' | 'graphql', text: string, shown: string]>([
    ['sql', "select 1 where password = N'S3CR'", 'select 1 where password = •'],
    ['sql', "select 1 where token in ('S3CR', 'S3CR') and id in (1, 2)", 'select 1 where token in (•, •) and id in (1, 2)'],
    ['sql', "select 1 where token not in ('S3CR')", 'select 1 where token not in (•)'],
    ['sql', "update t set password = crypt('S3CR', 5), name = 'Ana'", "update t set password = crypt(•, •), name = 'Ana'"],
    ['sql', "update t set [password] = 'S3CR' || 'S3CR', \"token\" = $$S3CR$$, n = 1", 'update t set [password] = • || •, "token" = •, n = 1'],
    ['sql', "insert into u (name, password) values (lower(trim('a')), 'S3CR'), ('b', md5(lower('S3CR')))", "insert into u (name, password) values (lower(trim('a')), •), ('b', md5(lower(•)))"],
    ['sql', "insert into u (name, password) select 'a', 'S3CR' from v where x = 'y'", "insert into u (name, password) select 'a', • from v where x = 'y'"],
    ['sql', "-- don't show it\nselect 1 where password = 'S3CR'", "-- don't show it\nselect 1 where password = •"],
    ['sql', "select 1 -- password = 'S3CR'", 'select 1 -- password = •'],
    ['sql', '-- password: S3CR!S3CR, the old one\nselect 1', '-- password: •, the old one\nselect 1'],
    ['sql', '-- the password is stored in another table', '-- the password is stored in another table'],
    ['sql', "select password, 'x' from t where name = 'y'", "select password, 'x' from t where name = 'y'"],
    ['graphql', 'query ($password: String = "S3CR", $n: Int = 3) { a }', 'query ($password: String = •, $n: Int = 3) { a }'],
    ['graphql', 'query ($tokens: [String!]! = ["S3CR", "S3CR"]) { a }', 'query ($tokens: [String!]! = [•, •]) { a }'],
    ['graphql', 'mutation { login(password: """S3CR""", name: "ana") { id } }', 'mutation { login(password: •, name: "ana") { id } }'],
    ['graphql', 'mutation { login(card: { number: "S3CR", year: 9 }, name: "ana") { id } }', 'mutation { login(card: { number: •, year: • }, name: "ana") { id } }'],
  ])('covers the values of %s: %s', (format, text, shown) => {
    expect(covered(view(format, text).tokens)).toBe(shown);
  });

  it('covers the values of an operation that a JSON body carries as text', () => {
    const { tree, tokens } = view('json', String.raw`[{ "query": "mutation {\n  \u0061: login(password: \"S3CR\", name: \"ana\") { ok } }" }, { "query": "zapatillas" }]`);
    expect(covered(tokens)).toBe(String.raw`[{ "query": "mutation {\n  \u0061: login(password: •, name: \"ana\") { ok } }" }, { "query": "zapatillas" }]`);
    expect([child(tree, 0, 'query').private, child(tree, 1, 'query').private]).toEqual([true, false]);
  });

  it.each<[string, string, string]>([
    ['application/yaml', 'user: ana\npassword: S3CR', 'text'],
    ['application/x-www-form-urlencoded', 'user=ana&password=S3CR', 'text'],
    ['application/sql', "select 1 where password = 'S3CR'", 'text'],
    ['text/csv', 'user,password\nana,S3CR', 'text'],
  ])('covers a part of a multipart of type %s, also in a file', (type, content) => {
    for (const file of ['', '; filename="a.txt"']) {
      const text = `--x\nContent-Disposition: form-data; name="data"${file}\nContent-Type: ${type}\n\n${content}\n--x--`;
      const shown = covered(view('multipart', text, 'multipart/form-data; boundary=x').tokens);
      expect(shown).not.toContain('S3CR');
      expect(shown).toContain(type);
    }
  });
});

describe('sql, graphql and text', () => {
  it('colours sql and covers private literals', () => {
    const text = "INSERT INTO u (id, password, rut)\nVALUES (1, 'a,b', '1-9'), (2, 'c', NULL);\nUPDATE u SET token = 'z' WHERE id = 1 -- fin";
    const { tokens, tree } = view('sql', text);
    expect(covered(tokens)).toBe("INSERT INTO u (id, password, rut)\nVALUES (1, •, •), (2, •, •);\nUPDATE u SET token = • WHERE id = 1 -- fin");
    expect(tree.private).toBe(true);
    expect(tokens[0]?.[0]).toEqual({ text: 'INSERT', kind: 'word' });
    expect(whole(tokens)).toBe(text);
  });
  it('keeps text as it is', () => {
    const { tokens, tree } = view('text', 'uno\n\ndos');
    expect(tokens).toEqual([[{ text: 'uno', kind: 'plain' }], [], [{ text: 'dos', kind: 'plain' }]]);
    expect(tree).toMatchObject({ kind: 'text', private: false });
    expect(view('graphql', 'query { a }').tokens[0]?.[0]).toEqual({ text: 'query', kind: 'word' });
  });
});
