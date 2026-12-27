import { afterEach, describe, expect, it } from 'vitest';
import { langFrom } from '../i18n/lang.js';
import { analyze } from './analyze.js';

const ARCH = 'architecture right format 3';

/** `line «the marked words» message`, with `~` when it is only a notice. */
const said = (text: string, format: 'oak' | 'json' = 'oak'): string[] =>
  analyze(text, format).problems.map(({ line, col, endCol, message, isNotice }) => `${line} «${(text.split(/\r?\n/)[line - 1] ?? '').slice(col - 1, endCol - 1)}»${isNotice ? '~' : ''} ${message}`);

/** Only the words. */
const marked = (text: string, format: 'oak' | 'json' = 'oak'): string[] => said(text, format).map((line) => /«(.*?)»/.exec(line)?.[1] ?? '');

afterEach(() => langFrom(() => 'es'));

describe('the problems of a text', () => {
  it('come all at once and in its order: those of the text, of the fields, of the names', () => {
    const text = `${ARCH}\n\napi "API" [tehc: react, radius: 90]\ndb "Datos" [tech: postgress, fill: marac]\n\napi -> dbb [motion: latido\napp -> db`;
    expect(marked(text)).toEqual(['tehc', '90', 'postgress', 'marac', 'dbb', '[', 'latido', 'app']);
  });

  it('go on the exact word', () => {
    const wrong: [line: string, word: string][] = [
      ['a "A" [tehc: react]', 'tehc'],
      ['a "A" [tech:raect]', 'raect'],
      ['a "A" [tech: "raect"]', '"raect"'],
      ['a "A" [rotate: mucho]', 'mucho'],
      ['a "A" [class: [caro, barato]]', 'caro'],
      ['b -> zz', 'zz'],
      ['b -> b [motion: latido]', 'latido'],
      ['b "Otra"', 'b'],
      ['a', 'a'],
      ['shape s rect "S"', 's'],
      ['motion latido 600ms', 'latido'],
      ['a "A" [icon: dbb] # una nota', 'dbb'],
    ];
    for (const [line, word] of wrong) expect(marked(`${ARCH}\nb "B"\n${line}`)[0], line).toBe(word);
  });

  it('are told once when the reader, the schema and the names see the same one', () => {
    expect(said(`${ARCH}\nstyle .a [colr: red]\nb "B"`)).toEqual(['2 «colr» "colr" no es una propiedad de estilo. ¿Quisiste decir «color»?']);
    expect(said('flow\na "A"\nshape s rect "S"')).toHaveLength(1);
    expect(marked(`${ARCH}\ndataset t "T"\n  columns id numbre, total number\n  row 1, 2\nb "B"`)).toEqual(['numbre']);
  });

  it('say once that the file needs another format, and nothing when its number is what lacks', () => {
    expect(marked('flow right\na "A" [fill: red]\nb "B" [fill: blue]')).toEqual(['red']);
    expect(said('flow format\na "A" [fill: red]')).toHaveLength(1);
    expect(marked('flow right formt 3\na "A" [fill: red]')).toEqual(['formt']);
  });

  it('are found on each page, with the names that its file shares', () => {
    const text = 'pages "P" [format: 2]\ncolor marca "#112233"\npage uno "Uno"\n  flow\n  a "A" [fill: marca]\n  a -> b\npage dos "Dos"\n  flow\n  c "C" [fill: marc]\n  c -> a';
    expect(said(text)).toEqual([
      '6 «b» Conexión a → b: no existe el nodo "b".',
      '9 «marc»~ no existe el color "marc". ¿Quisiste decir «marca»?',
      '10 «a» Conexión c → a: no existe el nodo "a".',
    ]);
  });

  it('do not blame who uses a name that a line was going to declare', () => {
    expect(marked(`${ARCH}\ncolor marca "rojo"\na "A" [fill: marca]\nb "B" [fill: otro]`)).toEqual(['"rojo"', 'otro']);
    expect(marked('sequence\nparticipnt a "A"\nactor b "B"\nb -> a : hola\nb -> c : hola')).toEqual(['participnt', 'c']);
  });

  it('keep the names when a definition is wrong', () => {
    expect(marked(`${ARCH}\nstyle .a [fill: rojo, weight: gordo]\nb "B" [class: c]`)).toEqual(['rojo', 'gordo', 'c']);
  });

  it('put an id that is there twice on the second one that is written', () => {
    expect(said(`${ARCH}\nzone z "Z"\n  a "A"\na "B"\na "C"`)).toEqual(['4 «a» Id repetido: "a".', '5 «a» Id repetido: "a".']);
  });

  it('speak the language of the person', () => {
    langFrom(() => 'en');
    expect(said(`${ARCH}\na "A" [fill: rad, tech: "x\nb "B" [fill: #112233"]`)).toEqual([
      '2 «rad»~ color "rad" does not exist. Did you mean “red”?',
      '2 «"x» Unclosed quotes: add " at the end of the text.',
      '3 «#112233"» This color has only one of its quotes: "#112233".',
    ]);
  });

  it('in a JSON are on the value, or on the key when that is what is wrong', () => {
    const file = { type: 'architecture', format: 2, styles: { '.a': { order: 1, colr: 'red' } }, nodes: [{ id: 'api', title: 'API', tech: 'raect' }, { id: 'b' }], edges: [{ from: 'api', to: 'c' }] };
    expect(marked(JSON.stringify(file, null, 2), 'json')).toEqual(['"colr"', '"raect"', '"b"', '"c"']);
    expect(said('{ "type": "flow", ', 'json')).toHaveLength(1);
  });
});
