# Changelog

All notable changes to oak-format.

## [0.13.0] - 2027-01-01

Versions 0.11.0 and 0.12.0 were not published to npm. These notes cover everything since 0.10.0.

### Highlights

- **Our own layout engine.** oak-format now places the boxes and the lines with its own Rust package, compiled to WebAssembly. It replaces ELK, and it is inside the package: there is nothing else to install or to serve. In our test, a new project with the package and its peer dependencies went from 97 MB to 70 MB.
- **Boxes stay in place while you edit.** When the text changes, the boxes stay as near as they can to where they were. Flows also follow the order of the text.
- **`oak-format/editor`.** What a plugin of a code editor needs: errors with their fixes, suggestions, colors and `oak` blocks in notes. It runs in a page, in a worker and in Node. See the [guide](https://github.com/CTroncoso11/oak-format/blob/main/docs/en/recipes.md#help-people-write-oak-in-your-editor).

### Features

- `render` gives `places`, where each box is. Give them back as `near` to keep the next drawing close to the last one.
- `steady: false` turns off the boxes that stay in place. It is on by default.

### Improvements

- Lines keep off the sides of the boxes, take fewer turns, and run together less often.
- A line that is alone on a side of its box leaves from the middle of it.
- Large drawings do not get too wide.

### Fixes

- A start or an end with many arrows grows, so that the arrowheads do not touch.
- Very large or hostile diagrams do not hang or stop the layout.

### Upgrading

- **Your drawings will look different.** The boxes of flow, architecture, ER, class and state diagrams can be in other places. Your `.oak` files need no changes. If you compare pictures in your tests, make them again.
- **Remove `@openedges/elk-layout`** from your project if only oak-format used it.
- **If you serve the files yourself**, `elk.js` and `elk.wasm` do not exist anymore. Remove them from your server.
- **If your page has a Content Security Policy**, it must let WebAssembly run (`'wasm-unsafe-eval'`), as before.
- Above 200 pieces the engine uses a faster and less tidy layout. Before, the limit was 1000. `render` tells you in `warnings`.

[0.13.0]: https://github.com/CTroncoso11/oak-format/releases/tag/0.13.0
