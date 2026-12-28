import { afterEach, describe, expect, it } from 'vitest';
import { langFrom } from '../i18n/lang.js';
import { expectBestTime } from '../test-utils/best-time.js';
import { exampleTexts } from '../test-utils/examples.js';
import { atCaret, chosen, nameOf } from '../test-utils/menu.js';
import { menuAt } from './menu-at.js';
import { suggestAt } from './suggest-at.js';
import type { Menu, MenuAsked } from './types.js';

const SHOP = `architecture right format 3
color marca #c33c00

web "Tienda" [tech: react]
api "Servidor NestJS" [tech: nestjs, fill: marca]
db "Pedidos" [tech: postgres] @ 40,80
pagos "Pagos"

web -> api : pide
api -> db : guarda
`;

const open = (marked: string, asked?: MenuAsked): Menu | undefined => {
  const { text, caret } = atCaret(marked);
  return menuAt(text, caret, asked);
};
const names = (marked: string, asked?: MenuAsked): string[] => open(marked, asked)?.items.map(nameOf) ?? [];
const groupsOf = (marked: string, asked?: MenuAsked): string[] => [...new Set(open(marked, asked)?.items.map(({ group = '' }) => group))];

/** The text after an item is taken, with `|` where the caret stays. `way`: one of its ways, by its name. */
function taken(marked: string, name: string, asked?: MenuAsked, way?: string, group?: string): string {
  const { text } = atCaret(marked);
  const menu = open(marked, asked);
  const item = menu?.items.find((one) => nameOf(one) === name && (group === undefined || one.group === group));
  const writing = way === undefined ? item?.ways?.[item.way ?? 0] ?? item : item?.ways?.find(({ label }) => label === way);
  if (!menu || !writing) throw new Error(`${name} is not in ${names(marked, asked).join(', ')}`);
  const made = chosen(text, menu, writing);
  return `${made.text.slice(0, made.caret)}|${made.text.slice(made.caret)}`;
}

afterEach(() => langFrom(() => 'es'));

