import { describe, expect, it } from 'vitest';
import type { JsonObject } from '../../model/model.js';
import { knownNames, referenceIssues } from '../names.js';
import { thrownBy } from '../../test-utils/thrown-by.js';

const commit = (id?: string): JsonObject => ({ do: 'commit', ...(id === undefined ? {} : { id }) });
const branch = (name: string): JsonObject => ({ do: 'branch', name });
const checkout = (name: string): JsonObject => ({ do: 'checkout', name });
const merge = (name: string, id?: string): JsonObject => ({ do: 'merge', name, ...(id === undefined ? {} : { id }) });
const pick = (id: string): JsonObject => ({ do: 'cherry-pick', id });

const graph = (...actions: JsonObject[]): JsonObject => ({ type: 'gitgraph', actions });
const found = (diagram: JsonObject): string[] => referenceIssues(diagram).map(({ path, message }) => `${path.join('.')} | ${message}`);

const WRONG: [name: string, diagram: JsonObject, expected: string[]][] = [
  [
    'branches that are not there, in every place',
    graph(commit(), checkout('dev'), commit(), checkout('main'), merge('dev'), branch('main')),
    [
      'actions.1.name | gitgraph: no se puede hacer checkout de "dev": la rama no existe. Créala antes con { "do": "branch" }.',
      'actions.4.name | gitgraph: no se puede hacer merge de "dev": la rama no existe. Créala antes con { "do": "branch" }.',
      'actions.5.name | gitgraph: la rama "main" ya existe.',
    ],
  ],
  [
    'merges with nothing in them',
    graph(branch('vacia'), checkout('main'), merge('vacia'), merge('vacia'), merge('main'), branch('d'), checkout('main'), merge('d')),
    [
      'actions.2.name | gitgraph: la rama "vacia" no tiene commits para hacer merge.',
      'actions.4.name | gitgraph: no se puede hacer merge de "main" en sí misma.',
      'actions.7.name | gitgraph: "main" ya contiene todos los commits de "d"; el merge no tiene cambios.',
    ],
  ],
  [
    'a merge into a branch without commits',
    graph(branch('d'), commit(), checkout('main'), merge('d'), merge('d')),
    ['actions.3 | gitgraph: la rama "main" no tiene commits; haz un commit antes del merge.', 'actions.4.name | gitgraph: "main" ya contiene todos los commits de "d"; el merge no tiene cambios.'],
  ],
  [
    'commits that are there twice, or that cannot be copied',
    graph(commit('a'), commit('a'), branch('d'), commit('b'), pick('b'), pick('z'), checkout('main'), merge('d', 'm'), checkout('d'), commit(), pick('m')),
    [
      'actions.1.id | gitgraph: el id de commit "a" está repetido.',
      'actions.4.id | gitgraph: cherry-pick de "b": el commit ya está en la rama "d".',
      'actions.5.id | gitgraph: cherry-pick de "z": no existe ningún commit con ese id.',
      'actions.10.id | gitgraph: cherry-pick de "m": no se puede copiar un commit de merge.',
    ],
  ],
  ['a story without commits', graph(branch('d'), checkout('main')), ['actions | gitgraph: no hay commits que dibujar.']],
];

describe('the names of a gitgraph', () => {
  it.each(WRONG)('tells %s', async (_name, diagram, expected) => {
    expect(found(diagram)).toEqual(expected);
    expect(await thrownBy(diagram)).toEqual([referenceIssues(diagram)[0]?.message]);
  });

  it.each<[string, JsonObject, number]>([
    ['a wrong checkout', graph(commit(), branch('dev'), checkout('main'), checkout('devv'), commit('x'), checkout('main'), merge('dev'), pick('x')), 1],
    ['a branch made twice', graph(commit(), branch('dev'), commit(), checkout('main'), branch('dev'), commit('y'), merge('dev'), checkout('main'), pick('y')), 1],
    ['a merge of a wrong name', graph(branch('dev'), commit(), checkout('main'), merge('devv'), checkout('dev'), merge('main')), 1],
    ['a repeated commit', graph(commit('a'), branch('dev'), commit('a'), checkout('main'), pick('a'), merge('dev')), 1],
    ['an action that cannot be read', graph(commit(), { do: 'branch' }, commit(), checkout('main'), branch('d'), checkout('main'), merge('d')), 0],
  ])('invents nothing after %s', (_name, diagram, count) => {
    expect(found(diagram)).toHaveLength(count);
  });

  it('is fast with a long story of merges', () => {
    const actions = [commit(), ...Array.from({ length: 500 }, (_, i) => [branch(`b${i}`), commit(), checkout('main'), merge(`b${i}`)]).flat()];
    const started = performance.now();
    expect(referenceIssues(graph(...actions))).toEqual([]);
    expect(performance.now() - started).toBeLessThan(100);
  });

  it('knows the branches and the commits that there are at that point', () => {
    const diagram = graph(commit('a'), branch('dev'), commit('b'), checkout('mian'), pick('c'), branch('later'), commit('c'));
    expect(knownNames(diagram, ['actions', 3, 'name'])).toEqual(['main', 'dev']);
    expect(knownNames(diagram, ['actions', 4, 'id'])).toEqual(['a', 'b']);
    expect(knownNames(diagram, ['actions', 5, 'name'])).toBeUndefined();
  });
});
