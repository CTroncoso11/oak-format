# Work on oak-format

This repository is the home of the code that reads `.oak` and draws it. The engine is in `engine/`: its code, tests, examples, assets and notices. `src/` is the `oak-format` package around it.

```sh
npm ci
npm run build
npm run check
```

`npm run engine:watch -- <folder>` watches the engine and writes its build into `<folder>/node_modules/oak-format`, for a checkout that uses the package.

`oak-format/engine/*` is for the Oak editor. It has no promise to stay equal between versions. The plugins of code editors use `oak-format/editor`, which is public: its types are in `src/editor-types.ts`, and `src/editor-platform.ts` takes the place of the engine's Node platform.

## Rust

`rust/` puts the lines of a drawing right in less time than `engine/src/render/tidy.ts`, which does the same where WebAssembly does not work. Change both together: they must give the same lines, and `tidy-rust.test.ts` compares them.

After a change in `rust/`, build it again. Only then you need Rust: the result is in `engine/src/render/tidy-wasm.ts`, and a test tells when it is old.

```sh
rustup target add wasm32-unknown-unknown
npm run rust
```

## Commands

```sh
npm run build
npm run check
npm run engine:watch -- <folder>
npm run examples
npm run docs
npm run measure
```

1. Builds the package and the engine library.
2. Builds, checks the types and runs the tests. One test draws every example of these docs. Others open Google Chrome without a window.
3. Watches the engine and writes its build into `<folder>/node_modules/oak-format`. A Node server needs a restart; Vite sees the new files.
4. Opens a server with a plain page, a React page and a playground where you write `.oak`.
5. Draws the pictures of the docs again, from the text above each one. Build first.
6. Measures the files and the times again, and writes them in `docs-data/measurements.json`. Then correct the numbers of “Size and speed” in `docs/en/limits.md` and `docs/es/limits.md`. Build first.

## Licence

This repository is under Apache-2.0: see `LICENSE` and `NOTICE`. The editor open-arch-kit uses PolyForm Shield 1.0.0 and lives in another repository.

## Publish

The README files show pictures of the public guide, https://openarchkit.dev/docs/, because npm does not show the ones of the package. They are seen when the site is public with the guide, so publish both together. The site copies the pictures from `docs/`: run its `npm run docs` after the one of here.

`npm publish` runs all the checks first. Then look at `npm pack --dry-run`: `dist/THIRD_PARTY.md` must name each library, and `LICENSE` and `NOTICE` must be there. A version that is on npm cannot be replaced: raise `version` in `package.json` each time.
