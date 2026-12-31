import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { GitActionSchema, GitGraphSpecSchema, type GitGraphSpec } from '../specs/gitgraph.js';
import { renderGitGraph } from './gitgraph.js';
import { layoutGitGraph } from './gitgraph-layout.js';
import { simulateGit } from './gitgraph-sim.js';

type ActionInput = z.input<typeof GitActionSchema>;

const spec = (actions: ActionInput[], direction?: 'right' | 'down'): GitGraphSpec => GitGraphSpecSchema.parse({ type: 'gitgraph', direction, actions });

const release: ActionInput[] = [
  { do: 'commit', id: 'a', message: 'Base', tag: 'v1.0.0' },
  { do: 'branch', name: 'develop' },
  { do: 'commit', message: 'CI' },
  { do: 'branch', name: 'feature/x' },
  { do: 'commit', message: 'Feature con un mensaje bastante largo que se corta en dos líneas', kind: 'highlight' },
  { do: 'checkout', name: 'main' },
  { do: 'branch', name: 'hotfix' },
  { do: 'commit', id: 'fix', message: 'Arreglo' },
  { do: 'checkout', name: 'main' },
  { do: 'merge', name: 'hotfix', tag: 'v1.0.1' },
  { do: 'checkout', name: 'develop' },
  { do: 'cherry-pick', id: 'fix' },
  { do: 'merge', name: 'feature/x' },
  { do: 'checkout', name: 'main' },
  { do: 'merge', name: 'develop', tag: 'v1.1.0' },
];

describe('simulateGit', () => {
  it('replays branches, merges and cherry-picks', () => {
    const { commits, branches } = simulateGit(spec(release));
    expect(branches.map((b) => b.name)).toEqual(['main', 'develop', 'feature/x', 'hotfix']);
    const merges = commits.filter((c) => c.shape === 'merge');
    expect(merges).toHaveLength(3);
    expect(merges.every((m) => m.parents.length === 2)).toBe(true);
    expect(commits.find((c) => c.shape === 'cherry')?.cherryOf).toBe('fix');
    expect(new Set(commits.map((c) => c.id)).size).toBe(commits.length);
    const first = commits.find((c) => c.branch === 'develop');
    expect(first?.parents).toEqual(['a']);
  });

  it.each<[string, ActionInput[], RegExp]>([
    ['checkout de rama inexistente', [{ do: 'commit' }, { do: 'checkout', name: 'nada' }], /checkout de "nada": la rama no existe/],
    ['merge de rama inexistente', [{ do: 'commit' }, { do: 'merge', name: 'nada' }], /merge de "nada": la rama no existe/],
    ['cherry-pick de id inexistente', [{ do: 'commit' }, { do: 'cherry-pick', id: 'zzz' }], /cherry-pick de "zzz": no existe/],
    ['rama repetida', [{ do: 'commit' }, { do: 'branch', name: 'main' }], /ya existe/],
    ['merge sin cambios', [{ do: 'commit' }, { do: 'branch', name: 'd' }, { do: 'checkout', name: 'main' }, { do: 'commit' }, { do: 'merge', name: 'd' }], /no tiene cambios/],
    ['merge en sí misma', [{ do: 'commit' }, { do: 'merge', name: 'main' }], /en sí misma/],
  ])('rechaza %s', (_name, actions, message) => {
    expect(() => simulateGit(spec(actions))).toThrow(message);
  });
});

describe('gitgraph layout', () => {
  it('keeps labels on the same lane apart (horizontal)', () => {
    const layout = layoutGitGraph(spec(release));
    const byLane = new Map<number, { x0: number; x1: number }[]>();
    for (const p of layout.commits) byLane.set(p.lane, [...(byLane.get(p.lane) ?? []), { x0: p.x - p.half, x1: p.x + p.half }]);
    for (const spans of byLane.values()) {
      spans.sort((a, b) => a.x0 - b.x0);
      for (let i = 1; i < spans.length; i++) expect((spans[i]?.x0 ?? 0) >= (spans[i - 1]?.x1 ?? 0)).toBe(true);
    }
    const xs = layout.commits.map((p) => p.x);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
  });

  it('stacks commits in rows when direction is down', () => {
    const layout = layoutGitGraph(spec(release, 'down'));
    const ys = layout.commits.map((p) => p.y);
    expect(new Set(ys).size).toBe(ys.length);
    expect(layout.commits.every((p) => p.x === p.lane * 34)).toBe(true);
  });
});

describe('renderGitGraph', () => {
  for (const direction of ['right', 'down'] as const) {
    it(`renders commits, pills and tags (${direction})`, async () => {
      const out = await renderGitGraph(spec(release, direction));
      expect(out.svg).toContain('data-oak="gitgraph"');
      expect(out.svg.match(/class="oak-node /g)).toHaveLength(11);
      expect(out.svg).toContain('feature/x');
      expect(out.svg).toContain('v1.1.0');
      expect(out.legend).toContain('Merge');
    });
  }

  it('hooks commits and branch pills to the action that made them', async () => {
    const out = await renderGitGraph(spec(release));
    expect(out.svg).toContain('data-id="a" data-path="actions.0"');
    expect(out.svg).toContain('data-id="fix" data-path="actions.7"');
    expect(out.svg).toMatch(/class="oak-node gg-c1" data-path="actions\.1" data-id="develop"/);
    expect(out.svg).toMatch(/class="oak-node gg-c3" data-path="actions\.6" data-id="hotfix"/);
    expect(out.svg).toMatch(/<g class="gg-c0" data-id="main"/);
    expect(out.svg).not.toContain('oak-lane');
    const nodes = out.svg.match(/<g class="oak-node[^>]*>/g) ?? [];
    expect(nodes.every((g) => /data-path="actions\.\d+"/.test(g))).toBe(true);
    const merges = simulateGit(spec(release)).commits.filter((c) => c.shape === 'merge').map((c) => c.action);
    expect(merges).toEqual([9, 12, 14]);
  });
});

describe('a long message', () => {
  it('is cut without measuring it once for each letter', async () => {
    const start = performance.now();
    const actions = [{ do: 'commit', id: 'a', message: `word ${'x'.repeat(30_000)} and ${'more words '.repeat(3000)}` }];
    const { svg } = await renderGitGraph(GitGraphSpecSchema.parse({ type: 'gitgraph', actions }));
    expect(svg).toContain('…');
    expect(performance.now() - start).toBeLessThan(2000);
  });
});
