import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseOak } from '../dsl/index.js';
import { langFrom } from '../i18n/lang.js';
import { inlinePages } from '../model/look/elements.js';
import { isObject, type JsonObject } from '../model/model.js';
import { readDiagram } from '../read-diagram.js';
import { expectBestTime } from '../test-utils/best-time.js';
import { thrownBy } from '../test-utils/thrown-by.js';
import { knownNames, referenceIssues } from './names.js';

const box = (id: string, more: JsonObject = {}): JsonObject => ({ id, title: id, ...more });
const line = (from: string, to: string, more: JsonObject = {}): JsonObject => ({ from, to, ...more });

const found = (diagram: JsonObject): string[] => referenceIssues(diagram).map(({ path, message }) => `${path.join('.')} | ${message}`);

/** Each one with two or more mistakes; the first is the one that stops the drawing. */
const WRONG: [name: string, diagram: JsonObject, expected: string[]][] = [
  [
    'architecture',
    {
      type: 'architecture',
      nodes: [box('a'), box('b')],
      zones: [{ id: 'z', title: 'Z', nodes: [box('a'), box('c')], zones: [{ id: 'b', title: 'B', nodes: [box('d')] }] }],
      edges: [line('a', 'd'), line('a', 'z'), line('x', 'y')],
    },
    [
      'zones.0.nodes.0.id | Id repetido: "a".',
      'zones.0.zones.0.id | Id repetido: "b".',
      'edges.1.to | Conexión a → z: no existe el nodo "z".',
      'edges.2.from | Conexión x → y: no existe el nodo "x".',
      'edges.2.to | Conexión x → y: no existe el nodo "y".',
    ],
  ],
  [
    'architecture with rows',
    { type: 'architecture', format: 3, nodes: [box('api', { endpoints: [{ id: 'crear', method: 'POST', path: '/pedidos' }] }), box('web')], edges: [line('web', 'api.crear'), line('nadie', 'api.borrar'), line('web', 'otra.crear')] },
    ['edges.1.from | Conexión nadie → api: no existe el nodo "nadie".', 'edges.2.to | Conexión web → otra.crear: no existe el nodo "otra.crear".'],
  ],
  [
    'flow',
    {
      type: 'flow',
      nodes: [{ id: 'a' }, { id: 'b' }, { id: 'a' }],
      edges: [line('a', 'zz')],
      lanes: [{ id: 'l1', title: 'Uno', nodes: ['a', 'b', 'c'] }, { id: 'l2', title: 'Dos', nodes: ['b'] }],
    },
    [
      'nodes.2.id | Id repetido: "a".',
      'edges.0.to | Conexión a → zz: no existe el nodo "zz".',
      'lanes.0.nodes.2 | Carril "l1": no existe el nodo "c".',
      'lanes.1.nodes.0 | El nodo "b" está en dos carriles.',
    ],
  ],
  [
    'er',
    { type: 'er', entities: [{ id: 'pedido' }, { id: 'cliente' }, { id: 'pedido' }], relations: [line('pedido', 'client'), line('cliente', 'pedido')] },
    ['entities.2.id | Id repetido: "pedido".', 'relations.0.to | Conexión pedido → client: no existe el nodo "client".'],
  ],
  [
    'class',
    {
      type: 'class',
      classes: [{ id: 'A' }, { id: 'B' }, { id: 'B' }],
      relations: [line('A', 'Nada', { kind: 'inheritance' }), line('Otra', 'A')],
      namespaces: [
        { id: 'n', title: 'N', classes: ['A', 'C'] },
        { id: 'n', title: 'N', classes: ['A'] },
        { id: 'B', title: 'B', classes: [] },
      ],
    },
    [
      'classes.2.id | Id repetido: "B".',
      'namespaces.1.id | Id repetido: "n".',
      'namespaces.0.classes.1 | Namespace "n": no existe la clase "C".',
      'namespaces.1.classes.0 | La clase "A" está en dos namespaces.',
      'namespaces.2.id | Id repetido: "B".',
      'relations.0.to | Conexión Nada → A: no existe el nodo "Nada".',
      'relations.1.from | Conexión Otra → A: no existe el nodo "Otra".',
    ],
  ],
  [
    'state',
    { type: 'state', states: [{ id: 'a' }, { id: 'c', states: [{ id: 'd' }, { id: 'a' }] }], transitions: [line('a', 'c'), line('d', 'e'), line('f', 'd')] },
    ['states.1.states.1.id | Id repetido: "a".', 'transitions.1.to | Conexión d → e: no existe el nodo "e".', 'transitions.2.from | Conexión f → d: no existe el nodo "f".'],
  ],
  [
    'sequence',
    {
      type: 'sequence',
      participants: [{ id: 'u' }, { id: 'api' }, { id: 'u' }],
      steps: [
        { note: 'Hola', over: ['u', 'nadie'] },
        { block: 'alt', steps: [line('u', 'apy')], else: [{ steps: [line('bd', 'u'), { note: 'Fin', over: ['bd'] }] }] },
      ],
    },
    [
      'participants.2.id | Id repetido: "u".',
      'steps.1.steps.0.to | Mensaje u → apy: no existe el participante "apy".',
      'steps.1.else.0.steps.0.from | Mensaje bd → u: no existe el participante "bd".',
      'steps.0.over.1 | Nota "Hola": no existe el participante "nadie".',
      'steps.1.else.0.steps.1.over.0 | Nota "Fin": no existe el participante "bd".',
    ],
  ],
  [
    'shapes and comments',
    {
      type: 'flow',
      nodes: [{ id: 'a' }],
      edges: [],
      shapes: [{ id: 's', kind: 'rect', x: 0, y: 0 }, { id: 'a', kind: 'rect', x: 0, y: 0 }, { id: 'f', kind: 'arrow', x: 0, y: 0, x2: 9, y2: 9, from: 'nada', to: 's' }],
      comments: [{ id: 'c1', x: 0, y: 0, text: '', on: 's' }, { id: 'c2', x: 0, y: 0, text: '', on: 'b' }],
    },
    ['shapes.1.id | Forma a: el id ya lo usa un elemento del diagrama; cambia el id de la forma "a".', 'comments.1.on | Comentario c2: no existe el elemento "b".'],
  ],
  [
    'comments',
    { type: 'mindmap', root: { text: 'Idea' }, comments: [{ id: 'c1', x: 0, y: 0, text: '', on: 'x' }, { id: 'c2', x: 0, y: 0, text: '', on: 'c1' }] },
    ['comments.0.on | Comentario c1: no existe el elemento "x".', 'comments.1.on | Comentario c2: no existe el elemento "c1".'],
  ],
  [
    'sankey',
    { type: 'sankey', format: 3, links: [line('a', 'b', { value: 1 }), line('b', 'a', { value: 1 }), line('c', 'c', { value: 1 }), line('b', 'c', { value: 1 })] },
    ['links.1 | El flujo no puede volver atrás: a -> b -> a.', 'links.2 | El flujo no puede volver atrás: c -> c.'],
  ],
];

