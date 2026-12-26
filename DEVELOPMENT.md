# Work on oak-format

```sh
npm ci
npm run check
```

That is all: the part of the engine of Oak that reads `.oak` and draws it is in `engine/`. It is a copy, so do not change it here. To propose a change in it, open an issue or a pull request.

Who has the whole engine makes the copy again with `npm run engine`. It takes it from `../diagram-kit`, or from the folder in the environment variable `OAK_ENGINE`. To try a change without a copy, put that variable before `npm run check`.

## Commands

```sh
npm run check
npm run examples
npm run docs
npm run measure
```

1. Builds, checks the types and runs the tests. One test draws every example of these docs. Others open Google Chrome without a window.
2. Opens a server with a plain page, a React page and a playground where you write `.oak`.
3. Draws the pictures of the docs again, from the text above each one. Build first.
4. Measures the files and the times again, and writes them in `docs-data/measurements.json`. Then correct the numbers of “Size and speed” in `docs/en/limits.md` and `docs/es/limits.md`. Build first.

## Publish

The README files show pictures of the public guide, https://openarchkit.dev/docs/, because npm does not show the ones of the package. They are seen when the site is public with the guide, so publish both together. The site copies the pictures from `docs/`: run its `npm run docs` after the one of here.

`npm publish` runs all the checks first. Before it, run `npm run engine` and commit what changes. Then look at `npm pack --dry-run`: `dist/THIRD_PARTY.md` must name each library, and `LICENSE` and `NOTICE` must be there. A version that is on npm cannot be replaced: raise `version` in `package.json` each time.
