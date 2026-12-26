# Third-party notices

The npm libraries that are inside the built files are not here: each build writes their licences in `THIRD-PARTY-LICENSES.txt`.

## draw.io (diagrams.net)

https://github.com/jgraph/drawio. Its code is under the Apache License 2.0: the text is in `notices/Apache-2.0.txt`. Its icons and
stencils, and what comes from them, have other terms: they may not be used in, distributed for use with, or included in
Atlassian products or the Atlassian marketplace without written permission from draw.io.

The layer-order icons (bring forward, send backward, to front, to back) and the stacking semantics of the order
commands (one step per command, to front and to back keep the selection's relative order, as in `mxGraph.cellsOrdered`)
are ported from draw.io (`InlineToolbar.js`, `Editor.js`, `mxGraph.js`) into
`web/src/components/canvas/order-icons.tsx` and `web/src/spec/stacking.ts`. No draw.io code is bundled.

The geometry of the standard shape library (ISO 5807 flowchart, UML and C4 silhouettes, their proportions, text insets
and the default C4 colours) in `src/render/shape-geometry.ts`, `src/model/catalog.ts` and
`assets/types/library.css` is derived from draw.io (`Shapes.js`, `shapes/mxFlowchart.js`, the flowchart stencils,
`Sidebar-*.js`, `mxClient.js` and `mxShapeC4Person2`). Copyright (c) 2020-2025 JGraph Holdings Ltd and draw.io AG. What
comes from its code is under the Apache License 2.0, and what comes from its stencils has the terms of the stencils. The
shapes are re-implemented as parametric SVG paths; no draw.io code is bundled.

## Eclipse Layout Kernel (ELK)

[elk-rs](https://github.com/openedges/elk-rs) 0.12.7 (npm `@openedges/elk-layout`), ELK rewritten in Rust, orders the
diagrams in Node and in the browser. Eclipse Public License 2.0, or GPL-3.0-or-later as secondary licence; it is used under
the [EPL-2.0](https://www.eclipse.org/legal/epl-2.0). Its source code is in
https://github.com/openedges/elk-rs/tree/v0.12.7. It comes from the Eclipse Layout Kernel project
(https://github.com/eclipse-elk/elk); its content is the property of its authors or their employers.

Only its WebAssembly build is used, never its native addons, and its `.wasm` file has no changes.

### Rust libraries inside the WebAssembly of elk-rs

The file names these libraries. All of them are used under the MIT licence:

| Library | Version | Licence | Copyright |
| --- | --- | --- | --- |
| [serde_json](https://github.com/serde-rs/json) | 1.0.149 | MIT or Apache-2.0 | Its authors |
| [itoa](https://github.com/dtolnay/itoa) | 1.0.17 | MIT or Apache-2.0 | Its authors |
| [smallvec](https://github.com/servo/rust-smallvec) | 1.15.1 | MIT or Apache-2.0 | Copyright (c) 2018 The Servo Project Developers |
| [wasm-bindgen](https://github.com/wasm-bindgen/wasm-bindgen) | 0.2.113 | MIT or Apache-2.0 | Copyright (c) 2014 Alex Crichton |
| [hashbrown](https://github.com/rust-lang/hashbrown) | 0.17.1 | MIT or Apache-2.0 | Copyright (c) 2016 Amanieu d'Antras |
| [dlmalloc](https://github.com/alexcrichton/dlmalloc-rs) | 0.2.13 | MIT or Apache-2.0 | Copyright (c) 2014 Alex Crichton |
| [Rust standard library](https://github.com/rust-lang/rust) | 1.97.1 | MIT or Apache-2.0 | Copyright (c) The Rust Project Contributors |

The `Cargo.lock` of elk-rs 0.12.7 has more libraries for this build, which can be inside without their name:

- MIT, or MIT with another licence to choose: serde and serde_core 1.0.228, zmij 1.0.19, rustc-hash 2.1.1,
  once_cell 1.21.3 and pest 2.8.5 (their authors); memchr 2.7.6 and ucd-trie 0.1.7 (Copyright (c) 2015 Andrew Gallant);
  cfg-if 1.0.4 (Copyright (c) 2014 Alex Crichton); parking_lot 0.12.5, parking_lot_core 0.9.12 and lock_api 0.4.14
  (Copyright (c) 2016 The Rust Project Developers); scopeguard 1.2.0 (Copyright (c) 2016-2019 Ulrik Sverdrup "bluss" and
  scopeguard developers).
- ISC: json5 0.4.1 (Copyright 2018 Callum Oakley).

MIT licence:

> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
> documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
> rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
> persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
> Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
> WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
> COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
> OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

ISC licence:

> Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted,
> provided that the above copyright notice and this permission notice appear in all copies.
>
> THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL
> IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
> INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
> ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
> THIS SOFTWARE.

## draw.io icon libraries

The vendor icon libraries under `assets/icons/<lib>/` are generated by `scripts/drawio-libs.ts` from the
`jgraph/drawio` reference repository (Apache-2.0 code). The draw.io stencil/icon licence states that its icon sets,
stencils and derivatives may not be used in, distributed for use with, or included in Atlassian products or the
Atlassian marketplace/plugin ecosystem without written permission from draw.io; end-user diagram output is not
restricted. Each library keeps its own vendor terms and trademark notice (see the linked `NOTICE.md`):

- `aws4` — AWS: [NOTICE](assets/icons/aws4/NOTICE.md)
- `gcp` — Google Cloud: [NOTICE](assets/icons/gcp/NOTICE.md)
- `azure` — Microsoft Azure: [NOTICE](assets/icons/azure/NOTICE.md)
- `cisco19` — Cisco: [NOTICE](assets/icons/cisco19/NOTICE.md)
- `cisco-safe` — Cisco SAFE: [NOTICE](assets/icons/cisco-safe/NOTICE.md)
- `ibm` — IBM Cloud: [NOTICE](assets/icons/ibm/NOTICE.md)
- `salesforce` — Salesforce: [NOTICE](assets/icons/salesforce/NOTICE.md)
- `atlassian` — blocked (licence forbids redistribution; no icons are shipped): [NOTICE](assets/icons/atlassian/NOTICE.md)
- `android` — Android: [NOTICE](assets/icons/android/NOTICE.md)
- `ios` — iOS: [NOTICE](assets/icons/ios/NOTICE.md)
- `active-directory` — Active Directory: [NOTICE](assets/icons/active-directory/NOTICE.md)

Libraries not imported: AWS3, AWS3D, AWS2/AWS1, old GCP, old Azure, MS Cloud Architecture, Cisco classic and
Atlassian v1 (superseded by the libraries above to keep the picker small); iOS mockup and generic Mockup (only JS
painters, no stencil data); draw.io Advanced/Misc (not icons, mapped to native shapes). See `assets/icons/README.md`.

## Brand and cloud icons

- `si:` icons: [Simple Icons](https://github.com/simple-icons/simple-icons) 16.41.0, each logo drawn again in one colour. The
  project is CC0-1.0, but some of its icons have a licence of their own: [the list](notices/icons/si.md). Oak leaves out 38 of
  them (`src/model/icons/withheld.ts`): the ones whose owners ask for a permission for every use or do not allow use in a
  product, the ones that do not allow commercial use or changes, and the ones under the GPL or the AGPL. The owners of some
  that stay want them only in their own colours: the list says which.
  No licence covers the trademarks: they belong to their owners.
- Logos in their own colours (`iconColor brand`, `assets/brand-logos.json`):
  [Logos](https://github.com/gilbarbara/logos). The project is CC0-1.0, but that does not cover the logo of each brand: the
  licences of [the list](notices/icons/si.md) count for these too.
- `cloud:` icons (`assets/vendor-icons.json`): the official icons of [Google Cloud](https://cloud.google.com/icons) and
  [Microsoft Azure](https://learn.microsoft.com/azure/architecture/icons/), under the terms of their owners, and the icons of
  AWS and Memcached from Logos. Microsoft permits the use of its icons only in architectural diagrams, training materials or
  documentation. The names and the logos are trademarks of Google LLC, Microsoft Corporation, Amazon.com, Inc. or its
  affiliates, and the Memcached project.

## Fonts of the editor

[Lato](https://www.latofonts.com), Copyright (c) 2010-2014 by tyPoland Lukasz Dziedzic with Reserved Font Name "Lato", under the
SIL Open Font License 1.1: the text is beside the files, in `fonts/OFL.txt` of the built editor.
