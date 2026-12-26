import type { CommitKind, GitGraphSpec } from '../specs/gitgraph.js';
import { serverTexts } from '../i18n/server.js';

export type CommitShape = CommitKind | 'merge' | 'cherry';

export interface GitCommit {
  id: string;
  autoId: boolean;
  seq: number;
  /** Index of the action that made this commit (commit, merge or cherry-pick). */
  action: number;
  branch: string;
  parents: string[];
  shape: CommitShape;
  message?: string;
  tag?: string;
  mergedFrom?: string;
  cherryOf?: string;
}

export interface GitBranch {
  name: string;
  lane: number;
  head?: string;
  /** Index of the `branch` action that created it; the main branch has none. */
  action?: number;
}

export interface GitHistory {
  commits: GitCommit[];
  branches: GitBranch[];
  /** Branch checked out after each action. */
  current: string[];
}

function shortHash(seed: string): string {
  let h = 0x811c9dc5;
  for (const ch of seed) {
    h ^= ch.codePointAt(0) ?? 0;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0').slice(0, 7);
}

/** Replays the actions like Mermaid gitGraph: `branch` also checks the new branch out, `merge` adds a merge commit on the current branch. */
export function simulateGit(spec: Pick<GitGraphSpec, 'mainBranch' | 'actions'>): GitHistory {
  const branches = new Map<string, GitBranch>([[spec.mainBranch, { name: spec.mainBranch, lane: 0 }]]);
  const commits = new Map<string, GitCommit>();
  let current = spec.mainBranch;
  const trail: string[] = [];

  const branchOf = (name: string, verb: string): GitBranch => {
    const b = branches.get(name);
    if (!b) throw new Error(serverTexts().gitgraph.noBranch(verb, name));
    return b;
  };
  const isAncestor = (anc: string, of: string | undefined): boolean => {
    const stack = of ? [of] : [];
    const seen = new Set<string>();
    while (stack.length > 0) {
      const id = stack.pop() as string;
      if (id === anc) return true;
      if (seen.has(id)) continue;
      seen.add(id);
      stack.push(...(commits.get(id)?.parents ?? []));
    }
    return false;
  };
  const add = (c: Omit<GitCommit, 'id' | 'autoId' | 'seq' | 'branch' | 'parents'> & { id?: string }): GitCommit => {
    const seq = commits.size;
    const id = c.id ?? `${seq}-${shortHash(`${seq}:${current}:${c.message ?? ''}`)}`;
    if (commits.has(id)) throw new Error(serverTexts().gitgraph.repeatedCommit(id));
    const b = branchOf(current, 'commit');
    const commit: GitCommit = { ...c, id, autoId: c.id === undefined, seq, branch: current, parents: b.head ? [b.head] : [] };
    commits.set(id, commit);
    b.head = id;
    return commit;
  };

  for (const [i, a] of spec.actions.entries()) {
    switch (a.do) {
      case 'commit':
        add({ id: a.id, action: i, message: a.message, tag: a.tag, shape: a.kind });
        break;
      case 'branch': {
        if (branches.has(a.name)) throw new Error(serverTexts().gitgraph.branchExists(a.name));
        branches.set(a.name, { name: a.name, lane: branches.size, head: branches.get(current)?.head, action: i });
        current = a.name;
        break;
      }
      case 'checkout':
        branchOf(a.name, 'checkout');
        current = a.name;
        break;
      case 'merge': {
        const src = branchOf(a.name, 'merge');
        const dst = branchOf(current, 'merge');
        if (src.name === dst.name) throw new Error(serverTexts().gitgraph.mergeSelf(a.name));
        if (!src.head) throw new Error(serverTexts().gitgraph.mergeEmpty(a.name));
        if (!dst.head) throw new Error(serverTexts().gitgraph.mergeIntoEmpty(current));
        if (isAncestor(src.head, dst.head)) throw new Error(serverTexts().gitgraph.nothingToMerge(current, a.name));
        add({ id: a.id, action: i, tag: a.tag, shape: 'merge', mergedFrom: a.name }).parents.push(src.head);
        break;
      }
      case 'cherry-pick': {
        const src = commits.get(a.id);
        if (!src) throw new Error(serverTexts().gitgraph.pickUnknown(a.id));
        if (src.shape === 'merge') throw new Error(serverTexts().gitgraph.pickMerge(a.id));
        if (src.branch === current || isAncestor(src.id, branches.get(current)?.head)) {
          throw new Error(serverTexts().gitgraph.pickPresent(a.id, current));
        }
        add({ action: i, message: src.message, tag: a.tag, shape: 'cherry', cherryOf: src.id });
        break;
      }
    }
    trail.push(current);
  }
  if (commits.size === 0) throw new Error(serverTexts().gitgraph.noCommits);
  return { commits: [...commits.values()], branches: [...branches.values()], current: trail };
}