describe('referenceIssues', () => {
  it.each(WRONG)('gives every wrong name of %s, each in its field', async (_name, diagram, expected) => {
    expect(found(diagram)).toEqual(expected);
    const said = referenceIssues(diagram).map(({ message }) => message);
    const thrown = await thrownBy(diagram);
    expect(thrown.length).toBeGreaterThan(0);
    expect(thrown).toContain(said[0]);
  });

  it('speaks the language of the person', () => {
    langFrom(() => 'en');
    try {
      expect(found({ type: 'flow', nodes: [], edges: [line('a', 'a')] })).toEqual(['edges.0.from | Connection a → a: node "a" does not exist.', 'edges.0.to | Connection a → a: node "a" does not exist.']);
    } finally {
      langFrom(() => 'es');
    }
  });

  it('knows the rows of a box from format 3 on, and a page takes the format of its file', async () => {
    const diagram: JsonObject = { type: 'architecture', nodes: [box('api', { endpoints: [{ id: 'crear', path: '/' }] }), box('web')], edges: [line('web', 'api.crear')] };
    expect(found(diagram)).toEqual(['edges.0.to | Conexión web → api.crear: no existe el nodo "api.crear".']);
    expect(await thrownBy(diagram)).toEqual(referenceIssues(diagram).map(({ message }) => message));
    expect(referenceIssues(diagram, 3)).toEqual([]);
  });

  it('leaves a row that its box does not have to the checks of the data', async () => {
    const diagram: JsonObject = { type: 'architecture', format: 3, nodes: [box('api', { endpoints: [{ id: 'crear', method: 'POST', path: '/' }] }), box('web')], edges: [line('web', 'api.borrar')] };
    expect(referenceIssues(diagram)).toEqual([]);
    expect(await thrownBy(diagram)).toEqual([]);
    expect(readDiagram(diagram).notices.map(({ path }) => path)).toEqual([['edges', 0, 'to']]);
  });

  it('never throws, and leaves to the schema what has not the right shape', () => {
    const junk = [null, 7, 'x', '', [], {}, [null, 3, {}, { id: 4 }, { id: '' }, { from: 'a' }, { from: 1, to: 2 }]];
    const keys = ['nodes', 'zones', 'edges', 'lanes', 'entities', 'relations', 'classes', 'namespaces', 'states', 'transitions', 'participants', 'steps', 'sections', 'holidays', 'markers', 'baseline', 'today', 'actions', 'links', 'shapes', 'comments', 'mainBranch'];
    const types = ['architecture', 'flow', 'er', 'class', 'state', 'sequence', 'gantt', 'gitgraph', 'sankey', 'topic', 'toString', 3, null];
    for (const type of types) {
      expect(referenceIssues({ type })).toEqual([]);
      for (const value of junk) {
        expect(referenceIssues({ type, ...Object.fromEntries(keys.map((key) => [key, value])) })).toEqual([]);
        for (const key of keys) expect(() => knownNames({ type, [key]: value }, [key, 0, 'from'])).not.toThrow();
      }
    }
  });

  it('does not fall with a file that nests without end', () => {
    let zone: JsonObject = { id: 'z', title: 'Z' };
    for (let i = 0; i < 50_000; i++) zone = { id: `z${i}`, title: 'Z', zones: [zone] };
    expect(referenceIssues({ type: 'architecture', zones: [zone] })).toEqual([]);
  });

  const examples = readdirSync(new URL('../../examples', import.meta.url)).filter((file) => /\.(?:json|oak)$/.test(file) && file !== 'code-map.json');
  it.each(examples)('finds nothing in the example %s', (file) => {
    const text = readFileSync(new URL(`../../examples/${file}`, import.meta.url), 'utf8');
    const data: unknown = file.endsWith('.oak') ? parseOak(text).data : JSON.parse(text);
    if (!isObject(data)) throw new Error('not an object');
    const pages = inlinePages(data);
    const diagrams = pages.length > 0 ? pages.map(({ diagram }) => diagram) : [data];
    for (const diagram of diagrams) expect(referenceIssues(diagram, data.format)).toEqual([]);
  });

  it('checks 2,000 connections in no time', () => {
    const nodes = Array.from({ length: 400 }, (_, i) => box(`n${i}`));
    const edges = Array.from({ length: 2000 }, (_, i) => line(`n${i % 400}`, i % 10 === 0 ? 'nada' : `n${(i * 7) % 400}`));
    const diagram: JsonObject = { type: 'architecture', nodes, edges, comments: [{ id: 'c', x: 0, y: 0, text: '', on: 'n1' }] };
    expect(referenceIssues(diagram)).toHaveLength(200);
    expectBestTime(5, () => {
      const started = performance.now();
      referenceIssues(diagram);
      return performance.now() - started;
    });
  });
});

