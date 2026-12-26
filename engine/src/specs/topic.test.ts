import { describe, expect, it } from 'vitest';
import { TopicSpecSchema } from './topic.js';

const parse = (more: object) => TopicSpecSchema.safeParse({ type: 'topic', format: 3, id: 'p', ...more });
const codes = (more: object): string[] =>
  parse(more).error?.issues.map((issue) => `${issue.path.join('.')} ${issue.code === 'custom' ? String(issue.params?.code) : issue.code}`) ?? [];

describe('topic schema', () => {
  it('fills what is missing', () => {
    expect(parse({}).data).toMatchObject({ partitions: 1, events: [], groups: [] });
  });

  it('plays its events with an animate alone', () => {
    expect(parse({ animate: {} }).data?.animate).toEqual({ preset: 'scene' });
    expect(parse({ animate: { preset: 'build', loop: false } }).data?.animate).toEqual({ preset: 'build', loop: false });
    expect(parse({}).data).not.toHaveProperty('animate');
  });

  it('reports each problem where it is', () => {
    expect(codes({ partitions: 0 })).toEqual(['partitions badPartitions']);
    expect(codes({ partitions: 13 })).toEqual(['partitions tooManyPartitions']);
    expect(codes({ events: Array.from({ length: 201 }, () => ({ label: 'x' })) })).toEqual(['events tooManyEvents']);
    expect(codes({ groups: Array.from({ length: 7 }, (_, i) => ({ id: `g${i}` })) })).toEqual(['groups tooManyGroups']);
    expect(codes({ partitions: 2, events: [{ label: 'x', partition: 2 }] })).toEqual(['events.0.partition badPartition']);
    expect(codes({ events: [{ label: 'x', offset: 1 }, { label: 'y', offset: 1 }, { label: 'z', offset: 0 }] })).toEqual(['events.1.offset repeatedOffset', 'events.2.offset smallerOffset']);
    expect(codes({ groups: [{ id: 'g' }, { id: 'g', paceMs: -1, stopMs: 5, backMs: 4, committed: [1] }] })).toEqual([
      'groups.1.id duplicateGroup',
      'groups.1.paceMs badPace',
      'groups.1.backMs badBack',
      'groups.1.committed badCommitted',
    ]);
  });

  it('says all of it with words', () => {
    const issues = parse({ partitions: 3, events: [{ label: 'x', partition: 9 }], groups: [{ id: 'a' }, { id: 'a' }] }).error?.issues ?? [];
    expect(issues.map(({ message }) => message)).toEqual(['Esa partición no existe: van de 0 a 2.', 'El grupo "a" está repetido.']);
  });

  it('refuses an id with spaces and a missing one', () => {
    expect(codes({ id: 'a b' })).toHaveLength(1);
    expect(codes({ id: undefined })).toHaveLength(1);
  });
});
