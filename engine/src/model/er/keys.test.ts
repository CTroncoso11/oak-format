import { describe, expect, test } from 'vitest';
import type { Cardinality } from '../kinds.js';
import {
  DEFAULT_FROM_CARD,
  DEFAULT_TO_CARD,
  keyColumnName,
  keyColumnType,
  keyPairs,
  keyProblem,
  keyRole,
  matchKey,
  primaryKey,
  type KeyColumn,
  type KeyEntity,
  type KeyRelation,
  type KeyRole,
} from './keys.js';

const entity = (id: string, columns: KeyColumn[]): KeyEntity => ({ id, columns });
const taken = (...names: string[]): ReadonlySet<string> => new Set(names);
const noTaken: ReadonlySet<string> = new Set();
const users = entity('users', [{ name: 'id', key: 'pk' }]);

describe('keyRole', () => {
  test.each<[Cardinality, Cardinality, KeyRole | undefined]>([
    ['many', 'many', undefined],
    ['zero-many', 'zero-many', undefined],
    ['one', 'many', { parent: 'from', child: 'to', unique: false }],
    ['one', 'zero-many', { parent: 'from', child: 'to', unique: false }],
    ['many', 'one', { parent: 'to', child: 'from', unique: false }],
    ['zero-many', 'one', { parent: 'to', child: 'from', unique: false }],
    ['zero-one', 'one', { parent: 'to', child: 'from', unique: true }],
    ['one', 'one', { parent: 'from', child: 'to', unique: true }],
    ['zero-one', 'zero-one', { parent: 'from', child: 'to', unique: true }],
    ['one', 'zero-one', { parent: 'from', child: 'to', unique: true }],
    ['none', 'one', { parent: 'from', child: 'to', unique: true }],
  ])('from %s to %s', (fromCard, toCard, expected) => {
    expect(keyRole({ fromCard, toCard })).toEqual(expected);
  });

  test('missing cardinalities take the defaults', () => {
    expect(DEFAULT_FROM_CARD).toBe('one');
    expect(DEFAULT_TO_CARD).toBe('zero-many');
    expect(keyRole({})).toEqual({ parent: 'from', child: 'to', unique: false });
    expect(keyRole({ fromCard: 'many' })).toBeUndefined();
    expect(keyRole({ toCard: 'one' })).toEqual({ parent: 'from', child: 'to', unique: true });
  });
});

describe('keyPairs', () => {
  test('undefined when unbound, incomplete, many-to-many or lengths differ', () => {
    expect(keyPairs({ from: 'users', to: 'orders', fromCard: 'one', toCard: 'zero-many' })).toBeUndefined();
    expect(keyPairs({ from: 'users', to: 'orders', fromColumns: ['id'] })).toBeUndefined();
    expect(keyPairs({ from: 'users', to: 'orders', toColumns: ['user_id'] })).toBeUndefined();
    expect(
      keyPairs({ from: 'users', to: 'orders', fromCard: 'many', toCard: 'zero-many', fromColumns: ['id'], toColumns: ['user_id'] }),
    ).toBeUndefined();
    expect(
      keyPairs({ from: 'users', to: 'orders', fromCard: 'one', toCard: 'zero-many', fromColumns: ['id', 'tenant_id'], toColumns: ['user_id'] }),
    ).toBeUndefined();
  });

  test('parent from pairs fromColumns with toColumns', () => {
    const rel: KeyRelation = {
      from: 'users',
      to: 'orders',
      fromCard: 'one',
      toCard: 'zero-many',
      fromColumns: ['id', 'tenant_id'],
      toColumns: ['user_id', 'user_tenant_id'],
    };
    expect(keyPairs(rel)).toEqual([
      { parent: 'id', child: 'user_id' },
      { parent: 'tenant_id', child: 'user_tenant_id' },
    ]);
  });

  test('parent to pairs toColumns with fromColumns', () => {
    const rel: KeyRelation = {
      from: 'orders',
      to: 'users',
      fromCard: 'zero-many',
      toCard: 'one',
      fromColumns: ['user_id', 'user_tenant_id'],
      toColumns: ['id', 'tenant_id'],
    };
    expect(keyPairs(rel)).toEqual([
      { parent: 'id', child: 'user_id' },
      { parent: 'tenant_id', child: 'user_tenant_id' },
    ]);
  });
});

describe('primaryKey', () => {
  test('returns pk columns in order', () => {
    expect(primaryKey(entity('users', [{ name: 'id', key: 'pk' }, { name: 'email', key: 'uk' }, { name: 'tenant_id', key: 'pk' }]))).toEqual([
      'id',
      'tenant_id',
    ]);
    expect(primaryKey(entity('users', [{ name: 'email' }]))).toEqual([]);
  });
});

