import { describe, expect, it } from 'vitest';
import type { JsonObject } from '../model.js';
import { definitionsOf } from './definitions.js';
import { lookIssues } from './names.js';

const flow = (node: JsonObject = {}, more: JsonObject = {}): JsonObject => ({
  type: 'flow',
  format: 2,
  colors: { marca: '#c33c00' },
  styles: { '.critico': { order: 1, stroke: 'marca' } },
  nodes: [{ id: 'a', ...node }, { id: 'b' }],
  edges: [{ from: 'a', to: 'b' }],
  ...more,
});
const without = (doc: JsonObject, ...keys: string[]): JsonObject => Object.fromEntries(Object.entries(doc).filter(([key]) => !keys.includes(key)));
const old = (node: JsonObject): JsonObject => without(flow(node), 'format', 'colors', 'styles');
const pages = (diagram: JsonObject, more: JsonObject = {}): JsonObject => ({ type: 'pages', format: 2, pages: [{ id: 'p', name: 'P', diagram: old({}) }, { id: 'q', name: 'Q', diagram }, { id: 'r', name: 'R', diagram: { file: 'x.oak' } }], ...more });
const paths = (doc: JsonObject): string[] => lookIssues(doc).map(({ path }) => path.join('.'));

describe('lookIssues', () => {
  it.each<[string, JsonObject]>([
    ['names that exist', flow({ class: 'critico', fill: 'marca', textColor: 'teal' })],
    ['a file without format and without anything new', old({ fill: '#ffffff' })],
    ['a pages file', pages(old({ class: 'x' }), { styles: { '.x': { order: 1 } } })],
    ['the names of the page and those of the file', pages({ ...without(flow({ class: ['critico', 'x'] }), 'format') }, { styles: { '.x': { order: 1 } } })],
  ])('finds nothing in %s', (_, doc) => {
    expect(lookIssues(doc)).toEqual([]);
  });

  it('names a class that does not exist, with a hint', () => {
    expect(lookIssues(flow({ class: 'critica' }))).toEqual([{ path: ['nodes', 0, 'class'], message: 'no existe el estilo ".critica". ¿Quisiste decir «critico»?' }]);
  });

  it('names a colour that does not exist, with a hint', () => {
    expect(lookIssues(flow({ fill: 'marc' }))).toEqual([{ path: ['nodes', 0, 'fill'], message: 'no existe el color "marc". ¿Quisiste decir «marca»?' }]);
    expect(lookIssues(flow({ fill: 'constructor' }))).toEqual([{ path: ['nodes', 0, 'fill'], message: 'no existe el color "constructor".' }]);
  });

  it.each<[string, JsonObject, string[]]>([
    ['one class of a list', flow({ class: ['critico', 'nada'] }), ['nodes.0.class.1']],
    ['a class that is not a name', flow({ class: [3] }), ['nodes.0.class.0']],
    ['a class called __proto__', flow({ class: '__proto__' }), ['nodes.0.class']],
    ['a colour of a style', flow({}, { styles: { node: { order: 1, fill: 'nada' } } }), ['styles.node.fill']],
    ['a colour of a connection and of a free shape', flow({}, { edges: [{ from: 'a', to: 'b', color: 'nada' }], shapes: [{ id: 's', kind: 'rect', x: 0, y: 0, color: 'nada' }] }), ['edges.0.color', 'shapes.0.color']],
    ['a colour that is not one', flow({ fill: 'No es' }), ['nodes.0.fill']],
    ['the line of the relations of er', { type: 'er', format: 2, styles: { edge: { order: 1, line: 'dashed', color: 'red' } }, entities: [], relations: [] }, ['styles.edge.line']],
    ['a composite state and its child', { type: 'state', format: 2, states: [{ id: 'a', class: 'x', states: [{ id: 'b', class: 'y' }] }] }, ['states.0.class', 'states.0.states.0.class']],
    ['a page', pages(old({ class: 'nada' })), ['pages.1.diagram.nodes.0.class']],
    ['a shared style', pages(old({}), { styles: { node: { order: 1, fill: 'nada' } } }), ['styles.node.fill']],
    ['format inside a page', pages(without(flow(), 'colors', 'styles')), ['pages.1.diagram.format']],
  ])('gives the path of %s', (_, doc, expected) => {
    expect(paths(doc)).toEqual(expected);
  });

  it.each<[string, JsonObject, string]>([
    ['class', old({ class: 'critico' }), 'nodes.0.class'],
    ['opacity', old({ opacity: 0.5 }), 'nodes.0.opacity'],
    ['a palette fill', old({ fill: 'teal' }), 'nodes.0.fill'],
    ['definitions', without(flow({ class: 'critico' }), 'format'), 'colors'],
    ['a class in a page', without(pages(old({ class: 'x' })), 'format'), 'pages.1.diagram.nodes.0.class'],
  ])('says once which format %s needs', (_, doc, path) => {
    const issues = lookIssues(doc);
    expect(issues.map((issue) => issue.path.join('.'))).toEqual([path]);
    expect(issues[0]?.message).toContain('format 2');
  });

  it('says only that the format is too new', () => {
    expect(lookIssues(flow({ class: 'nada' }, { format: 7 }))).toEqual([{ path: ['format'], message: 'Este archivo usa el formato 7 y este programa entiende hasta el 6.' }]);
    expect(paths(pages(old({ class: 'nada' }), { format: 7 }))).toEqual(['format']);
  });

  it('looks at one page with the definitions of its file', () => {
    const file = pages({}, { styles: { '.x': { order: 1 } } });
    expect(lookIssues(old({ class: 'x' }), definitionsOf(file))).toEqual([]);
    expect(lookIssues(old({ class: 'y' }), definitionsOf(file)).map(({ path }) => path.join('.'))).toEqual(['nodes.0.class']);
    expect(lookIssues(old({ class: 'x' }), definitionsOf(without(file, 'format')))[0]?.message).toContain('format 2');
  });
});
