# The visual review

Oak looks at a finished drawing and says what a person would see wrong: a text over another one, an arrow that goes through a box, letters that nobody can read. It uses fixed rules and measures, without AI: the same file gives the same answer each time.

- [What Oak does alone](#what-oak-does-alone)
- [Ask for the review](#ask-for-the-review)
- [What it looks at](#what-it-looks-at)
- [How strict it is](#how-strict-it-is)
- [Put it right](#put-it-right)
- [What it does not do](#what-it-does-not-do)

## What Oak does alone

In flow, architecture, state, er and class, each arrow without a place of its own is looked at before the drawing is shown. If it runs into a box, a text or another arrow, it gets another way, another place on its box, or another place for its text. A change stays only when it leaves less wrong.

- What you put by hand (`via`, `exit`, `enter`, `labelAt`, positions) never moves. The review tells you when it causes a problem.
- When there is no free space, the drawing stays with the least wrong, and the review tells you where.

## Ask for the review

```js
import { lint } from 'oak-format/engine/visual-lint/lint.js';

const report = await lint(text, { profile: 'standard', themes: ['light', 'dark'] });
if (!report.ok) for (const { severity, message, source } of report.findings) console.log(severity, source?.line, message);
```

| Field of the report | What it says |
|---|---|
| `status` | `pass`; `fail`, when something stops it; `incomplete`, when something was not measured |
| `score` | from 0 to 100, to compare two versions of the same diagram. `null` when something was not measured |
| `findings` | what is wrong: `rule`, `severity`, `message`, `subject` (the pieces), `source` (the line), `evidence` (the place in the drawing) |
| `pending` | what was not measured, and why |

From a terminal, `oak lint` of [open-arch-kit](https://openarchkit.dev) does the same.

## What it looks at

| Family | Rules |
|---|---|
| Pieces | over each other, outside their zone, too near the edge of the drawing |
| Arrows | through a box, crossed, one over another, with too many turns, along the border of a zone, two at the same point |
| Texts | over something, far from their arrow, too small, cut, outside their box |
| Colours | contrast of letters and lines, in the light and the dark theme |
| Composition | pieces almost in line, uneven spaces, too full, too empty. It is advice: it never stops a drawing |
| Movement | packets that hide or meet, texts that go too soon, flashes |

## How strict it is

| `profile` | Use it for | What stops the drawing |
|---|---|---|
| `draft` | a sketch | only a broken drawing |
| `standard` | every day; the default | what is `critical` |
| `presentation` | a big screen | `critical` and `high`, with bigger letters |
| `strict` | a team that wants it all | `critical` and `high` |

`rules` chooses some rules by their id. `exceptions` accepts one problem with a reason and, if you want, a last day (`until`).

## Put it right

```js
import { applyPatch, fixDiagram } from 'oak-format/engine/visual-lint/fixes.js';

const { patch, changed, left } = await fixDiagram(text, { preserveManualRoutes: true });
const better = patch ? applyPatch(text, patch) : text;
```

- `fixDiagram` only proposes: it tries each change on a copy, draws it and looks at it again. It never accepts a change that brings a new serious problem.
- It changes only the lines of the pieces at fault. Your comments and the rest of the text stay.
- An arrow placed by hand changes only with `preserveManualRoutes: false`. Without it, `left` says `manual`.
- With a person waiting, `limitMs` says how long the search can last: it stops with the best fix it found, and `left` says `time` for what it did not get to. Without it, the search ends by itself and the same text always gives the same fix.
- `first` takes the report that `lint` gave of the same text with the same options, so that `fixDiagram` does not make it again.
- `applyPatch` throws `StalePatchError` when the text changed after the proposal.

## What it does not do

- It does not know if the diagram is true, only if it can be read.
- The width of the letters is an estimate outside a browser. What depends on it says `estimated` in `evidence.confidence`.
- It does not see inside an image or an icon.