describe('an empty line', () => {
  it('asks what to do, always in the same order, and then what makes the most sense', () => {
    expect(names(`${SHOP}|`)).toEqual(['Crear', 'Conectar', 'Cambiar', 'Animar', 'Estilo', 'Datos', 'Conectar «Pagos»', 'Mostrar paso a paso']);
    langFrom(() => 'en');
    expect(names(`${SHOP}|`).slice(0, 6)).toEqual(['Create', 'Connect', 'Change', 'Animate', 'Style', 'Data']);
  });

  it('gives at once what can be created when there is nothing yet', () => {
    expect(names('architecture right format 3\n|')).toEqual(['Caja vacía', 'Servidor', 'Base de datos', 'Página web', 'Cola de mensajes', 'Caché', 'Persona', 'Zona', 'Título', 'Forma libre', 'Comentario', 'Estilo', 'Datos']);
  });

  it('writes a box with its title selected', () => {
    const menu = open(`${SHOP}|`, { action: 'create' });
    expect(menu?.action).toEqual({ name: 'create', title: 'Crear' });
    expect(menu?.items[0]).toMatchObject({ title: 'Caja vacía', insert: 'caja "Caja"', back: 1, select: 4 });
    expect(taken(`${SHOP}|`, 'Servidor', { action: 'create' }, 'NestJS')).toBe(`${SHOP}nestjs "Servidor NestJS|" [tech: nestjs]`);
  });

  it('copies a box with a new name and without its place', () => {
    expect(taken(`${SHOP}|`, 'Pedidos', { action: 'create' })).toBe(`${SHOP}db-2 "Pedidos|" [tech: postgres]`);
  });

  it('connects first what is alone', () => {
    expect(names(`${SHOP}|`, { action: 'connect' })).toEqual(['Pagos', 'Tienda', 'Servidor NestJS', 'Pedidos']);
    expect(taken(`${SHOP}|`, 'Conectar «Pagos»')).toBe(`${SHOP}pagos -> |`);
  });

  it('goes to the brackets of what is changed', () => {
    expect(taken(`${SHOP}|`, 'Servidor NestJS', { action: 'change' })).toBe(`${SHOP.replace('fill: marca]', 'fill: marca, |]')}`);
    expect(taken(`${SHOP}|`, 'Pagos', { action: 'change' })).toBe(`${SHOP.replace('"Pagos"', '"Pagos" [|]')}`);
    expect(taken(`${SHOP}|`, 'Pedidos', { action: 'change' })).toContain('[tech: postgres, |] @ 40,80');
    expect(taken(`${SHOP}|`, 'Tienda → Servidor NestJS', { action: 'change' })).toContain('web -> api : pide [|]');
  });

  it('moves the drawing with its own boxes and arrows', () => {
    const animate = (name: string, group: string): string => taken(`${SHOP}|`, name, { action: 'animate' }, undefined, group);
    expect(animate('Mostrar paso a paso', 'Todo el diagrama')).toBe(`${SHOP}animate build\n  step web\n  step web -> api : "Pide"\n  step api -> db : "Guarda"|`);
    expect(animate('Tienda → Servidor NestJS', 'Un paquete viaja por')).toBe(`${SHOP}packet mensaje "Mensaje"\nanimate scene\n  step : "Pide"\n    send mensaje web -> api [over: 2s]|`);
    expect(animate('Tienda → Servidor NestJS', 'Una flecha se mueve siempre')).toContain('web -> api : pide [motion: dot]\n');
    expect(animate('Servidor NestJS', 'Una caja late')).toContain('fill: marca, motion: latido]');
  });

  it('adds a step to the scene that there is, with its packet', () => {
    const scene = `${SHOP}packet pedido "Pedido"\nanimate scene\n  step : "Uno"\n    send pedido web -> api\n`;
    const made = taken(`${scene}|`, 'Servidor NestJS → Pedidos', { action: 'animate' });
    expect(made).toBe(`${scene.trimEnd()}\n  step : "Guarda"\n    send pedido api -> db [over: 2s]\n|`);
    expect(names(`${scene}|`)).not.toContain('Mostrar paso a paso');
  });

  it('creates in a zone, with its indent', () => {
    const zone = `${SHOP}zone red "Red"\n  |`;
    expect(names(zone)).toContain('Caja vacía');
    expect(names(zone)).not.toContain('Conectar');
  });
});

describe('looking for something', () => {
  it('finds it without an action: by its technology, by another word and without its accents', () => {
    expect(taken(`${SHOP}mongo|`, 'Base de datos')).toBe(`${SHOP}mongodb "MongoDB|" [tech: mongodb]`);
    expect(names(`${SHOP}usuario|`)).toContain('Persona');
    expect(names(`${SHOP}grupo|`)).toContain('Zona');
    expect(names(`${SHOP}pagin|`)).toContain('Página web');
    expect(names(`${SHOP}mover|`)).toContain('Animar');
  });

  it('puts first the boxes of the file, with all that can be done with them', () => {
    const [first] = open(`${SHOP}pag|`)?.items ?? [];
    expect(first).toMatchObject({ label: 'pagos', group: 'Ya en el diagrama', insert: 'pagos -> ' });
    expect(first?.ways?.map(({ label }) => label)).toEqual(['Conectar', 'Cambiar', 'Copiar']);
  });

  it('understands an action and a name, in both languages', () => {
    expect(open(`${SHOP}conectar pag|`)).toMatchObject({ action: { name: 'connect' }, items: [{ label: 'pagos' }] });
    expect(taken(`${SHOP}conectar pag|`, 'Pagos')).toBe(`${SHOP}pagos -> |`);
    expect(taken(`${SHOP}create mongo|`, 'Base de datos')).toBe(`${SHOP}mongodb "MongoDB|" [tech: mongodb]`);
    expect(open(`${SHOP}animate |`)?.items.map(({ label }) => label)).toContain('scene');
  });

  it('creates a box with a name that nothing has', () => {
    expect(taken(`${SHOP}carrito|`, 'Caja «Carrito»')).toBe(`${SHOP}carrito "Carrito"|`);
    expect(taken(`${SHOP}|`, 'Caja «Carrito de compras»', { query: 'carrito de compras' })).toBe(`${SHOP}carrito-de-compras "Carrito de compras"|`);
    expect(names(`${SHOP}web|`)).not.toContain('Caja «Web»');
  });

  it('looks in everything when the action has nothing with that name', () => {
    const menu = open(`${SHOP}mongo|`, { action: 'style' });
    expect(menu?.action).toBeUndefined();
    expect(menu?.items.map(nameOf)).toContain('Base de datos');
  });

  it('says nothing when the word is already whole', () => {
    expect(open(`${SHOP}legend|`)).toBeUndefined();
  });
});