describe('matchKey', () => {
  test('matches prefixed names including plural stems', () => {
    expect(matchKey(users, entity('orders', [{ name: 'user_id' }]), { identifying: false, taken: noTaken })).toEqual({
      pairs: [{ parent: 'id', child: 'user_id' }],
      missing: [],
    });
    const categories = entity('categories', [{ name: 'id', key: 'pk' }]);
    expect(matchKey(categories, entity('products', [{ name: 'category_id', key: 'fk' }]), { identifying: false, taken: noTaken })).toEqual({
      pairs: [{ parent: 'id', child: 'category_id' }],
      missing: [],
    });
  });

  test('matches the same column name before a free fk fallback', () => {
    const child = entity('profiles', [{ name: 'id' }, { name: 'legacy_id', key: 'fk' }]);
    expect(matchKey(users, child, { identifying: false, taken: noTaken })).toEqual({
      pairs: [{ parent: 'id', child: 'id' }],
      missing: [],
    });
  });

  test('prefers the exporter scoring order', () => {
    const child = entity('orders', [{ name: 'id' }, { name: 'user_id' }, { name: 'users_id', key: 'fk' }]);
    expect(matchKey(users, child, { identifying: false, taken: noTaken })).toEqual({
      pairs: [{ parent: 'id', child: 'users_id' }],
      missing: [],
    });
  });

  test('falls back to the first free fk-flagged column', () => {
    const child = entity('orders', [{ name: 'name' }, { name: 'cliente_id', key: 'fk' }, { name: 'otra_id', key: 'fk' }]);
    expect(matchKey(users, child, { identifying: false, taken: noTaken })).toEqual({
      pairs: [{ parent: 'id', child: 'cliente_id' }],
      missing: [],
    });
    expect(matchKey(users, entity('orders', [{ name: 'name' }]), { identifying: false, taken: noTaken })).toEqual({ pairs: [], missing: ['id'] });
  });

  test('reuses a pk column only for identifying relations or composite child keys', () => {
    const child = entity('profiles', [{ name: 'id', key: 'pk' }]);
    expect(matchKey(users, child, { identifying: false, taken: noTaken })).toEqual({ pairs: [], missing: ['id'] });
    expect(matchKey(users, child, { identifying: true, taken: noTaken })).toEqual({
      pairs: [{ parent: 'id', child: 'id' }],
      missing: [],
    });
    const compositeChild = entity('order_lines', [{ name: 'id', key: 'pk' }, { name: 'line_no', key: 'pk' }]);
    expect(matchKey(users, compositeChild, { identifying: false, taken: noTaken })).toEqual({
      pairs: [{ parent: 'id', child: 'id' }],
      missing: [],
    });
  });

  test('self relations never reuse a pk column', () => {
    const selfPk = entity('categories', [{ name: 'id', key: 'pk' }]);
    expect(matchKey(selfPk, selfPk, { identifying: true, taken: noTaken })).toEqual({ pairs: [], missing: ['id'] });
    const selfFk = entity('categories', [{ name: 'id', key: 'pk' }, { name: 'parent_id', key: 'fk' }]);
    expect(matchKey(selfFk, selfFk, { identifying: true, taken: noTaken })).toEqual({
      pairs: [{ parent: 'id', child: 'parent_id' }],
      missing: [],
    });
  });

  test('matches every column of a composite parent key', () => {
    const orders = entity('orders', [{ name: 'tenant_id', key: 'pk' }, { name: 'id', key: 'pk' }]);
    const items = entity('order_items', [{ name: 'order_tenant_id', key: 'fk' }, { name: 'order_id', key: 'fk' }]);
    expect(matchKey(orders, items, { identifying: false, taken: noTaken })).toEqual({
      pairs: [
        { parent: 'tenant_id', child: 'order_tenant_id' },
        { parent: 'id', child: 'order_id' },
      ],
      missing: [],
    });
    const partial = entity('order_items', [{ name: 'order_tenant_id', key: 'fk' }]);
    expect(matchKey(orders, partial, { identifying: false, taken: noTaken })).toEqual({
      pairs: [{ parent: 'tenant_id', child: 'order_tenant_id' }],
      missing: ['id'],
    });
  });

  test('skips columns taken by another key', () => {
    const child = entity('orders', [{ name: 'user_id', key: 'fk' }, { name: 'cliente_id', key: 'fk' }]);
    expect(matchKey(users, child, { identifying: false, taken: taken('user_id') })).toEqual({
      pairs: [{ parent: 'id', child: 'cliente_id' }],
      missing: [],
    });
    expect(matchKey(users, entity('orders', [{ name: 'user_id', key: 'fk' }]), { identifying: false, taken: taken('user_id') })).toEqual({
      pairs: [],
      missing: ['id'],
    });
  });

  test('uses the part of a dotted parent id after the last dot', () => {
    const dotted = entity('ventas.pedidos', [{ name: 'id', key: 'pk' }]);
    expect(matchKey(dotted, entity('lineas', [{ name: 'pedido_id' }]), { identifying: false, taken: noTaken })).toEqual({
      pairs: [{ parent: 'id', child: 'pedido_id' }],
      missing: [],
    });
  });
});

