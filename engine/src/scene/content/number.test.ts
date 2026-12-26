import { describe, expect, it } from 'vitest';
import type { CountAction } from '../../model/scene/data.js';
import { countTitle } from './number.js';

const at = (title: string, count: Pick<CountAction, 'from' | 'to' | 'before' | 'after'>, value = count.to, lang: 'es' | 'en' = 'es'): string => countTitle(count, title, lang)(value);

describe('the title of a piece that counts', () => {
  it.each([
    ['Ventas', {}, 'Ventas 1.000'],
    ['Ventas 0', {}, 'Ventas 1.000'],
    ['Ventas 0', { before: '$' }, 'Ventas $1.000'],
    ['Ventas: $0 CLP', { before: '$', after: ' CLP' }, 'Ventas: $1.000 CLP'],
    ['Ventas', { before: 'Ventas: ' }, 'Ventas: 1.000'],
    ['0 pedidos', { after: ' pedidos' }, '1.000 pedidos'],
    ['0 pedidos', { after: ' pedido' }, '1.000 pedido'],
    ['0', {}, '1.000'],
    ['', { before: '$' }, '$1.000'],
    ['constructor', {}, 'constructor 1.000'],
    ['0 de 2000', {}, '1.000 de 2000'],
  ])('%j with %j', (title, more, expected) => expect(at(title, { from: 0, to: 1000, ...more })).toBe(expected));

  it('changes the number that it starts from, and goes on after another count', () => {
    expect(at('Servidor 2: 40', { from: 40, to: 41 })).toBe('Servidor 2: 41');
    expect(at('Ventas 1.000', { from: 1000, to: 5 })).toBe('Ventas 5');
    expect(at('Sales 1,000', { from: 1000, to: 2500 }, 2500, 'en')).toBe('Sales 2,500');
  });
});
