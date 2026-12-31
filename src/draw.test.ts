import { beforeEach, expect, test, vi } from 'vitest';
import type { IconShard } from '@engine/model/icons/shards';
import { shardOf } from '@engine/model/icons/shards';
import { createDrawer } from './draw.ts';
import type { Answer, DrawJob } from './protocol.ts';
import { readOak } from './reading.ts';

vi.mock('./reading.ts', async (original) => {
  const real = await original<typeof import('./reading.ts')>();
  return { ...real, readOak: vi.fn(real.readOak) };
});

const ICON = 'aws4:lambda';
const withIcon = (name: string): string => `architecture\n  api "API" [icon: "${name}"]\n`;
const job = (text: string, more: Partial<DrawJob> = {}): DrawJob => ({ kind: 'draw', text, lang: 'en', ...more });
const shard = (name: string): IconShard => ({ [name]: { icon: { kind: 'lib', id: 'ix-aws4--lambda', ref: { lib: 'aws4', key: 'lambda' } }, symbols: {} } });
const layout = (): never => {
  throw new Error('A layout is not needed here.');
};
const problems = (answer: Answer): string[] => ('problems' in answer ? answer.problems.map(({ message }) => message) : []);

beforeEach(() => vi.mocked(readOak).mockClear());

test('the same text is read once, and another text or language is read again', async () => {
  const draw = createDrawer({ icons: async () => ({}), layout });
  const first = await draw(job('mindmap\n  root Shop\n    Buy\n'));
  expect(first).toHaveProperty('drawing');
  expect(await draw(job('mindmap\n  root Shop\n    Buy\n'))).toEqual(first);
  expect(readOak).toHaveBeenCalledTimes(1);

  const other = await draw(job('mindmap\n  root Shop\n    Sell\n'));
  expect(other).not.toEqual(first);
  expect(await draw(job('mindmap\n  root Shop\n    Buy\n', { theme: 'dark' }))).not.toEqual(first);
  await draw(job('mindmap\n  root Shop\n    Buy\n', { lang: 'es' }));
  expect(readOak).toHaveBeenCalledTimes(4);
});

test('what is said of an icon is what its file says when it comes, also for the next job', async () => {
  const missing = 'aws4:zzz-nobody';
  const asked: number[] = [];
  const draw = createDrawer({ icons: async (index) => (asked.push(index), index === shardOf(ICON) ? shard(ICON) : {}), layout });
  const check = (name: string): Promise<Answer> => draw({ kind: 'check', text: withIcon(name), lang: 'en' });
  const first = problems(await check(missing));
  expect(first.join()).toContain(missing);
  expect(asked).toContain(shardOf(missing));
  expect(problems(await check(missing))).toEqual(first);
  expect(problems(await check(ICON)).join()).not.toContain(ICON);
});
