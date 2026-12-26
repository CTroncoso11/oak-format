import { describe, expect, test } from 'vitest';
import { DEFAULT_FROM_CARD, DEFAULT_TO_CARD } from '../model/er/keys.js';
import { ErRelationSchema, ErSpecSchema } from './er.js';

const MESSAGE = 'fromColumns y toColumns van juntas y con la misma cantidad de columnas.';
const relation = (extra: Record<string, unknown>): Record<string, unknown> => ({ from: 'users', to: 'orders', ...extra });

const messagesOf = (input: unknown): string[] => {
  const r = ErRelationSchema.safeParse(input);
  return r.success ? [] : r.error.issues.map((issue) => issue.message);
};

describe('ErRelationSchema', () => {
  test('uses the shared cardinality defaults and leaves unbound keys absent', () => {
    const rel = ErRelationSchema.parse({ from: 'users', to: 'orders' });
    expect(rel.fromCard).toBe(DEFAULT_FROM_CARD);
    expect(rel.toCard).toBe(DEFAULT_TO_CARD);
    expect(rel.fromColumns).toBeUndefined();
    expect(rel.toColumns).toBeUndefined();
  });

  test('accepts a relation with both column lists', () => {
    const rel = ErRelationSchema.parse({
      from: 'users',
      to: 'orders',
      fromColumns: ['id', 'tenant_id'],
      toColumns: ['user_id', 'user_tenant_id'],
    });
    expect(rel.fromColumns).toEqual(['id', 'tenant_id']);
    expect(rel.toColumns).toEqual(['user_id', 'user_tenant_id']);
  });

  test('accepts an unbound relation without either list', () => {
    expect(ErRelationSchema.safeParse({ from: 'users', to: 'orders' }).success).toBe(true);
  });

  test.each([
    ['only fromColumns', { fromColumns: ['id'] }],
    ['only toColumns', { toColumns: ['user_id'] }],
    ['different lengths', { fromColumns: ['id', 'tenant_id'], toColumns: ['user_id'] }],
    ['empty lists', { fromColumns: [], toColumns: [] }],
  ])('rejects %s with the Spanish message', (_name, extra) => {
    expect(messagesOf(relation(extra))).toEqual([MESSAGE]);
  });

  test('reports the refine failure inside a full spec', () => {
    const parsed = ErSpecSchema.safeParse({
      type: 'er',
      entities: [{ id: 'users' }, { id: 'orders' }],
      relations: [{ from: 'users', to: 'orders', fromColumns: ['id'], toColumns: [] }],
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(parsed.error.issues.map((issue) => issue.message)).toContain(MESSAGE);
  });
});
