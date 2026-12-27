import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import { describe, expect, test, vi } from 'vitest';
import { DIST, ELK_NOTICE, OWN_NOTICE } from '../build/bundle.ts';
import { ROOT } from '../build/engine.ts';
import { FLOW } from './texts.ts';

const codeOf = (file: string): string => readFileSync(join(DIST, file), 'utf8');
const node = (code: string): string => execFileSync(process.execPath, ['--input-type=module', '-e', code], { cwd: ROOT, encoding: 'utf8' });

/** The built package. `npm test` builds it first. */
describe.skipIf(!existsSync(join(DIST, 'index.js')))('the built files', () => {
  test('carry no importer of another format', () => {
    const all = readdirSync(DIST).filter((file) => file.endsWith('.js')).map(codeOf).join('\n');
    expect(all).not.toMatch(/excalidraw|structurizr|flowchart (?:TB|LR|TD)|erDiagram|classDiagram|sequenceDiagram|stateDiagram|mxGraph/i);
  });

  test('the page side has neither the drawing engine nor the layout engine nor the validator', () => {
    for (const file of ['index.js', 'mount.js', 'oak-format.js', 'play.js', 'body.js']) expect(codeOf(file)).not.toMatch(/layered\.|ZodError|oak-shadow/);
    expect(codeOf('draw.js')).not.toContain('org.eclipse.elk');
  });

  test('the file for plugins is small enough for an app that copies it between computers, and knows every file of icons', () => {
    const code = codeOf('embedded.js');
    expect(Buffer.byteLength(code)).toBeLessThan(4_000_000);
    expect(readdirSync(join(DIST, 'icons')).filter((_file, n) => !code.includes(createHash('sha256').update(codeOf(`icons/${n}.js`)).digest('hex')))).toEqual([]);
  });

  test('the types mention nothing outside the package', () => {
    const types = readdirSync(DIST).filter((file) => file.endsWith('.d.ts'));
    expect(types).toContain('react.d.ts');
    const imports = types.flatMap((file) => [...codeOf(file).matchAll(/from '([^']+)'/g)].map(([, from = '']) => from));
    expect(imports.filter((from) => from !== 'react' && !existsSync(join(DIST, from.replace(/\.js$/, '.d.ts'))))).toEqual([]);
  });

  test('the notices of the layout engine are there and name no folder of the program it comes from', () => {
    expect(codeOf('THIRD_PARTY.md')).toContain('github.com/openedges/elk-rs');
    expect(codeOf('THIRD_PARTY.md')).not.toMatch(/node_modules|dist\/web/);
    expect(codeOf('elk-rs/LICENSE.md')).toContain('Eclipse Public License');
    expect(codeOf('elk-rs/NOTICE')).toContain('Eclipse Layout Kernel');
  });

  test('each library inside the files has its copyright, and the notices link only to files that are there', () => {
    const notices = codeOf('THIRD_PARTY.md');
    for (const holder of ['Colin McDonnell', 'Copyright (c) Microsoft']) expect(notices).toContain(holder);
    expect(codeOf('notices/Apache-2.0.txt')).toContain('Version 2.0, January 2004');
    const links = [...notices.matchAll(/\]\((?!https?:)([^)]+)\)/g)].map(([, link = '']) => link);
    expect(links).toContain('notices/icons/aws4.md');
    expect(links.filter((link) => !existsSync(join(DIST, link)))).toEqual([]);
    for (const family of ['si', 'cloud']) expect(notices.match(new RegExp(`\`${family}:\``, 'g'))).toHaveLength(1);
    expect(notices).not.toContain('\r');
  });

  test('the notices only speak of this package, in English', () => {
    const files = ['THIRD_PARTY.md', ...readdirSync(join(DIST, 'notices/icons')).map((file) => `notices/icons/${file}`)];
    expect(files).toHaveLength(10);
    for (const file of files) expect(codeOf(file), file).not.toMatch(/`(?:web|src|scripts|assets)\/|\bpicker\b|\b(?:Biblioteca|Licencia|Términos|íconos)\b/);
  });

  test('each file with code of Oak says whose it is and its licence, and the layout engine says its own', () => {
    const own = readdirSync(DIST).filter((file) => /\.(?:js|d\.ts)$/.test(file) && !['elk.js', 'elk-node.js', 'icons.js', 'embedded.js'].includes(file));
    expect(own).toEqual(expect.arrayContaining(['index.js', 'mount.js', 'react.js', 'draw.js', 'play.js', 'body.js', 'oak-format.js', 'index.d.ts', 'react.d.ts']));
    for (const file of own) expect(codeOf(file).startsWith(OWN_NOTICE), file).toBe(true);
    expect(OWN_NOTICE).toMatch(/^Copyright \(c\) 2026 .+$/m);
    for (const file of ['elk.js', 'embedded.js']) expect(codeOf(file).startsWith(ELK_NOTICE), file).toBe(true);
    expect(ELK_NOTICE).toMatch(/^SPDX-License-Identifier: Apache-2\.0 AND EPL-2\.0$[\s\S]*Source code: https:/m);
    expect(codeOf('elk-node.js')).toMatch(/^\/\*! elk-rs [\d.]+, EPL-2\.0\. Source code: https:/);
    expect(codeOf('elk-rs/CHANGES.md')).toContain('org_eclipse_elk_wasm_bg.wasm');
    const root = (file: string): string => readFileSync(join(ROOT, file), 'utf8');
    expect(root('LICENSE')).toMatch(/^\s*Apache License\s+Version 2\.0, January 2004/);
    expect(JSON.parse(root('package.json'))).toMatchObject({ license: 'Apache-2.0', files: expect.arrayContaining(['LICENSE', 'NOTICE']) });
  });

  test('the brand icons with a licence of their own are named, and each one fits with the licence of Oak', () => {
    const [head = '', own = ''] = codeOf('notices/icons/si.md').split('\n## ');
    expect(codeOf('THIRD_PARTY.md')).toContain('](notices/icons/si.md)');
    const iconsOf = (part: string): string[] => [...part.matchAll(/^\| `si:([\w-]+)` \| .* \| \[[^\]]+\]\(https?:[^)]+\) \| <https?:[^>]+> \|$/gm)].map(([, name = '']) => name);
    expect(iconsOf(own)).toEqual(expect.arrayContaining(['angular', 'misskey', 'robotframework', 'webpack']));
    expect(own).not.toMatch(/\| \[[^\]]*(?:-NC|-ND|GPL|CC0)/);
    expect(iconsOf(own).filter((name) => ['lemmy', 'pleroma', 'dify'].includes(name))).toEqual([]);
    const count = iconsOf(own).length;
    expect(head).toContain(`For ${count} of them`);
  });

  test('the drawing engine loads without building functions from text, which a strict content policy reports', () => {
    const watched = `const built = []; const watch = (_real, _self, args = _self) => (built.push(args), () => undefined); globalThis.Function = new Proxy(Function, { apply: watch, construct: watch }); await import('./dist/draw.js'); console.log(built.length);`;
    expect(node(watched).trim()).toBe('0');
  });

  test('import and draw on a server', () => {
    const out = node(`import { render, parse } from 'oak-format'; import 'oak-format/react'; const { svg } = await render(${JSON.stringify(FLOW)}); console.log(parse('flow').errors.length, svg.includes('Take the order'), typeof document);`);
    expect(out.trim()).toBe('0 true undefined');
  });

  test('the script says when its other files cannot be loaded, without an uncaught error', async () => {
    const { window } = new JSDOM('<!doctype html><html lang="en"><body><pre class="oak">flow\na "A"</pre></body></html>', { runScripts: 'outside-only', url: 'file:///C:/page.html' });
    window.eval(codeOf('oak-format.js'));
    const text = (): string => window.document.querySelector('.oak-diagram')?.firstElementChild?.shadowRoot?.textContent ?? '';
    await vi.waitFor(() => expect(text()).toContain('did not load'));
  });
});
