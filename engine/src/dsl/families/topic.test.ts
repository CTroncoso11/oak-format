import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseOak, toOak } from '../index.js';

const HEAD = 'topic pedidos "Pedidos" format 3\n';
const read = (body: string, head = HEAD): ReturnType<typeof parseOak> => parseOak(head + body);
const backAndForth = (data: unknown): unknown => {
  const text = toOak(data);
  const parsed = parseOak(text);
  expect(parsed.errors, text).toEqual([]);
  expect(toOak(parsed.data)).toBe(text);
  return parsed.data;
};

describe('the first line of a topic', () => {
  it('has the id and the title', () => {
    expect(read('').data).toEqual({ type: 'topic', id: 'pedidos', title: 'Pedidos', format: 3, events: [], groups: [] });
    expect(read('', 'topic pedidos format 3\n').data).toEqual({ type: 'topic', id: 'pedidos', format: 3, events: [], groups: [] });
  });

  it('says that the id is missing, and still reads the format', () => {
    const { data, errors } = read('', 'topic format 3\n');
    expect(errors).toEqual([expect.objectContaining({ line: 1, path: 'id' })]);
    expect(data).toMatchObject({ format: 3 });
    expect(data).not.toHaveProperty('id');
  });

  it('refuses another word on it', () => {
    expect(read('', 'topic pedidos "Pedidos" extra format 3\n').errors).toHaveLength(1);
  });

  it.each(['format', 'right', 'down', '3', 'event', '__proto__'])('keeps an id that is written as the word %s', (id) => {
    const data = { type: 'topic', id, title: 'format 3 "x"', format: 3, events: [], groups: [] };
    expect(backAndForth(data)).toEqual(data);
  });

  it('keeps the title when there is no id', () => {
    const text = toOak({ type: 'topic', title: 'Pedidos', format: 3, events: [], groups: [] });
    expect(text).toContain('title "Pedidos"');
  });
});

describe('the lines of a topic', () => {
  it('reads partitions, events and groups', () => {
    const { data, errors } = read('partitions 3 [key: cliente]\nevent Ana "creado" [partition: 0, offset: 0]\nevent "sin clave"\ngroup correo "Correo" [pace: 1.5s, stop: 2300ms, back: 7300ms, committed: [3, 2, 3]]\ngroup b');
    expect(errors).toEqual([]);
    expect(data).toMatchObject({
      partitions: 3,
      keyName: 'cliente',
      events: [{ key: 'Ana', label: 'creado', partition: 0, offset: 0 }, { label: 'sin clave' }],
      groups: [{ id: 'correo', title: 'Correo', paceMs: 1500, stopMs: 2300, backMs: 7300, committed: [3, 2, 3] }, { id: 'b' }],
    });
  });

  it('puts each error in its word', () => {
    const at = (body: string): string[] => read(body).errors.map(({ line, col, path }) => `${line}:${col} ${path}`);
    expect(at('partitions tres')).toEqual(['2:12 partitions']);
    expect(at('partitions 3\npartitions 4')).toEqual(['3:1 ']);
    expect(at('event a b c')).toEqual(['2:1 ']);
    expect(at('event')).toEqual(['2:1 ']);
    expect(at('group')).toEqual(['2:1 ']);
    expect(at('group g [pace: lento]')).toEqual(['2:10 groups.0.paceMs']);
    expect(at('event a b [offset: 1, color: red]')).toEqual(['2:23 events.0.color']);
    expect(at('otra cosa')).toEqual(['2:1 ']);
    expect(at('a -> b')).toHaveLength(1);
    expect(at('event a b\n  event c d')).toEqual(['3:3 ']);
  });

  it('finds the place of each field', () => {
    const { locate } = read('partitions 3 [key: cliente]\nevent Ana "creado" [offset: 9]\ngroup g [pace: 1s]');
    expect(locate(['id'])).toMatchObject({ line: 1, col: 7 });
    expect(locate(['title'])).toMatchObject({ line: 1, col: 15 });
    expect(locate(['keyName'])).toMatchObject({ line: 2, col: 15 });
    expect(locate(['events', 0, 'offset'])).toMatchObject({ line: 3, col: 21 });
    expect(locate(['groups', 0, 'paceMs'])).toMatchObject({ line: 4, col: 10 });
  });
});

describe('writing a topic', () => {
  it('keeps names that look like the language', () => {
    const data = {
      type: 'topic',
      id: 'p',
      title: '"',
      format: 3,
      partitions: 2,
      keyName: 'a, b]',
      events: [{ key: '->', label: '[x]' }, { key: '', label: '' }, { key: '__proto__', label: 'constructor' }, { key: '#', label: '# no' }, { label: 'dos\nlíneas', partition: 1 }],
      groups: [{ id: 'group', title: 'a "b"' }, { id: '__proto__', paceMs: 0 }],
    };
    expect(backAndForth(data)).toEqual(data);
  });

  it('keeps what is wrong, for its error', () => {
    const data = { type: 'topic', id: 'p', format: 3, partitions: 1.5, events: [{ label: 'x', offset: -1 }], groups: [{ id: 'g', paceMs: -5, stopMs: 1.5 }] };
    expect(JSON.stringify(parseOak(toOak(data)).data)).toContain('-5');
  });

  it('gives the example again', () => {
    const text = readFileSync(new URL('../../../examples/topic-pedidos.oak', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
    const { data, errors } = parseOak(text);
    expect(errors).toEqual([]);
    expect(backAndForth(data)).toEqual(data);
  });

  it('keeps shapes, comments and steps', () => {
    const data = {
      type: 'topic',
      id: 'p',
      format: 3,
      events: [],
      groups: [],
      shapes: [{ id: 'r1', kind: 'rect', x: 0, y: 0, width: 100, height: 40, text: 'Nota' }],
      comments: [{ id: 'c1', x: 1, y: 2, text: 'Hola', replies: [] }],
      animate: { steps: [{ ids: ['r1'], label: 'Primero' }] },
    };
    expect(backAndForth(data)).toEqual(data);
  });
});
