import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ENGINE, ROOT } from '../build/engine.ts';
import { rustSource } from '../engine/src/test-utils/rust-source.ts';

/* Builds rust/ and writes it where the engine reads it, so that only who changes it needs Rust. */

const TARGET = 'wasm32-unknown-unknown';
const FOLDER = join(ROOT, 'rust');

const { status } = spawnSync('cargo', ['build', '--release', '--locked', '--target', TARGET], { cwd: FOLDER, stdio: 'inherit' });
if (status !== 0) throw new Error(`Rust did not build. It needs cargo and \`rustup target add ${TARGET}\`.`);

const wasm = readFileSync(join(FOLDER, 'target', TARGET, 'release/oak_layout.wasm'));
writeFileSync(join(ENGINE, 'src/render/rust-wasm.ts'), `/* Made by \`npm run rust\` from rust/: do not write here. */

/** The mark of the code that it was built from. */
export const SOURCE = '${rustSource(FOLDER)}';
export const WASM = '${wasm.toString('base64')}';
`);
console.log(`${wasm.length} bytes of WebAssembly`);