describe('knownNames', () => {
  const names = (diagram: JsonObject, ...path: (string | number)[]): readonly string[] | undefined => knownNames(diagram, path);

  it('gives what the end of a connection can name', () => {
    const arch: JsonObject = { type: 'architecture', format: 3, nodes: [box('a', { endpoints: [{ id: 'r' }] })], zones: [{ id: 'z', title: 'Z', nodes: [box('b')] }] };
    expect(names(arch, 'edges', 0, 'to')).toEqual(['a', 'a.r', 'b']);
    expect(names({ type: 'state', states: [{ id: 'c', states: [{ id: 'd' }] }] }, 'transitions', 0, 'from')).toEqual(['c', 'd']);
    expect(names({ type: 'er', entities: [{ id: 'e' }] }, 'relations', 0, 'from')).toEqual(['e']);
    expect(names(arch, 'nodes', 0, 'id')).toBeUndefined();
    expect(names(arch, 'edges', 0, 'label')).toBeUndefined();
  });

  it('gives what a lane, a namespace, a step and a comment can name', () => {
    const flow: JsonObject = { type: 'flow', nodes: [{ id: 'a' }], lanes: [], shapes: [{ id: 's', kind: 'rect' }, { id: 'f', kind: 'arrow' }] };
    expect(names(flow, 'lanes', 0, 'nodes', 3)).toEqual(['a']);
    expect(names(flow, 'comments', 0, 'on')).toEqual(['a', 's', 'f']);
    expect(names(flow, 'shapes', 1, 'to')).toEqual(['a', 's']);
    expect(names({ type: 'class', classes: [{ id: 'A' }] }, 'namespaces', 0, 'classes', 0)).toEqual(['A']);
    const sequence: JsonObject = { type: 'sequence', participants: [{ id: 'u' }] };
    expect(names(sequence, 'steps', 0, 'else', 1, 'steps', 2, 'to')).toEqual(['u']);
    expect(names(sequence, 'steps', 0, 'over', 1)).toEqual(['u']);
    expect(names({ type: 'sankey', nodes: [{ id: 'a' }], links: [line('a', 'b')] }, 'links', 0, 'to')).toEqual(['a', 'b']);
  });
});
