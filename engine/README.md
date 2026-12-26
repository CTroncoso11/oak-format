# The Oak engine

This folder is the home of the code that reads `.oak` and draws it. It has the engine source, its tests, its examples, its assets and its notices.

From the root of the repository:

```sh
npm run build
npm run check
npm run engine:watch -- <folder>
```

`build` builds the package and the engine library. `check` builds, checks the types and runs the tests. `engine:watch` watches the engine and writes its build into `<folder>/node_modules/oak-format`.

`oak-format/engine/*` is for the Oak editor. It has no promise to stay equal between versions.

This repository is under Apache-2.0: see `../LICENSE` and `../NOTICE`. The editor open-arch-kit uses PolyForm Shield 1.0.0 and lives in another repository.

`THIRD_PARTY.md` has the licences of the work of other people in this repository. `notices/` has their texts. The npm package has its own notice with the licences of the libraries inside it.
