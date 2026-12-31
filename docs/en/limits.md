# Limits and errors

How to read an error, the most common ones, and how big a diagram can be.

To know if Oak can do something, read [What Oak does not do](what-oak-does-not-do.md).

- [Read an error](#read-an-error)
- [Common errors](#common-errors)
- [Things that fail without an error](#things-that-fail-without-an-error)
- [Limits of Oak](#limits-of-oak)
- [Size and speed](#size-and-speed)

## Read an error

```oak invalid
flow right
a "Order"
b "Paid" [stauts: prop]
a -> c
```

```text
3:11 Unknown field “stauts” in the node. Did you mean “status”?
4:6 Connection a → c: node "c" does not exist.
```

Each error has a `line`, a `column` and a `message`. The message says what to write. `validate(text, { lang: 'en' })` gives you the whole list at once.

## Common errors

**The first line is not a type.** A diagram always starts with its type.

```oak invalid
a "Order"
b "Paid"
a -> b
```

```text
1:1 The first line must be the diagram type (flow, architecture, gantt, sequence, er, class, state, mindmap, gitgraph, chart, wireframe, sankey, topic), not “a”. Did you mean “er”?
```

**No spaces around the arrow.** Write `a -> b`.

```oak invalid
flow
a "Order"
b "Paid"
a->b
```

```text
4:1 id: only letters, numbers, _ . -
```

**Two connections in one line.** Write `format 4` on the first line, or two lines.

```oak invalid
flow
a "Order"
b "Paid"
c "Sent"
a -> b -> c
```

```text
5:8 this needs format 4: write format 4 on the first line of the .oak ([format: 4] on a pages line), or "format": 4 at the root of the JSON
```

**A colour with a digit too few or too many.** After the `#` there are 6 digits, or 3 in the short form. A [transparent colour](style-fields.md#transparent-colours) has 8, or 4.

```oak invalid
flow
a "Order" [fill: #e0f2f]
```

```text
2:18 free color: #rrggbb or #rgb, or #rrggbbaa or #rgba with transparency (hexadecimal digits, e.g. #2f6db5 or #2f6db580)
```

**A transparent colour where it does not go.** Only `fill`, `fillTo` and `stroke` take it. A text, a connection, a free shape, a packet and a shadow are solid.

```oak invalid
flow
a "Order" [textColor: "#2f6db580"]
```

```text
2:23 this color takes no transparency: write it as #rrggbb. Only a background (fill, fillTo) and a border (stroke) take #rrggbbaa
```

**Something of `format 2` in a file without it.** Write `format 4` at the end of the first line: it has all of [`format 2`](language.md#format-2). Here it is a name as the colour of a piece. A style, a packet, an animation, an icon of your own or a `radius` gives the same message.

```oak invalid
flow
a "Order" [fill: red]
```

```text
2:18 this needs format 2: write format 2 on the first line of the .oak ([format: 2] on a pages line), or "format": 2 at the root of the JSON
```

**A style, a colour, a packet, an animation or an icon of your own that does not exist.** `validate` gives it as a problem. The drawing goes on without it.

```oak invalid
flow format 2
style .critical [fill: teal]
a "Order" [class: critcal]
b "Paid" [fill: brand]
a -> b [carry: coin]
```

```text
3:19 style ".critcal" does not exist. Did you mean “critical”?
4:17 color "brand" does not exist.
5:16 packet "coin" does not exist.
```

**A number that is too big or too small.** The message says from where to where it goes.

```oak invalid
flow format 2
a "Order" [radius: 80, opacity: 40]
```

```text
2:20 radius goes from 0 to 64
2:33 opacity goes from 0 to 1
```

**An icon of your own that Oak cannot read.** The message says why. The [rules](icons.md#your-own-icons) are on the page of the icons.

```oak invalid
flow format 2
icon box "<svg><rect width='8' height='8'/></svg>"
a "Order" [icon: own:box]
```

```text
2:10 the .svg does not say its size: it needs viewBox, or width and height
```

**A file for a newer version.** Update `oak-format`.

```oak invalid
flow format 9
a "Order"
```

```text
1:13 This file uses format 9 and this program understands up to 6.
```

These are the versions that read each one:

| Format | It adds | It needs |
|---|---|---|
| nothing, or `1` | the thirteen types less two, colours and ready movements | `oak-format` 0.1.0 |
| `2` | names for colours and looks, packets and actions | `oak-format` 0.1.0 |
| `3` | data, touch, scenarios, `sankey` and `topic` | `oak-format` 0.2.0 |
| `4` | values, templates, chains, effects and packages | `oak-format` 0.8.0 |
| `5` | the look of each piece in the thirteen types, the zones and the page | `oak-format` 0.9.0 |
| `6` | templates with parts and ports | `oak-format` 0.10.0 |

**A label without the colon.** Write `a -> b : pays`.

```oak invalid
flow
a "Order"
b "Paid"
a -> b pays
```

```text
4:8 Expected ":" followed by the label, not “pays”. Write one connection per line.
```

**A word that two fields know.** Write the key: `status: prop`.

```oak invalid
architecture
a "Orders" [prop]
```

```text
2:13 “prop” is ambiguous in the node: write variant: prop or status: prop.
```

**A box without a name.** In architecture a box needs a title or a `tech`.

```oak invalid
architecture
api
```

```text
2:1 node: missing title or tech
```

**A technology or an icon that does not exist.** The message shows how to write one. All the names are in the [lists of this guide](icons.md).

```oak invalid
architecture
db "Orders" [tech: postgress]
```

```text
2:20 unknown technology: "postgress". Write one of the Oak catalog, such as postgres, react or aws.lambda. Did you mean “postgres”?
```

**A state without the word `state`.**

```oak invalid
state
idle "Idle"
```

```text
2:1 Expected state, start, end, choice, fork, join, history, junction, deep-history, entry-point, exit-point, terminate or a transition (a -> b), not “idle”.
```

**A column at the start of the line.** Columns, members and tasks go indented.

```oak invalid
er
entity users
id uuid
```

```text
3:1 Expected entity id or a relation (a ||--o{ b), not “id”. Columns are indented under their entity.
```

**A date or a task that is not complete.**

```oak invalid
gantt
section "Build"
  api "API" [start: 2027-1-4, duration: 2w]
  web "Web" [after: api]
```

```text
3:21 date: YYYY-MM-DD
4:3 task: missing duration or end (or milestone: true)
```

**A shape without a position.** Add `@ x,y`.

```oak invalid
flow
a "Order"
shape s1 rect "Look"
```

```text
3:7 Invalid input: expected number, received undefined
```

**The same id two times.** Each piece needs its own id. The error shows the second one.

```oak invalid
flow
a "Order"
a "Paid"
```

```text
3:1 Duplicate id: "a".
```

**A connection without its pieces.** A connection does not make them. Write one line for each piece first, like `order "Order"`.

```oak invalid
flow
order -> paid
```

```text
2:1 Connection order → paid: node "order" does not exist.
2:10 Connection order → paid: node "paid" does not exist.
```

**A branch that does not exist.** In a git graph, write `branch fix` before `checkout fix`. The message says it in another form.

```oak invalid
gitgraph
commit "Start"
checkout fix
```

```text
3:10 gitgraph: cannot checkout "fix": the branch does not exist. Create it first with { "do": "branch" }.
```

**A name of format 4 that does not exist.** A template, a transition, an effect or a value. A letter is often all that is wrong.

```oak invalid
architecture format 4
api "API"
transition drop 500ms
  at 0% [y: -20]
effect fail target
  set target [stroke: red]
animate scene
  step
    show api [with: drp]
    run fial on api
```

```text
9:21 transition "drp" does not exist. Did you mean “drop”?
10:9 effect "fial" does not exist. Did you mean “fail”?
```

**Styles that are based on each other.** A circle of styles has no end.

```oak invalid
flow format 4
style .a [class: b]
style .b [class: a]
x "X" [class: a]
```

```text
2:18 the styles form a cycle: .a -> .b -> .a
```

## Things that fail without an error

- A `step` of `animate` that names a zone, a lane, a namespace, a state with other states inside or a free shape does nothing, and there is no message. The [actions](scenes.md#the-actions-of-a-step) below a step can name those pieces. An id that does not exist is a problem in `validate`, but the drawing goes on.
- In flow and architecture, a `dataset` without [`format 3`](language.md#format-3) or higher and a `template` without [`format 4`](language.md#format-4) are read as boxes. If you see a box with the text “dataset” or “template”, add the format to the first line.
- In flow, a first word that is not a [kind](types/flow.md) is taken as the id, and the rest of the line as its text.
- The steps of an `animate` without a preset are not used, unless one of them has actions.
- `rotate` in a state with other states inside is kept in the text, but it is not drawn.
- `shadow` is not drawn with the `print` theme. With `shadow: none`, the other fields of the shadow do nothing.
- `radius` does nothing in a piece that is not a box, like a decision or a note.
- A free shape `icon` draws only icons of your own and of the libraries of products. With a built-in name, `si:` or `cloud:`, its place is empty.
- Without `format 2` or higher, the text on a light `fill` stays white with the `dark` theme and cannot be read. Write `format 4` on the first line, or add `textColor: "#1e1a16"`.
- A `chart` whose series have more or fewer numbers than categories is drawn anyway.

## Limits of Oak

### What the SVG does not have

The SVG of `render` and the canvas of `paint` are only the drawing. They do not have the `title`, the `kicker`, the `lead` or the legend. `mount`, `run`, `<oak-diagram>` and `OakDiagram` do show them, around the drawing.

The [packets](scenes.md#packets) and the texts of the [steps](animation.md#steps-of-an-animation) are only in a drawing that moves.

The names of the series and of the slices of a [chart](types/chart.md) are in the legend. So for a chart with several colours, use one of those four.

### Limits of what you define

| Thing | Limit |
|---|---|
| colours, styles, packets and animations | 100 of each one in a file, with those of all its pages |
| icons of your own | 40 in a file, and 256 KB together |
| one of those icons | 32 KB, and 500 elements, one inside another up to 16 levels |
| the name of any of them | 40 characters |
| an animation | from `100ms` to `60s`, with 20 points |
| what an animation moves | `x` and `y` up to 4000 pixels to each side, `rotate` up to 3600 degrees to each side, `scale` from 0 to 4 |
| the `size` of a packet | from 6 to 64 pixels |
| the actions of a diagram | 200, one below another up to 8 levels |
| one `send` | 12 connections |
| `times` and `count` | 600 |
| packets of `send` at the same time | 60; the ones of `carry` do not count |
| a round with actions | 60 seconds |

How to use them is in [scenes](scenes.md). The limits of the looks are beside each field, in [styles](style-fields.md#corners-and-borders).

Over a limit there is always a message. Most of them are errors, and nothing is drawn. In five cases the drawing goes on, and the message is in the [`warnings`](api.md#render) of `render`:

- an icon with too many elements or levels: it is left out;
- too many packets of `send` at the same time;
- a round of more than 60 seconds;
- a round that repeats too much: only its first times are drawn;
- more than 20 pieces that blur or glow at the same time.

### Limits of data, scenarios and bodies

| Thing | Limit |
|---|---|
| `dataset` | 20 in a file, each one with 30 columns and 500 rows |
| rows that a live table shows | from 1 to 20 |
| `body` | 100 in a file, 64 KB each one |
| fields of a packet | 12 |
| endpoints of a box | 12 |
| `scenario` | 20 in a diagram |
| the value of a datum in the drawing | 28 letters; a longer one is cut with `…` |
| `trace` | 200 calls, one below another up to 20 levels |
| `latency` | one hour |
| `zoom` of `camera` | from 1 to 4 |
| a sankey | 60 stages and 200 connections |
| a topic | 12 partitions, 200 events and 6 groups |

### Limits of format 4

| Thing | Limit |
|---|---|
| values, templates, transitions and effects | 100 of each one in a file |
| one transition | from `100ms` to `60s`, with 20 points |
| the actions of one effect | 200, one below another up to 8 levels |
| styles based on styles | 4 levels |
| packages | 5 in a file, and 256 KB together |
| the version of a package | from 1 to 9999 |
| `burst` | from 4 to 40 sparks |
| `ripple` | from 1 to 5 rings |
| `blur` | from 0 to 12 |
| `glow` | from 0 to 24 |
| pieces that blur or glow at the same time | 20; the others are not shown that way |

More in [Format 4](format4.md), [Transitions](transitions.md#limits-and-traps), [Effects](effects.md#limits-and-traps) and [Packages](packages.md#limits-and-traps).

### Other limits

- The library reads `.oak` only.
- It shows and does not edit: a person can touch, choose and open, but cannot change the diagram.
- It does not open other files: a `page` with `file` cannot be drawn.
- A page must come from a web server. If you open it as a file, the diagram does not load.
- If your site has a `Content-Security-Policy`, its `script-src` must have `'wasm-unsafe-eval'`. Without it, flow, architecture, ER, class and state diagrams are not drawn.
- With that policy, an SVG of `render` that you put inside the page also needs `'unsafe-inline'` in `style-src`. Without it, use `mount`, or put the SVG in an `<img>`.
- In a page that has `require-trusted-types-for 'script'`, `mount`, `run` and `<oak-diagram>` show an error in the place of the diagram. There, put an SVG of `render` in an `<img>`.
- A drawing that takes more than one minute is stopped with an error.
- `validate` gives all the problems of the text at once. The few that only the drawing sees come when the rest is right, and of those each diagram gives the first one.
- `gantt`, `chart`, `sequence`, `mindmap`, `gitgraph`, `wireframe`, `sankey` and `topic` take no positions by hand: there `@ x,y` is an error, or part of the text if the text has no quotes.
- In `gantt`, a `duration` or a `lag` goes up to `9999d` or `9999w`, and a plan ends in the year 9999 at the latest. A scale of days or weeks that would need more than 40,000 columns goes by months.
- `via` takes 64 points at most, `fontSize` goes from 8 to 48 and `rotate` from -360 to 360.
- Above 1000 pieces the engine uses a faster and less tidy layout. `render` tells you in `warnings`.
- `stringify` writes the text in one fixed form. Your `#` notes and your spaces are lost.

## Size and speed

What a page downloads, compressed with gzip:

| File | Size | When |
|---|---|---|
| `oak-format.js` | 80 kB | always |
| `draw.js` | 407 kB | with the first diagram |
| `elk.js` and `elk.wasm` | 1854 kB | with the first flow, architecture, ER, class or state diagram: they find the places |
| `play.js` | 9 kB | with the first diagram that has a touch, a scenario or a heat map with moments |
| `body.js` | 13 kB | with the first diagram that has a body |
| one file of `icons` | 67 kB at most | when a diagram uses an icon of that file |

Your server must compress `.wasm` files too: without it, `elk.wasm` is 5.8 MB. `elk-node.js` is for Node, and no page downloads it.

How long a drawing takes:

| Drawing | Time |
|---|---|
| the first one, with the files already on the computer | 0.2 seconds |
| the next ones, of a usual size | 2 to 14 ms |
| a flow of 200 pieces | 33 to 51 ms |

These are the numbers of one measurement of this version in Chrome 159 and Node 24, on 28 December 2026, on a computer with an AMD Ryzen 9 5900X that was busy with other work. Yours will give other numbers. They are in [measurements.json](../../docs-data/measurements.json).
