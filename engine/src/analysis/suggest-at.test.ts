import { afterEach, describe, expect, it } from 'vitest';
import { DIAGRAM_TYPES } from '../dsl/vocab.js';
import { langFrom } from '../i18n/lang.js';
import { expectBestTime } from '../test-utils/best-time.js';
import { offered, suggestedAt, taken } from '../test-utils/suggested.js';
import { suggestAt } from './suggest-at.js';

const SHOP = `architecture right format 3
color marca "#c33c00"
packet pedido "Pedido"
web "Tienda" [tech: react]
api "API" [icon: server]
db "Base" [tech: postgres, meter: cpu]
mail "Correo"
web -> api : pide
api -> db : guarda
`;
const inStep = (line: string): string => `${SHOP}animate scene\n  step : "Uno"\n    ${line}`;
const itemAt = (marked: string, label: string) => suggestedAt(marked)?.items.find((item) => item.label === label);

afterEach(() => langFrom(() => 'es'));

describe('suggestAt', () => {
  it('starts an empty file with the types of diagram, and says what each one is', () => {
    expect(offered('|')).toEqual([...DIAGRAM_TYPES, 'pages']);
    expect(itemAt('|', 'flow')).toMatchObject({ insert: 'flow right format 5\n', help: 'los pasos de un proceso' });
    langFrom(() => 'en');
    expect(itemAt('|', 'flow')?.help).toMatch(/^[a-z ]+$/);
    expect(offered('flow right |')).toEqual(['format 5']);
  });

  it('says what can go in a line, with help', () => {
    const labels = offered(`${SHOP}|`);
    expect(labels).toEqual(expect.arrayContaining(['title', 'animate', 'zone', 'style', 'web', 'api', 'shape']));
    expect(itemAt(`${SHOP}|`, 'web')).toMatchObject({ insert: 'web -> ', more: true, picture: { kind: 'icon', name: 'react' } });
  });

  it('joins a box first to those that it is not joined to yet', () => {
    expect(offered(`${SHOP}web -> |`)).toEqual(['db', 'mail', 'api']);
    expect(itemAt(`${SHOP}web -> |`, 'mail')?.help).toBe('Correo');
    expect(offered(`${SHOP}web -> co|`)).toEqual(['mail']);
  });

  it('offers the attributes that the thing does not have yet', () => {
    expect(offered(`${SHOP}x "X" [tech: react, |]`)).not.toContain('tech');
    expect(offered(`${SHOP}x "X" [tech: react, |]`)).not.toContain('icon');
    expect(taken(`${SHOP}x "X" [|]`, 'status')).toBe(`${SHOP}x "X" [status: |]`);
    expect(taken(`${SHOP}x "X" |`, '[tech: ]')).toBe(`${SHOP}x "X" [tech: |]`);
    expect(taken(`${SHOP}x "X" [status: |`, 'risk')).toBe(`${SHOP}x "X" [status: risk]|`);
  });

  it('shows the technologies with their logo and their title', () => {
    expect(itemAt(`${SHOP}x "X" [tech: post|]`, 'postgres')).toMatchObject({ help: 'PostgreSQL', picture: { kind: 'icon', name: 'postgres' } });
  });

  it('finds an icon by a word of any of the two languages, without its accents', () => {
    for (const word of ['correo', 'mai', 'CORREO']) expect(offered(`${SHOP}x "X" [icon: ${word}|]`)?.[0]).toBe('mail');
    langFrom(() => 'en');
    expect(offered(`${SHOP}x "X" [icon: correo|]`)?.[0]).toBe('mail');
  });

  it('asks for the logos of the brands after si:', () => {
    expect(suggestedAt(`${SHOP}x "X" [icon: si:|]`)).toMatchObject({ prefix: 'si:', brands: '', items: [] });
    expect(suggestedAt(`${SHOP}x "X" [icon: si:git|]`)).toMatchObject({ prefix: 'si:git', brands: 'git' });
    expect(suggestedAt(`${SHOP}x "X" [icon: git|]`)?.brands).toBeUndefined();
  });

  it('shows the colours, the ones of the file first', () => {
    expect(suggestedAt(`${SHOP}x "X" [fill: |]`)?.items.slice(0, 2).map(({ label, picture }) => [label, picture])).toEqual([
      ['marca', { kind: 'color', value: '#c33c00' }],
      ['teal', { kind: 'color', value: '#0b4f59' }],
    ]);
    expect(offered(`${SHOP}x "X" [fill: rojo|]`)).toEqual(['red']);
  });

  it('sends a packet along the connections that there are, and back', () => {
    expect(offered(inStep('send p|'))).toEqual(['pedido']);
    expect(offered(inStep('send pedido |'))?.slice(0, 4)).toEqual(['web -> api', 'api -> db', 'api -> web', 'db -> api']);
    expect(taken(inStep('send pedido we|'), 'web -> api')).toBe(inStep('send pedido web -> api |'));
  });

  it('offers times, curves and how long a step waits', () => {
    expect(offered(inStep('send pedido web -> api [over: |]'))?.slice(0, 3)).toEqual(['500ms', '1s', '2s']);
    expect(itemAt(inStep('send pedido web -> api [ease: |]'), 'smooth')?.picture).toEqual({ kind: 'ease', name: 'smooth' });
    expect(offered(`${SHOP}animate scene\n  step : "Uno" |`)).toContain('hold 2s');
  });

  it('knows each page of a file with several', () => {
    const pages = 'pages "Todo" [format: 3]\npage a "A"\n  flow right\n  uno "Uno"\n  dos "Dos"\npage b "B"\n  sequence\n  actor ana "Ana"\n  service api "API"\n';
    expect(offered(`${pages}  ana -> |`)).toEqual(expect.arrayContaining(['api']));
    expect(offered(`${pages}  ana -> |`)).not.toContain('uno');
    expect(offered(`${pages}|`)?.[0]).toBe('page');
    expect(offered(`${pages}page c "C"\n  |`)).toEqual(expect.arrayContaining(['flow', 'topic']));
  });

  it('does not take the lines under this one for boxes', () => {
    const scene = `${SHOP}|animate scene\n  step web : "Uno"\n    send pedido web -> api\n`;
    expect(offered(scene)).not.toContain('step');
    expect(offered(scene.replace('|animate scene', 'ani| scene'))?.[0]).toBe('animate');
    const table = `${SHOP}|dataset pedidos "Pedidos"\n  columns id number\n  row 1\nbody b json """\n{}\n"""\n`;
    expect(offered(table)).not.toContain('columns');
    expect(offered('state right format 3\nstate pago "Pago" |\n  state espera "Espera"\nstate fin "Fin"\nfin -> |'.replace('|', ''))).toEqual(expect.arrayContaining(['pago', 'espera']));
    expect(offered(table.replace('|', '').replace('body b json', 'body| b json'))).toBeUndefined();
  });

  it('only sends the word when the line goes on after the caret', () => {
    expect(taken(`${SHOP}we| -> db`, 'web')).toBe(`${SHOP}web| -> db`);
  });

  it('says nothing in a comment, a free text, a body, or when the word is whole', () => {
    expect(offered(`${SHOP}# we|`)).toBeUndefined();
    expect(offered(`${SHOP}web -> db : we|`)).toBeUndefined();
    expect(offered(`${SHOP}x "we|"`)).toBeUndefined();
    expect(offered(`${SHOP}body a json """\nwe|\n"""\n`)).toBeUndefined();
    expect(offered(`${SHOP}x "X" [tech: rabbitmq|]`)).toBeUndefined();
  });

  it('gives the lines of a block the indent of its first one', () => {
    const inside = 'sequence format 3\nactor ana "Ana"\nservice api "API"\nalt "uno"\n  |\nend\n';
    expect(taken(inside, 'loop')).toBe('sequence format 3\nactor ana "Ana"\nservice api "API"\nalt "uno"\n  loop "|"\n  end\nend\n');
  });

  it('takes less than 8 ms in a file of 400 lines', () => {
    const boxes = Array.from({ length: 200 }, (_, i) => `caja${i} "Caja ${i}" [tech: react, status: risk]\n`).join('');
    const lines = Array.from({ length: 199 }, (_, i) => `caja${i} -> caja${i + 1} : pide\n`).join('');
    const text = `architecture right format 3\n${boxes}${lines}`;
    let n = 0;
    // The line above is another one each time, so that nothing of the last text is known.
    expectBestTime(8, () => {
      const now = `${text}caja${n++} -> caja0\ncaja0 -> c`;
      const start = performance.now();
      suggestAt(now, now.length);
      return performance.now() - start;
    });
  });
});
