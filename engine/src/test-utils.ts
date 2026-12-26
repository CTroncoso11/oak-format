import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ZodError } from 'zod';
import type { DiagramSpecInput, DiagramType } from './types.js';

export interface TempDir {
  path: string;
  /** Writes `text` to `name` inside the directory and returns its absolute path. */
  file: (name: string, text: string) => string;
  remove: () => void;
}

export function tempDir(prefix = 'oak-test-'): TempDir {
  const path = mkdtempSync(join(tmpdir(), prefix));
  return {
    path,
    file: (name, text) => {
      const file = join(path, name);
      writeFileSync(file, text);
      return file;
    },
    remove: () => rmSync(path, { recursive: true, force: true }),
  };
}

export const issuePaths = (err: ZodError): string[] => err.issues.map((i) => i.path.join('.'));

export type SpecInputOf<K extends DiagramType> = Extract<DiagramSpecInput, { type: K }>;

/** The smallest valid input for each diagram type: only required fields, everything else left to schema defaults. */
export const MINIMAL_SPECS: { [K in DiagramType]: SpecInputOf<K> } = {
  flow: { type: 'flow', nodes: [{ id: 'a' }], edges: [] },
  architecture: { type: 'architecture', edges: [] },
  gantt: { type: 'gantt', sections: [{ title: 'S', tasks: [{ id: 't', name: 'T', start: '2027-01-04', duration: '5d' }] }] },
  sequence: { type: 'sequence', participants: [{ id: 'a' }], steps: [] },
  er: { type: 'er', entities: [{ id: 'e' }] },
  class: { type: 'class', classes: [{ id: 'C' }] },
  state: { type: 'state', states: [{ id: 's' }] },
  mindmap: { type: 'mindmap', root: { label: 'R' } },
  gitgraph: { type: 'gitgraph', actions: [{ do: 'commit' }] },
  chart: { type: 'chart', categories: ['a'], series: [{ name: 's', values: [1] }] },
  wireframe: { type: 'wireframe', screens: [{ elements: [] }] },
  sankey: { type: 'sankey', nodes: [], links: [] },
  topic: { type: 'topic', id: 't', events: [], groups: [] },
};
