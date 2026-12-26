import { existsSync, readFileSync, statSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { dirname, isAbsolute, join, relative } from 'node:path';

/** Value imports and re-exports. */
const STATIC_IMPORT = /^(?:import|export)\s+(?:([^;'"]*?)\s+from\s+)?['"]([^'"]+)['"]/gm;
/** Literal dynamic imports: `import('./x.js')`; a computed `import(name)` is not matched. */
const DYNAMIC_IMPORT = /(?<![\w$.])import\s*\(\s*(['"])([^'"]+)\1\s*\)/g;
const SOURCE_EXTENSIONS = ['.ts', '.tsx'];
const BUILTINS = new Set(builtinModules);

function isFile(path: string): boolean {
  return existsSync(path) && statSync(path).isFile();
}

export function isNodeSpecifier(spec: string): boolean {
  return spec.startsWith('node:') || BUILTINS.has(spec.split('/')[0] ?? spec);
}

function resolveRelative(from: string, spec: string): string {
  const target = join(dirname(from), spec);
  const candidates = [
    target,
    target.replace(/\.js$/, '.ts'),
    ...SOURCE_EXTENSIONS.map((ext) => target + ext),
    ...SOURCE_EXTENSIONS.map((ext) => join(target, `index${ext}`)),
  ];
  const found = candidates.find(isFile);
  if (!found) throw new Error(`Cannot resolve '${spec}' from ${from}`);
  return found;
}

/** Whether an import or re-export clause only brings types into the file (`import type`, `import { type X }`). */
function isTypeOnlyClause(clause: string): boolean {
  const text = clause.trim();
  if (/^type\s+(?!,)/.test(text)) return true;
  if (!text.startsWith('{') || !text.endsWith('}')) return false;
  const items = text.slice(1, -1).split(',').map((item) => item.trim()).filter((item) => item !== '');
  return items.length > 0 && items.every((item) => /^type\s+(?!as\b)[A-Za-z_$]/.test(item));
}

export interface ImportGraph {
  /** Every reached source module, relative to `base`, sorted. */
  modules: string[];
  /** `node:*` and bare package specifiers imported as values by any reached module, deduplicated and sorted. */
  node: string[];
  packages: string[];
  /** Per reached module, the `node:*` and package specifiers it imports as values (only modules that import some). */
  imports: Readonly<Record<string, { node: string[]; packages: string[] }>>;
  /** Per module, the literal specifiers it loads with `import('...')`, in source order, without repeats. */
  dynamic: Readonly<Record<string, string[]>>;
}

export interface ImportGraphOptions {
  /** Directory the reported module paths are relative to. */
  base: string;
  /** Absolute source paths treated as leaves: reported but not followed. */
  stop?: ReadonlySet<string>;
  /** Bare specifiers that resolve to a source file, like the bundler aliases. */
  aliases?: Readonly<Record<string, string>>;
  /** Follow literal `import('...')` too; default true. */
  dynamic?: boolean;
}

/** Follows value imports from `entries` and reports the modules, Node imports and packages that loading them pulls in. */
export function followImports(
  entries: readonly string[],
  { base, stop = new Set<string>(), aliases = {}, dynamic = true }: ImportGraphOptions,
): ImportGraph {
  const modules = new Set<string>();
  const node = new Set<string>();
  const packages = new Set<string>();
  const imports: Record<string, { node: string[]; packages: string[] }> = {};
  const dynamicImports: Record<string, string[]> = {};

  const visit = (abs: string): void => {
    const rel = relative(base, abs).replaceAll('\\', '/');
    if (modules.has(rel)) return;
    modules.add(rel);
    if (stop.has(abs)) return;
    const text = readFileSync(abs, 'utf8');
    const nodeOf: string[] = [];
    const packagesOf: string[] = [];
    const dynamicOf = new Set<string>();
    const follow = (spec: string, isDynamic: boolean): void => {
      if (isDynamic) dynamicOf.add(spec);
      const aliased = aliases[spec];
      if (aliased) {
        visit(aliased);
      } else if (spec.startsWith('.')) {
        visit(resolveRelative(abs, spec));
      } else if (isNodeSpecifier(spec)) {
        node.add(spec);
        nodeOf.push(spec);
      } else {
        packages.add(spec);
        packagesOf.push(spec);
      }
    };
    for (const [, clause = '', spec = ''] of text.matchAll(STATIC_IMPORT)) {
      if (clause !== '' && isTypeOnlyClause(clause)) continue;
      follow(spec, false);
    }
    if (dynamic) {
      for (const [, , spec = ''] of text.matchAll(DYNAMIC_IMPORT)) follow(spec, true);
    }
    if (nodeOf.length > 0 || packagesOf.length > 0) imports[rel] = { node: nodeOf, packages: packagesOf };
    if (dynamicOf.size > 0) dynamicImports[rel] = [...dynamicOf];
  };

  for (const entry of entries) visit(isAbsolute(entry) ? entry : join(base, entry));
  return { modules: [...modules].sort(), node: [...node].sort(), packages: [...packages].sort(), imports, dynamic: dynamicImports };
}

export interface StaticGraph {
  modules: string[];
  packages: string[];
  node: string[];
}

export interface GraphOptions {
  /** Directory the reported module paths are relative to. */
  base: string;
  /** Bare specifiers that resolve to a source file, like the bundler aliases. */
  aliases?: Readonly<Record<string, string>>;
}

/** Modules (relative to `base`) and packages that loading `entry` evaluates before any of its code runs. */
export function staticGraph(entry: string, { base, aliases }: GraphOptions): StaticGraph {
  const { modules, packages, node } = followImports([entry], { base, aliases, dynamic: false });
  return { modules, packages, node };
}

/** What loading the drawing code under `src` reaches before the platform seam, and what it takes from Node there. */
export function drawingReach(src: string, entries: readonly string[]): { modules: string[]; violations: string[] } {
  const { modules, imports } = followImports(
    entries.map((entry) => join(src, entry)),
    { base: src, stop: new Set([join(src, 'platform', 'index.ts')]) },
  );
  const violations = Object.entries(imports).flatMap(([module, { node, packages }]) => [
    ...node.map((spec) => `${module} imports ${spec}`),
    ...packages.filter((pkg) => pkg === 'simple-icons').map((spec) => `${module} imports ${spec}`),
  ]);
  return { modules, violations };
}
