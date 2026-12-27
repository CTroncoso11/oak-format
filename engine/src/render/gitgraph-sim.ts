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

/** What stops an action: `action` is its index, and `field` the wrong word when it is only one. */
export interface GitProblem {
  action?: number;
  field?: 'name' | 'id';
  message: string;
}

const refuse = ({ message }: GitProblem): void => {
  throw new Error(message);
};

/**
 * Replays the actions like Mermaid gitGraph: `branch` also checks the new branch out, `merge` adds a merge commit on the current
 * branch. It throws at the first problem, unless `report` takes them: then it goes on as if the wrong action had been right, and
 * leaves out what only that mistake would make wrong. `isWhole` is false when some actions could not be read.
 */
export function simulateGit(spec: Pick<GitGraphSpec, 'mainBranch' | 'actions'>, report: (problem: GitProblem) => void = refuse, isWhole = true): GitHistory {
  const main: GitBranch = { name: spec.mainBranch, lane: 0 };
  const branches = new Map<string, GitBranch>([[main.name, main]]);
  const commits = new Map<string, GitCommit>();
  let current = main;
  const trail: string[] = [];
  /** False when nobody knows on which branch some commits are: then only the names are checked. */
  let isSure = isWhole;
  const repeated = new Set<string>();
  const toldEmpty = new Set<GitBranch>();

  /** A branch that is not in the list takes the next commits, because the one that was meant is not known. */
  const checkoutLost = (name: string): void => {
    current = { name, lane: branches.size };
    isSure = false;
  };
  const branchOf = (name: string, verb: string, action: number): GitBranch | undefined => {
    const b = branches.get(name);
    if (!b) report({ action, field: 'name', message: serverTexts().gitgraph.noBranch(verb, name) });
    return b;
  };
  const isAncestor = (anc: string, of: string | undefined): boolean => {
    const oldest = commits.get(anc)?.seq ?? 0;
    const stack = of ? [of] : [];
    const seen = new Set<string>();
    while (stack.length > 0) {
      const id = stack.pop() as string;
      if (id === anc) return true;
      const commit = commits.get(id);
      if (!commit || commit.seq < oldest || seen.has(id)) continue;
      seen.add(id);
      stack.push(...commit.parents);
    }
    return false;
  };
  const add = (c: Omit<GitCommit, 'id' | 'autoId' | 'seq' | 'branch' | 'parents'> & { id?: string }): GitCommit => {
    const seq = commits.size;
    let id = c.id ?? `${seq}-${shortHash(`${seq}:${current.name}:${c.message ?? ''}`)}`;
    if (commits.has(id)) {
      report({ action: c.action, field: 'id', message: serverTexts().gitgraph.repeatedCommit(id) });
      repeated.add(id);
      id = `${id}#${seq}`;
    }
    const commit: GitCommit = { ...c, id, autoId: c.id === undefined, seq, branch: current.name, parents: current.head ? [current.head] : [] };
    commits.set(id, commit);
    current.head = id;
    return commit;
  };
  const mergeProblem = (src: GitBranch): Omit<GitProblem, 'action'> | undefined => {
    const texts = serverTexts().gitgraph;
    if (src === current) return { field: 'name', message: texts.mergeSelf(src.name) };
    if (!isSure) return undefined;
    if (!src.head) {
      if (toldEmpty.has(src)) return undefined;
      toldEmpty.add(src);
      return { field: 'name', message: texts.mergeEmpty(src.name) };
    }
    if (!current.head) return { message: texts.mergeIntoEmpty(current.name) };
    return isAncestor(src.head, current.head) ? { field: 'name', message: texts.nothingToMerge(current.name, src.name) } : undefined;
  };
  const pickProblem = (id: string, src: GitCommit | undefined): string | undefined => {
    const texts = serverTexts().gitgraph;
    if (!src) return texts.pickUnknown(id);
    if (repeated.has(id)) return undefined;
    if (src.shape === 'merge') return texts.pickMerge(id);
    return isSure && (src.branch === current.name || isAncestor(src.id, current.head)) ? texts.pickPresent(id, current.name) : undefined;
  };

  for (const [i, a] of spec.actions.entries()) {
    switch (a.do) {
      case 'commit':
        add({ id: a.id, action: i, message: a.message, tag: a.tag, shape: a.kind });
        break;
      case 'branch':
        if (branches.has(a.name)) {
          report({ action: i, field: 'name', message: serverTexts().gitgraph.branchExists(a.name) });
          checkoutLost(a.name);
        } else {
          current = { name: a.name, lane: branches.size, head: current.head, action: i };
          branches.set(a.name, current);
        }
        break;
      case 'checkout': {
        const found = branchOf(a.name, 'checkout', i);
        if (found) current = found;
        else checkoutLost(a.name);
        break;
      }
      case 'merge': {
        const src = branchOf(a.name, 'merge', i);
        const problem = src && mergeProblem(src);
        if (problem) report({ action: i, ...problem });
        const from = src === current ? undefined : src?.head;
        const { parents } = add({ id: a.id, action: i, tag: a.tag, shape: 'merge', mergedFrom: a.name });
        if (from) parents.push(from);
        break;
      }
      case 'cherry-pick': {
        const src = commits.get(a.id);
        const message = pickProblem(a.id, src);
        if (message !== undefined) report({ action: i, field: 'id', message });
        add({ action: i, message: src?.message, tag: a.tag, shape: 'cherry', cherryOf: a.id });
        break;
      }
    }
    trail.push(current.name);
  }
  if (commits.size === 0 && isWhole) report({ message: serverTexts().gitgraph.noCommits });
  return { commits: [...commits.values()], branches: [...branches.values()], current: trail };
}