describe('keyColumnName', () => {
  test('makes the name unique case-insensitively with _2, _3', () => {
    expect(keyColumnName('users', 'id', [])).toBe('users_id');
    expect(keyColumnName('users', 'id', ['USERS_ID'])).toBe('users_id_2');
    expect(keyColumnName('users', 'id', ['users_id', 'Users_Id_2'])).toBe('users_id_3');
    const names = new Set(['users_id']);
    expect(keyColumnName('users', 'id', names)).toBe('users_id_2');
    expect([...names]).toEqual(['users_id']);
    expect(keyColumnName('users', 'id', (function* () { yield 'users_id'; })())).toBe('users_id_2');
  });

  test('uses the part of a dotted parent id after the last dot', () => {
    expect(keyColumnName('ventas.pedidos', 'id', [])).toBe('pedidos_id');
  });
});

describe('keyColumnType', () => {
  test.each<[string | undefined, string | undefined]>([
    [undefined, undefined],
    ['uuid', 'uuid'],
    ['varchar(20)', 'varchar(20)'],
    ['serial', 'integer'],
    ['bigserial', 'bigint'],
    ['smallserial', 'smallint'],
    ['identity', 'integer'],
    ['int identity', 'integer'],
    ['bigint identity', 'bigint'],
    ['smallint identity', 'smallint'],
    ['identity(1,1)', 'integer'],
    ['int auto_increment', 'integer'],
  ])('%s -> %s', (pkType, expected) => {
    expect(keyColumnType(pkType)).toBe(expected);
  });
});

describe('keyProblem', () => {
  const entities = new Map<string, KeyEntity>([
    ['users', entity('users', [{ name: 'id', key: 'pk' }, { name: 'email', key: 'uk' }])],
    ['orders', entity('orders', [{ name: 'id', key: 'pk' }, { name: 'user_id', key: 'fk' }, { name: 'user_email' }])],
  ]);
  const bound: KeyRelation = {
    from: 'users',
    to: 'orders',
    fromCard: 'one',
    toCard: 'zero-many',
    fromColumns: ['id'],
    toColumns: ['user_id'],
  };

  test('undefined when unbound or sound', () => {
    expect(keyProblem({ from: 'users', to: 'orders' }, entities)).toBeUndefined();
    expect(keyProblem(bound, entities)).toBeUndefined();
    expect(keyProblem({ ...bound, fromColumns: ['email'], toColumns: ['user_email'] }, entities)).toBeUndefined();
    expect(
      keyProblem(
        { from: 'orders', to: 'users', fromCard: 'zero-many', toCard: 'one', fromColumns: ['user_id'], toColumns: ['id'] },
        entities,
      ),
    ).toBeUndefined();
  });

  test('reports malformed or N:N bound keys', () => {
    expect(keyProblem({ ...bound, toColumns: undefined }, entities)).toMatch(/fromColumns/);
    expect(keyProblem({ ...bound, fromColumns: ['id', 'email'] }, entities)).toMatch(/fromColumns/);
    expect(keyProblem({ ...bound, fromColumns: [], toColumns: [] }, entities)).toMatch(/fromColumns/);
    expect(keyProblem({ ...bound, fromCard: 'many', toCard: 'zero-many' }, entities)).toMatch(/N:N/);
  });

  test('reports missing entities', () => {
    const fromMissing = keyProblem({ ...bound, from: 'ghost' }, entities);
    expect(fromMissing).toContain('entidad inexistente');
    expect(fromMissing).toContain('ghost');
    const toMissing = keyProblem({ ...bound, to: 'ghost' }, entities);
    expect(toMissing).toContain('entidad inexistente');
    expect(toMissing).toContain('ghost');
  });

  test('reports missing columns on both ends', () => {
    const missingFrom = keyProblem({ ...bound, fromColumns: ['nope'] }, entities);
    expect(missingFrom).toContain('inexistentes');
    expect(missingFrom).toContain('users');
    expect(missingFrom).toContain('nope');
    const missingTo = keyProblem({ ...bound, toColumns: ['nope'] }, entities);
    expect(missingTo).toContain('inexistentes');
    expect(missingTo).toContain('orders');
    expect(missingTo).toContain('nope');
  });

  test('reports repeated columns on one side', () => {
    expect(keyProblem({ ...bound, fromColumns: ['id', 'id'], toColumns: ['user_id', 'user_email'] }, entities)).toMatch(/repite/);
  });
});
