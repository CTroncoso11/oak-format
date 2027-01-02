# Changelog

All notable changes to oak-format.

## [0.13.3] - 2027-01-02

### Fixed

- **The card of a packet.** When it has no room beside its packet, it can go a little farther, over or under it, to leave the boxes free. If the free place is too far, it still covers a part of a box.

## [0.13.2] - 2027-01-01

### Fixed

- **Sankey, with the pointer over it.** The moving lines of the bands now show when you point at them in an animated SVG, and in `pulse` they do not all start at the same time.

## [0.13.1] - 2027-01-01

### Fixed

- **The walkthrough of a drawing with some brand icons.** With an icon that has its own gradient, like the one of Amazon CloudFront, the animated SVG had a tag without its end, and a browser showed an error in place of the drawing. This is not new in 0.13.0.

## [0.13.0] - 2027-01-01

oak-format has its own layout engine. It is written in Rust, compiled to WebAssembly, and it replaces ELK. In our tests, drawings have **half the line crossings**, connected diagrams of 50 boxes are ready **6 to 9 times sooner**, and a page downloads **72% less** to show its first diagram.

Versions 0.11.0 and 0.12.0 were not published to npm. These notes cover everything since 0.10.0.

### At a glance

| | 0.10.0 | 0.13.0 | Change |
|---|---:|---:|---:|
| Line crossings, in 210 diagrams | 7,130 | 3,546 | **-50%** |
| Time to draw a flow of 50 boxes | 483 ms | 75 ms | **6.4 times faster** |
| Download for the first diagram of a page, gzip | 2,378 kB | 658 kB | **-72%** |
| New project with its peer dependencies, on disk | 97 MB | 70 MB | **-28%** |
| Memory to draw 200 states | 327 MB | 187 MB | **-43%** |
| How far a box moves when you add another one | 109 px | 44 px | **-60%** |

### Highlights

- **Our own layout engine.** It places the boxes and the lines together, and it is inside the package. There is nothing else to install or to serve.
- **Boxes stay in place while you edit.** When the text changes, the boxes stay as near as they can to where they were. Flows also follow the order of the text.
- **`oak-format/editor`.** What a plugin of a code editor needs: errors with their fixes, suggestions, colors and `oak` blocks in notes. It runs in a page, in a worker and in Node. See the [guide](https://github.com/CTroncoso11/oak-format/blob/main/docs/en/recipes.md#help-people-write-oak-in-your-editor).

### Cleaner drawings

The same 210 diagrams, drawn with each version and checked with the same review rules. Lower is better.

| In 210 diagrams with 10,458 lines | 0.10.0 | 0.13.0 | Change |
|---|---:|---:|---:|
| Line crossings | 7,130 | 3,546 | -50% |
| Turns of the lines | 41,764 | 31,872 | -24% |
| Turns that were not needed | 788 | 351 | -55% |
| Lines that run together and are hard to tell apart | 1,284 | 0 | -100% |
| Lines that go through a box | 355 | 24 | -93% |
| Sides of a box with too many lines | 231 | 23 | -90% |
| Lines too close to the label of another | 69 | 4 | -94% |
| Arrowheads that touch | 58 | 19 | -67% |
| Total length of the lines | 6.76 M px | 6.28 M px | -7% |

Line crossings by type of diagram:

| Type | 0.10.0 | 0.13.0 | Change |
|---|---:|---:|---:|
| Flow | 2,500 | 949 | -62% |
| ER | 957 | 445 | -54% |
| Architecture | 1,659 | 847 | -49% |
| State | 1,013 | 650 | -36% |
| Class | 1,001 | 655 | -35% |

### Faster

Median time to draw one diagram, in milliseconds. These diagrams have cycles and many connections.

| Type | 50 boxes | 100 boxes | 200 boxes |
|---|---:|---:|---:|
| Flow | 483 → 75 | 873 → 117 | 1,653 → 410 |
| Architecture | 434 → 63 | 848 → 121 | 924 → 221 |
| ER | 400 → 46 | 503 → 105 | 800 → 289 |
| Class | 395 → 58 | 546 → 102 | 594 → 189 |
| State | 354 → 56 | 534 → 95 | 590 → 173 |

A simple tree takes the same time as before: 9 ms for 200 boxes in both versions.

### Smaller

| What a page downloads, gzip | 0.10.0 | 0.13.0 |
|---|---:|---:|
| `oak-format.js` | 85 kB | 85 kB |
| `draw.js` | 445 kB | 573 kB |
| `elk.js` and `elk.wasm` | 1,848 kB | not needed |
| **All, for the first diagram** | **2,378 kB** | **658 kB** |
| `embedded.js`, all in one file | 2,452 kB | 707 kB |

### Steady while you edit

We added one box in the middle of 100 diagrams and looked at the others.

| | 0.10.0 | 0.13.0 |
|---|---:|---:|
| Mean distance that a box moved | 109 px | 44 px |
| Boxes that did not move | 21% | 34% |

### Features

- `render` gives `places`, where each box is. Give them back as `near` to keep the next drawing close to the last one.
- `steady: false` turns off the boxes that stay in place. It is on by default.

### Improvements

- A line that is alone on a side of its box leaves from the middle of it.
- Large drawings do not get too wide.

### Fixes

- A start or an end with many arrows grows, so that the arrowheads do not touch.
- Very large or hostile diagrams do not hang or stop the layout.

### Known limits

- **Drawings can be larger.** In our tests they take 25% more area. Flow and architecture diagrams grow the most. ER, class and state diagrams get smaller.
- **A line can still go through a box.** It happened with 24 of 10,458 lines. In architecture, ER, class and state diagrams it did not happen in 0.10.0, and it happens with 16 lines now.

### Upgrading

- **Your drawings will look different.** The boxes of flow, architecture, ER, class and state diagrams can be in other places. Your `.oak` files need no changes. If you compare pictures in your tests, make them again.
- **Remove `@openedges/elk-layout`** from your project if only oak-format used it.
- **If you serve the files yourself**, `elk.js` and `elk.wasm` do not exist anymore. Remove them from your server.
- **If your page has a Content Security Policy**, it must let WebAssembly run (`'wasm-unsafe-eval'`), as before.
- Above 200 pieces the engine uses a faster and less tidy layout. Before, the limit was 1000. `render` tells you in `warnings`.

### How we measured

- Both versions came from npm and ran on the same computer: Apple M2 Pro, Node 24.
- The 210 diagrams are random and the same for both versions: flow, architecture, ER, class and state, with 10 to 100 boxes. They are not the ones that we used to adjust the engine.
- Each time is the median of 5 to 9 diagrams. Each memory number is from one run.
- Your diagrams and your computer will give other numbers.

[0.13.3]: https://github.com/CTroncoso11/oak-format/releases/tag/0.13.3
[0.13.2]: https://github.com/CTroncoso11/oak-format/releases/tag/0.13.2
[0.13.1]: https://github.com/CTroncoso11/oak-format/releases/tag/0.13.1
[0.13.0]: https://github.com/CTroncoso11/oak-format/releases/tag/0.13.0
