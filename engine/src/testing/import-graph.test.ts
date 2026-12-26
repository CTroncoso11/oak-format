import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { followImports } from './import-graph.js';

describe('followImports', () => {
  const dirs: string[] = [];
  const fixture = (files: Readonly<Record<string, string>>): string => {
    const dir = mkdtempSync(join(tmpdir(), 'oak-graph-'));
    dirs.push(dir);
    for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
    return dir;
  };

  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  it('ignores type-only imports but follows value imports', () => {
    const dir = fixture({
      'entry.ts': [
        "import type { A } from './type-only.ts';",
        "import { type B, type C } from './inline-type.ts';",
        "import { type D, value } from './value.ts';",
      ].join('\n'),
      'type-only.ts': "import 'node:fs';\n",
      'inline-type.ts': "import 'node:fs';\n",
      'value.ts': "import 'node:fs';\n",
    });
    const graph = followImports([join(dir, 'entry.ts')], { base: dir });
    expect(graph.modules).toEqual(['entry.ts', 'value.ts']);
    expect(graph.node).toEqual(['node:fs']);
    expect(graph.imports).toEqual({ 'value.ts': { node: ['node:fs'], packages: [] } });
    expect(graph.dynamic).toEqual({});
  });

  it('follows literal dynamic imports and reports which imports are dynamic', () => {
    const dir = fixture({
      'entry.ts': [
        "import { value } from './value.ts';",
        "const lazy = () => import('./lazy.ts');",
        "const pkg = () => import('some-pkg');",
        "const node = () => import('node:fs');",
        'const dynamic = (name: string) => import(name);',
      ].join('\n'),
      'value.ts': "import 'node:path';\n",
      'lazy.ts': "import 'node:url';\n",
    });
    const graph = followImports([join(dir, 'entry.ts')], { base: dir });
    expect(graph.modules).toEqual(['entry.ts', 'lazy.ts', 'value.ts']);
    expect(graph.packages).toEqual(['some-pkg']);
    expect(graph.node).toEqual(['node:fs', 'node:path', 'node:url']);
    expect(graph.dynamic).toEqual({ 'entry.ts': ['./lazy.ts', 'some-pkg', 'node:fs'] });
  });

  it('leaves dynamic imports out when asked for a static graph only', () => {
    const dir = fixture({
      'entry.ts': "import { value } from './value.ts';\nconst lazy = () => import('./lazy.ts');\n",
      'value.ts': "import 'node:path';\n",
      'lazy.ts': "import 'node:url';\n",
    });
    const graph = followImports([join(dir, 'entry.ts')], { base: dir, dynamic: false });
    expect(graph.modules).toEqual(['entry.ts', 'value.ts']);
    expect(graph.node).toEqual(['node:path']);
    expect(graph.dynamic).toEqual({});
  });
});
