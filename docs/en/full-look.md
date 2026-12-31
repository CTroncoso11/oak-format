# The full look

With `format 5` you can change how everything looks, in the thirteen types: the page, the zones, the boxes, the lines and each piece. It needs `oak-format` 0.9.0.

- [From the usual look to another one](#from-the-usual-look-to-another-one)
- [The page](#the-page)
- [Zones](#zones)
- [The outline and the light of a piece](#the-outline-and-the-light-of-a-piece)
- [Lines and their labels](#lines-and-their-labels)
- [The pieces of each type](#the-pieces-of-each-type)
- [Limits and traps](#limits-and-traps)

## From the usual look to another one

```oak
flow right format 5
title "A tool call"

style page [fill: "#05080f", aura: "#0e749055", auraTo: "#7e22ce45", pattern: grid, patternColor: "#67e8f90f", pad: 44, font: mono, textColor: "#e6edf7", subColor: "#7f93b2", accent: "#22d3ee"]
style zone [fill: "#0b122066", stroke: "#1f3a4d", radius: 18, textColor: "#67e8f9", titleFill: "#00000000"]
style node [fill: "#0a1a22", stroke: "#22d3ee", radius: 12, subColor: "#7fb0b8", iconFill: "#0e2a33", iconColor: "#67e8f9", glow: 6]
style edge [color: "#22d3ee", corner: 18, end: open, labelFill: "#0a1220", labelStroke: "#1f3a4d", labelColor: "#a5f3fc"]
style .risk [fill: "#210d1c", stroke: "#f472b6", iconFill: "#3a1530", iconColor: "#f9a8d4", glowColor: "#ec4899", figure: cut]
style .guard [color: "#f472b6", line: dashed, labelColor: "#fbcfe8", labelStroke: "#5b2145"]

lane one "Request"
  user "User" [icon: user, sub: "asks"]
  plan "Planner" [icon: gear, sub: "picks the tool"]
lane two "Permissions"
  gate "Approval" [icon: lock, sub: "policy", class: risk]
lane three "Work"
  tool "Tool" [icon: api, sub: "runs"]
  db "Memory" [icon: db, sub: "keeps"]

user -> plan : sends
plan -> gate : checks [class: guard]
gate -> tool : allows
tool -> db : writes
tool -> plan : result [dashed]
```

![A dark page with a fine grid and two soft lights; three lanes with cyan boxes that shine, and a pink one with cut corners](../images/en/full-look-signal.svg)

Take out the `style` lines and the same diagram has the usual look. So you can keep them and change only the boxes.

## The page

`style page [ … ]` is for the whole drawing. There is one, and it takes only these fields:

| Field | What it does |
|---|---|
| `fill`, `fillTo`, `fillAngle` | the background, with one colour or two |
| `aura`, `auraTo` | two soft lights: one at the top left and one at the bottom right |
| `pattern` | a drawing over the background: `none`, `grid`, `dots`, `lines`, `cross` or `diagonal` |
| `patternColor`, `patternSize` | its colour, and the space between its lines: 6 to 200 pixels |
| `patternMotion`, `auraMotion` | how the drawing and the lights move by themselves: `none`, `drift` (they go along) or `pulse` (they come and go) |
| `speed` | how fast they move: `slow`, `normal` or `fast` |
| `pad` | space around the drawing: 0 to 200 pixels |
| `textColor`, `subColor`, `font` | the texts that do not say another thing |
| `accent` | the main colour: lines, heads and headings |
| `surface`, `stroke` | the inside and the soft lines of the pieces |
| `series` | up to 8 colours that branches, bars and flows take in turn: `series: ["#22d3ee", "#f472b6"]` |

The title, the text under it and the legend take the background, the colours and the font of the page too.

## Zones

`style zone [ … ]` is for all that goes around other things: a zone, a lane, a namespace, a state with others inside, a block of a sequence, a section of a gantt and a screen of a wireframe. A zone takes the fields of a box for the inside, the border, the shadow and the text, and also `figure`, `glow`, `glowColor`, `subColor` and the three of its title: `titleFill`, which is behind it; `titleCase`, `upper` (in capitals) or `plain` (as you write it); and `titlePlace`, `inside`, `border` (on the top border) or `above` (over the zone). A namespace already has its title in a tab over it, and a section of a gantt and a screen keep it in its place: there `titlePlace` changes nothing. The tab of a block of a sequence follows the corners of its frame. Each zone can also have its own fields and its `class`, and a [`motion`](scenes.md#your-own-animations) of the file that repeats: `zone z "Zone" [motion: beat]`. It moves, turns, grows, shines, and changes its inside and its border. What it holds stays in its place, but the controls of a screen go with it.

## The outline and the light of a piece

| Field | Values |
|---|---|
| `figure` | another outline: `rect`, `pill`, `ellipse`, `cut`, `hexagon`, `slant`, `tag`, `ticket` or `diamond`. The piece is still what it was |
| `glow`, `glowColor` | light around it, from 0 to 40 pixels; without a colour, the one of its border |
| `scale`, `rotate` | its size when it is drawn, from 0.25 to 4 times, and its turn in degrees |
| `shiftX`, `shiftY` | how far it goes to the right and down, from -4000 to 4000 pixels |
| `subColor`, `iconColor`, `iconFill` | the small texts, the icon, and what is behind the icon |

## Lines and their labels

| Field | Values |
|---|---|
| `corner` | how round the corners of the line are: 0 to 64 pixels |
| `glow`, `glowColor` | light around the line |
| `labelFill`, `labelStroke` | the inside and the border of the label |
| `labelColor`, `labelFont`, `labelSize` | the text of the label |

With `format 5`, the `open` head is short, with round strokes a little wider than its line. This is for connections, free arrows and the messages of a sequence.

## The pieces of each type

In the types without boxes, `style node` is for the pieces and `style edge` for the lines. A piece can also have its own fields:

```oak
sequence format 5

style page [fill: "#f7f1e3", pattern: lines, patternColor: "#c9b99055", patternSize: 28, font: hand, textColor: "#3a3126", pad: 30]
style node [fill: "#fffaf0", stroke: "#7a6a4f", line: dashed, figure: ticket]
style edge [color: "#a14a2a", labelFill: "#fff3d6"]

participant web "Web"
participant api "Orders" [figure: hexagon, fill: "#fde2c4"]
web -> api : new order
api -> web : saved
```

![A sequence on paper with lines: a dashed ticket for the web, an orange hexagon for the orders, and brown arrows](../images/en/full-look-sequence.svg)

| Type | `style node` | `style edge` | `style zone` |
|---|---|---|---|
| flow, architecture, state, er, class | boxes, tables and classes | connections and relations | zones, lanes, namespaces and states with others inside |
| sequence | participants, notes and dividers | messages | blocks and their branches |
| gantt | tasks, milestones and markers | no | sections |
| mindmap | ideas | no | no |
| gitgraph | commits, branches and merges | no | no |
| chart | series and points | no | no |
| wireframe | the controls | no | screens |
| sankey | nodes | flows | no |
| topic | events and groups | no | no |

## Limits and traps

- `shiftX`, `shiftY`, `scale` and `rotate` move the piece after the drawing is laid out. Its connections follow it, but the other boxes do not make room for it. To give a box a place of its own, write [`@ x,y`](layout.md#fixed-positions).
- A page with its own `fill` is the same with the light theme and with the dark one.
- `motion` goes also in the pieces of the types without boxes, `commit "v1" [motion: beat]`, and in zones. It does not go in messages or flows. The lines do not follow a piece while it moves.
- Without `format 5`, `style page` and `style zone` are an error that says what to write.

Next: [Looks to copy](looks.md), or all the [style fields](style-fields.md).