describe('the other places', () => {
  it('joins to what is there, or creates it and joins it', () => {
    expect(groupsOf(`${SHOP}api -> |`)).toEqual(['Sin conectar con «Servidor NestJS»', 'Ya conectadas', 'Crear y conectar']);
    expect(taken(`${SHOP}api -> |`, 'Caché', undefined, 'Redis')).toBe(`${SHOP.replace('pagos "Pagos"', 'pagos "Pagos"\nredis "Redis" [tech: redis]')}api -> redis|`);
    expect(taken(`${SHOP}api -> banco|`, 'Caja «Banco»')).toContain('banco "Banco"\n');
  });

  it('gives the attributes by what they are for', () => {
    const groups = groupsOf(`${SHOP}x "X" [|]`);
    expect(groups.slice(0, 3)).toEqual(['Más usados', 'Color y borde', 'Forma y texto']);
    expect(groups.at(-1)).toBe('Mismo color que');
    expect(taken(`${SHOP}x "X" [|]`, 'Servidor NestJS')).toBe(`${SHOP}x "X" [fill: marca|]`);
    expect(open(`${SHOP}x "X" [te|]`)?.items[0]).toMatchObject({ label: 'tech', title: 'Tecnología' });
  });

  it('cuts a long group, and gives it whole when it is asked', () => {
    const many = `flow right format 3\n${Array.from({ length: 12 }, (_, i) => `b${i} "Caja ${i}"`).join('\n')}\n`;
    const [cut, whole] = [open(`${many}|`, { action: 'connect' }), open(`${many}|`, { action: 'connect', isWhole: true })];
    expect(cut?.items).toHaveLength(6);
    expect(cut?.items.at(-1)).toMatchObject({ title: 'Ver las 12', into: 'all' });
    expect(whole?.items).toHaveLength(12);
  });

  it('is the list of always where there is no diagram yet', () => {
    expect(names('|')).toEqual(suggestAt('', 0)?.items.map(({ label }) => label));
  });
});

const ALL: readonly MenuAsked[] = (['create', 'connect', 'change', 'animate', 'style', 'data'] as const).map((action) => ({ action, isWhole: true }));

describe('against the list of before', () => {
  it('loses nothing that a line could start with', () => {
    const lost = exampleTexts().flatMap(([name, whole]) => {
      const text = `${whole.trimEnd()}\n`;
      const before = suggestAt(text, text.length)?.items ?? [];
      const now = new Set([{}, ...ALL].flatMap((asked) => menuAt(text, text.length, asked)?.items.flatMap(({ label, insert }) => [label, insert.split(/\s/, 1)[0] ?? '']) ?? []));
      return before.filter(({ label, insert }) => !now.has(label) && !now.has(insert.split(/\s/, 1)[0] ?? '') && label !== 'caja nueva').map(({ label }) => `${name}: ${label}`);
    });
    expect(lost).toEqual([]);
  });

  it('answers while a person writes, also in a big file', () => {
    const boxes = Array.from({ length: 400 }, (_, i) => `b${i} "Caja ${i}" [tech: react]`);
    const text = `architecture right format 3\n${boxes.join('\n')}\n${boxes.slice(1).map((_, i) => `b${i} -> b${i + 1}`).join('\n')}\nca`;
    expectBestTime(60, () => {
      const start = performance.now();
      menuAt(text, text.length);
      return performance.now() - start;
    });
  });
});
