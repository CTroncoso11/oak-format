# Styles and colours

A diagram looks good without any style. Use styles to say something, not to decorate. If you want a finished look to copy, go to [Looks to copy](looks.md).

- [Where to write a look](#where-to-write-a-look)
- [Status](#status)
- [Colours of a piece](#colours-of-a-piece)
- [Colours for light and dark](#colours-for-light-and-dark)
- [Text of a piece](#text-of-a-piece)
- [Shadow and turn](#shadow-and-turn)
- [Connections](#connections)
- [Zones](#zones)
- [Your own colours and styles](#your-own-colours-and-styles)
- [Several styles, and styles based on others](#several-styles-and-styles-based-on-others)
- [Corners, borders and gradients](#corners-borders-and-gradients)
- [Your own shadow](#your-own-shadow)
- [Thick lines, dashes and heads](#thick-lines-dashes-and-heads)
- [Blur and glow](#blur-and-glow)
- [A palette with two tones](#a-palette-with-two-tones)
- [Who takes what](#who-takes-what)
- [Theme and background](#theme-and-background)

## Where to write a look

The same orange border can be written in five places. Take the first one that is enough:

| I want | I write | It needs |
|---|---|---|
| to say what state a thing is in | [`status`](#status), or the `kind` of a [connection](#connections) | nothing |
| to change one piece | the field in the piece: `[stroke: red]` | nothing |
| the same look in many pieces | [`style .critical […]`](#your-own-colours-and-styles) and `[class: critical]` | `format 2` |
| the same technology, size and look in many boxes | a [`template`](format4.md#templates) and `[as: service]` | `format 4` |
| the same look in many files | a [package](packages.md) | `format 4` |

## Status

```oak
flow right
a "Works today" [status: exist]
b "To decide" [status: open]
c "Planned" [status: prop]
d "Dangerous" [status: risk]
a -> b
b -> c [prop]
c -> d [risk]
```

![Four boxes, one for each status, with the planned one in dashed amber and the dangerous one in red](../images/en/styles-status.svg)

`status` is the first thing to try. It has a meaning, so the reader understands it without a legend.

| Value | Look | Use it for |
|---|---|---|
| `exist` | a label | what already works |
| `open` | a label | what is not decided |
| `prop` | amber, dashed | what you propose |
| `risk` | red | what can go wrong |

## Colours of a piece

```oak
flow right
a "Light" [fill: "#e0f2fe", stroke: "#2f6db5"]
b "Dark" [fill: "#0b4f59"]
c "Only the border" [stroke: "#b23a48"]
a -> b
b -> c
```

![Three boxes with their own colours; the text on the dark one is white](../images/en/styles-colours.svg)

- `fill` is the inside and `stroke` is the border. Both take `#rrggbb`, or `#rgb` for short, with or without quotes. With [`format 2`](#your-own-colours-and-styles) they take names too.
- The text is dark or white by itself: the one that you can read on that `fill`.
- A `fill` and a `stroke` can let you see what is behind them. Read [Transparent colours](#transparent-colours).
- `z` is a whole number. If two pieces overlap, the higher one is in front. The default is 0.

They work in the pieces of flow, architecture and state, in the tables of er and in the classes of class. In a table and in a class, `fill` colours only the top part, with the name.

### Transparent colours

Two more digits at the end of a colour say how much it covers: `00` is nothing and `ff` is all. `#rrggbbaa` is the long form and `#rgba` is the short one: `"#2f6db580"` is a blue that covers half.

- Only the inside and the border take it: `fill`, `fillTo` and `stroke`. They take it in an element, in a [style](#your-own-colours-and-styles), in a `set` and, without `fillTo`, in the frames of [your own animations](scenes.md#your-own-animations).
- The text, the connections, the free shapes, the packets and the shadows take only solid colours. With transparency they give a [problem](limits.md#common-errors). A name of a transparent colour is drawn solid there, with a notice.
- The text of a transparent box is dark or white by the colour that you see: the one of the box over the paper of the theme. If the box is over something else, such as a dark zone, write `textColor`.
- `opacity` is another thing: it makes all the piece pale, with its text. The two can go together.

## Colours for light and dark

One text can be drawn on a light page and on a dark one. Here is the same diagram on both:

```oak
architecture right format 2
web "Web" [tech: react]
edge "Only the border" [stroke: "#1f8a80", stereotype: "good: it follows the page"]
both "Inside and border" [fill: "#e4f1ef", stroke: "#1f8a80", stereotype: "good: it chooses its text"]
text "Only the text" [textColor: "#1c4a29", stereotype: "bad: lost on a dark page"]
web -> edge
edge -> both : middle tone [color: "#c65a1e", weight: 2.4]
edge -> text : dark tone [color: "#16324f", weight: 2.4]
```

![On a light page the four boxes and the three arrows can be read](../images/en/styles-on-light.svg)

```oak theme=dark
architecture right format 2
web "Web" [tech: react]
edge "Only the border" [stroke: "#1f8a80", stereotype: "good: it follows the page"]
both "Inside and border" [fill: "#e4f1ef", stroke: "#1f8a80", stereotype: "good: it chooses its text"]
text "Only the text" [textColor: "#1c4a29", stereotype: "bad: lost on a dark page"]
web -> edge
edge -> both : middle tone [color: "#c65a1e", weight: 2.4]
edge -> text : dark tone [color: "#16324f", weight: 2.4]
```

![On a dark page the box that only has a dark green text and the dark blue arrow are almost lost](../images/en/styles-on-dark.svg)

Four rules are enough:

1. **What you do not write follows the page.** A box without `fill` is white on a light page and dark on a dark one, and its text changes with it.
2. **Write `fill` and `stroke` together**, and no `textColor`. The box is then the same on both pages, and it chooses a text that you can read.
3. **Write `textColor` only with a `fill`.** Without one, the box changes with the page and your text does not.
4. **For borders and arrows, use a middle tone.** A dark one is lost on a dark page, and a pale one is lost on a white one.

These middle tones can be seen on both. The number is the contrast with the page: 3 is enough for a line, and 4.5 for a small text.

| Colour | On a light page | On a dark page |
|---|---|---|
| `#3b78c9` blue | 4.5 | 4.2 |
| `#1f8a80` green blue | 4.2 | 4.4 |
| `#3f8f3a` green | 4.0 | 4.6 |
| `#a87200` amber | 4.1 | 4.5 |
| `#c65a1e` orange | 4.3 | 4.3 |
| `#c9485a` red | 4.6 | 4.1 |
| `#8a63c9` purple | 4.5 | 4.2 |
| `#6b7785` grey | 4.6 | 4.1 |

And these are the six names of the palette. In a piece and in a connection they are the same on both pages:

| Name | Colour | On a light page | On a dark page |
|---|---|---|---|
| `teal` | `#0b4f59` | 9.2 | 2.0, hard to see as a line |
| `green` | `#3e8a2c` | 4.3 | 4.3 |
| `amber` | `#b07d00` | 3.6 | 5.1 |
| `red` | `#b23a48` | 5.8 | 3.2 |
| `gray` | `#576b6e` | 5.6 | 3.3 |
| `blue` | `#2f6db5` | 5.3 | 3.5 |

- In a [free shape](shapes-and-comments.md#free-shapes) the six names do change with the page, and a `"#rrggbb"` does not.
- For a box that is pale on a light page and dark on a dark one, make [a palette with two tones](#a-palette-with-two-tones).
- Do not say something only with a colour. Many people do not tell red from green, and a paper print has no colours. Add a word, a dashed line or a thicker border, as in [status by colour](looks.md#status-by-colour).

## Text of a piece

```oak
flow right
a "Serif, big" [font: serif, fontSize: 20]
b "Mono, on the left" [font: mono, align: left, sub: "small line below"]
c "By hand, in red" [font: hand, textColor: red]
a -> b
b -> c
```

![Three boxes with different fonts, sizes and text colours](../images/en/styles-text.svg)

| Field | Values |
|---|---|
| `textColor` | `teal`, `green`, `amber`, `red`, `gray`, `blue` or `"#rrggbb"`. It wins over the white that a dark `fill` gives |
| `font` | `sans`, `serif`, `mono`, `hand` |
| `fontSize` | 8 to 48; the box grows with it |
| `align` | `left`, `center`, `right` |
| `valign` | `top`, `middle`, `bottom` |

## Shadow and turn

`shadow` lifts a piece from the page:

```oak
flow right
a "No field"
b "None" [shadow: none]
c "Soft" [shadow: soft]
d "Deep" [shadow: deep]
e "Hard" [shadow: hard]
a -> b
b -> c
c -> d
d -> e
```

![Five boxes: one without the field, one flat, one with a soft shadow, one with a deep shadow and one with a hard shadow](../images/en/styles-shadow.svg)

| `shadow` | Look |
|---|---|
| `none` | flat; it also takes away the very small shadow that most boxes have |
| `soft` | small |
| `deep` | large |
| `hard` | moved to one side, with a clean edge |

To choose its colour and its place, make [your own shadow](#your-own-shadow).

`rotate` turns a piece around its centre, with its text:

```oak
flow right
idea "First idea" [rotate: -8, shadow: hard]
plan "Plan"
ship "Ship it" [rotate: 8, shadow: deep]
idea -> plan
plan -> ship
```

![Three boxes; the first one leans to the left and the last one leans to the right](../images/en/styles-rotate.svg)

It is a number of degrees, from -360 to 360. A positive number turns the piece like the hands of a clock. The arrows still arrive at its border.

Not every element takes them:

| Element | `shadow` | `rotate` |
|---|---|---|
| a piece of flow, architecture or state | yes | yes |
| a table of er, a class of class | yes | yes |
| a [free shape](shapes-and-comments.md#free-shapes) | yes | yes |
| a state with other states inside | yes | it is kept, but it is not drawn |
| a free arrow | an error | an error |
| a zone, a lane, a namespace, and the pieces of the other types | an error | an error |

- What you write wins over the theme. But the `print` theme draws no shadow at all.
- The shadow always falls to the same side, also when the piece is turned.
- `@ x,y` is the corner of the piece before the turn.
- You can write the shadow alone: `[deep]`. But write the key for `shadow: soft` in architecture and for `shadow: none` in a free shape, because other fields know those words too.

## Connections

```oak
flow right
a "Shop"
b "API"
c "Bank"
d "Mail"
e "Log"
a -> b : default
b -> c : curved [route: curved, color: blue]
b -> d : dashed and thick [line: dashed, weight: thick, color: "#7c3aed"]
d -> e : straight [route: straight, line: dotted, weight: thin]
```

![Four connections with different routes, lines, widths and colours](../images/en/styles-connections.svg)

First choose the `kind`. It gives a complete look:

```oak
architecture right
web "Web" [tech: react]
partner "Partner" [icon: sync, stereotype: "outside"]
manual "Manual" [icon: file, stereotype: "a document"]
api "Orders" [tech: nestjs]
db "Orders DB" [tech: postgres]
mail "Mail" [icon: mail, stereotype: "service"]
bank "Bank" [icon: payment, stereotype: "outside"]
ai "Advice" [tech: ai]
log "Report" [icon: analytics, stereotype: "at night"]
web -> api : sync [sync]
partner <-> api : both
manual -> api : plain [plain]
api -> db : flow
api -> mail : async [async]
api -> bank : risk [risk]
api -> ai : prop [prop]
api -> log : ret [ret]
```

![A service with arrows around it, one of each kind: full, with two points, without a point, red, amber with dashes and grey with dashes](../images/en/styles-kinds.svg)

| `kind` | Look | Use it for |
|---|---|---|
| `flow` (the default) | a full line | data in one way |
| `both`, or `<->` | two points | data in both ways |
| `ret` | grey, dashed | an answer or a dependency |
| `prop` | amber, dashed | something you propose |
| `risk` | red | a dangerous path |
| `sync` | a full point | a call that waits |
| `async` | an open point | a message that does not wait |
| `plain` | no point | a simple relation |
| `message` | dashed, a circle and an open point | a message between two lanes of [BPMN](types/flow.md) |
| `association` | dotted, no point | a note or a document of BPMN |

Then change only what you need:

| Field | Values |
|---|---|
| `route` | `ortho` (the default), `curved`, `straight` |
| `line` | `solid`, `dashed`, `dotted` |
| `weight` | `thin`, `normal`, `thick` |
| `color` | `teal`, `green`, `amber`, `red`, `gray`, `blue` or `"#rrggbb"` |
| `start`, `end` | [the two ends of the line](#the-ends-of-a-line) |
| `motion`, `speed` | the arrow [moves](animation.md#one-arrow-that-moves) |

You can write the words alone: `a -> b [curved, dashed, red]`.

These fields work in flow, architecture and state. `route`, `motion` and `speed` also work in the relations of er and class. For a width by number, your own dashes or a bigger head, see [thick lines, dashes and heads](#thick-lines-dashes-and-heads).

### The ends of a line

`start` is the end where the line leaves, and `end` is the one where it arrives.

```oak
flow right
a "start" [w: 90, h: 560, fill: "#ffffff00"]
b "end" [w: 90, h: 560, fill: "#ffffff00"]
a -> b : none [end: none]
a -> b : arrow [start: arrow, end: arrow]
a -> b : open [start: open, end: open]
a -> b : triangle [start: triangle, end: triangle]
a -> b : triangle-filled [start: triangle-filled, end: triangle-filled]
a -> b : diamond [start: diamond, end: diamond]
a -> b : diamond-filled [start: diamond-filled, end: diamond-filled]
a -> b : circle [start: circle, end: circle]
a -> b : circle-filled [start: circle-filled, end: circle-filled]
a -> b : cross [start: cross, end: cross]
a -> b : slash [start: slash, end: slash]
a -> b : cf-one [start: cf-one, end: cf-one]
a -> b : cf-zero-one [start: cf-zero-one, end: cf-zero-one]
a -> b : cf-many [start: cf-many, end: cf-many]
a -> b : cf-zero-many [start: cf-zero-many, end: cf-zero-many]
```

![Fifteen lines between two tall boxes, each one with its name and its shape at both ends](../images/en/styles-ends.svg)

- The four `cf-` are the marks of a table: exactly one, none or one, one or more, none or more. In [er](types/er.md) you write them with the arrow.
- `circle`, `circle-filled`, `cross` and `slash` go on the border itself, so a box covers half of them. The two boxes of this picture let you see behind them.

## Zones

A zone is the place where the pieces are. It has no colours of its own to write: you choose its `kind`, and the colours come with it.

```oak
architecture right
zone office "plain"
  user "Buyer" [icon: user, stereotype: "a person"]
zone cloud "gcp" [kind: gcp]
  api "Orders" [tech: gcp.cloudrun]
zone chile "country" [kind: country]
  tax "Tax office" [icon: cert, stereotype: "public"]
zone shop "store" [kind: store]
  till "Till 4" [icon: payment, stereotype: "at the door"]
zone partner "boundary" [kind: boundary]
  ship "Delivery" [icon: scale, stereotype: "outside"]
user -> api
api -> tax
api -> till
api -> ship
```

![Five zones, one of each kind: one without colour, an orange one, a sand one, a green one and one with a dashed grey border](../images/en/styles-zones.svg)

- `fill`, `stroke`, `class` and the other fields of this page are an error in a zone, in a lane and in a namespace. To give an area a colour of yours, put a [free shape](shapes-and-comments.md#free-shapes) behind it, or [a box with `z: -1`](looks.md#glass).
- The colours of a zone change with the theme, so its title can always be read.
- A zone of architecture takes `kind` and `note`, a small text below its title. All the kinds are in [Architecture](types/architecture.md#zones).
- In a scene, a zone can take `opacity` with [`set`](scenes.md#the-actions-of-a-step), to make a part of the diagram pale.

## Your own colours and styles

Write [`format 2`](language.md#format-2) at the end of the first line. Then you can give a name to a colour and to a look, and use them in many pieces. You change the look in one place.

```oak
architecture right format 2

color brand "#c33c00"

style node [shadow: soft]
style .critical [fill: "#fff1e8", stroke: brand, weight: 2.4]
style .money [color: brand, weight: 4]
style .old [line: dashed, opacity: 0.45]

shop "Shop" [tech: react]
checkout "Checkout" [tech: nestjs, class: critical]
payments "Payments" [tech: nestjs, class: critical, fill: "#ffffff"]
reports "Reports" [tech: java, class: old]

shop -> checkout : pays [class: money]
checkout -> payments : charge [class: money]
checkout -> reports : nightly copy [class: old]
```

![Two boxes with an orange border joined by thick orange arrows, and an old box, pale and with a dashed border](../images/en/styles-named.svg)

| Line | What it does |
|---|---|
| `color brand "#c33c00"` | gives a name to a colour, `#rrggbb` or `#rgb`. With [transparency](#transparent-colours), `#rrggbbaa` or `#rgba` |
| `style .critical […]` | a style with a name; you use it with `[class: critical]`, without the dot |
| `style node […]` | the look of all the pieces: also the tables of er and the classes of class |
| `style edge […]` | the look of all the connections |
| `style shape […]` | the look of all the [free shapes](shapes-and-comments.md#free-shapes) |

- A name starts with a small letter. It has only small letters without accents, numbers and `-`, up to 40 characters.
- `fill`, `fillTo`, `stroke`, `color`, `textColor` and `shadowColor` take your names and the palette: `teal`, `green`, `amber`, `red`, `gray`, `blue`. Only a [package](#a-palette-with-two-tones) changes the palette.
- An element can have several styles: `[class: [critical, old]]`. More in [the next section](#several-styles-and-styles-based-on-others).
- These lines go without indentation, before or after the pieces that use them.

**Who wins**, from the weakest to the strongest: the theme, the `kind` and the `status`; then `style node`, `style edge` or `style shape`; then the styles of `class`, in the order of their lines in the file; then the fields of its [template](format4.md#templates); then what the element says itself. In the example, `payments` is white although its style is not.

**What goes in a style.** All the fields of the table [who takes what](#who-takes-what). Each element takes only what it knows, so one style can dress a box and an arrow. `rotate`, `z`, positions, sizes, icons and texts do not go in a style.

- Without `format 2` nothing changes: a box can still have the name `color` or `style`.
- In gantt, sequence, mindmap, gitgraph, chart and wireframe, styles work only on the free shapes.
- A name that does not exist does not stop the drawing. `render` tells you in [`warnings`](api.md#render), and `validate` gives it as a [problem](limits.md#common-errors) with its line.
- Several [pages](pages.md#styles-for-all-the-pages) can share their styles.

`format 2` also opens the looks of the next three sections. Write them in a style or in one element.

## Several styles, and styles based on others

There are two ways to build a look from smaller ones.

**Several in one piece** (`format 2`). Each style says one thing, and a piece joins the ones that it needs:

```oak
architecture right format 2

style .team-a [fill: "#e8f1fc", stroke: "#3b78c9"]
style .team-b [fill: "#efe7fb", stroke: "#8a63c9"]
style .big [weight: 4, radius: 16]
style .late [stroke: "#c9485a", line: dashed]

web "Web" [tech: react, class: team-a]
api "Orders" [tech: nestjs, class: [team-a, big]]
mail "Mail" [icon: mail, stereotype: "team B, late", class: [team-b, late]]
bank "Payments" [tech: go, class: [late, big, team-b]]

web -> api
api -> mail
api -> bank
```

![A blue box, a blue box with a thick border, a purple box with a red dashed border, and one with the three looks together](../images/en/styles-several.svg)

If two of them give the same field, the one that is **lower in the file** wins. The order inside `class` does not count: `[late, big, team-b]` and `[team-b, big, late]` are the same. So put the general styles first and the special ones last.

**One based on another** (`format 4`). A style takes all that the other one says, and changes only what it writes:

```oak
architecture right format 4

style .card [radius: 12, weight: 1.6, shadow: soft]
style .service [class: card, fill: "#e8f1fc", stroke: "#3b78c9"]
style .main [class: service, weight: 3]
style .alert [class: main, fill: "#fbe0e3", stroke: "#c9485a"]

catalog "Catalogue" [tech: go, class: service]
orders "Orders" [tech: nestjs, class: main]
bank "Payments" [tech: java, class: alert]

catalog -> orders -> bank
```

![Three boxes with the same round corners and shadow: a blue one, a blue one with a thick border and a red one with the same thick border](../images/en/styles-based.svg)

Change `radius` in `.card` and the three boxes change. The limit is four levels, like the ones here. One more is an error, and so is a circle:

```oak invalid
architecture right format 4
style .card [radius: 12]
style .service [class: card]
style .main [class: service]
style .alert [class: main]
style .worst [class: alert]
style .day [class: night]
style .night [class: day]
api "API" [class: worst]
db "DB" [class: day]
api -> db
```

```text
6:22 a style takes up to 4 levels: .worst -> .alert -> .main -> .service -> .card
7:20 the styles form a cycle: .day -> .night -> .day
```

- A style can be based on several: `[class: [card, blue]]`.
- `style node`, `style edge` and `style shape` cannot be based on another one, and nothing can be based on them.
- `[class: critcal]`, with a letter missing, does not stop the drawing. The [notice](api.md#render) says which name you wanted.

## Corners, borders and gradients

```oak
flow right format 2
a "Round" [radius: 20]
b "Your own border" [stroke: red, weight: 3, dash: [10, 4]]
c "Two colours" [fill: "#fff1e8", fillTo: "#ffb787"]
d "From left to right" [fill: "#e0f2fe", fillTo: "#8dbcf0", fillAngle: 0]
e "Pale" [opacity: 0.4]
a -> b
b -> c
c -> d
d -> e
```

![Five boxes: one with round corners, one with a thick dashed red border, one that goes from pale orange to orange, one that goes from pale blue to blue, and a pale one](../images/en/styles-corners.svg)

| Field | Values |
|---|---|
| `radius` | how round the corners are: 0 to 64 pixels |
| `line` | the border: `solid`, `dashed`, `dotted` |
| `dash` | your own dashes, `[line, gap]`: 2 to 6 numbers, from 0.5 to 64 pixels |
| `weight` | the width of the border: `thin`, `normal`, `thick` or a number from 0.5 to 24 pixels |
| `fillTo` | the second colour of the inside. The first one is `fill` or, without it, the usual colour of the piece |
| `fillAngle` | where the second colour is: `0` to the right, `90` below (the default), up to 360 |
| `opacity` | 0 to 1: with `0` you do not see the piece |

- `radius` works only on boxes. A decision, a note, a `box3d`, a `start` and an `end` keep their form.
- If an element has `line` and `dash`, `dash` wins. But the `line` of an element wins over the `dash` of its style.
- Over two colours, the text is dark or white by the average of both. If you cannot read it, write `textColor`.

## Your own shadow

```oak
flow right format 2
a "Below" [shadowColor: blue, shadowY: 12, shadowBlur: 20, shadowOpacity: 0.5]
b "To one side" [shadow: hard, shadowColor: amber, shadowX: 10, shadowY: 10]
c "All around" [shadowColor: green, shadowX: 0, shadowY: 0, shadowBlur: 28, shadowOpacity: 0.7]
a -> b
b -> c
```

![Three boxes: one with a soft blue shadow below, one with a hard amber shadow to one side, and one with a green light all around](../images/en/styles-own-shadow.svg)

| Field | What it says | Values |
|---|---|---|
| `shadowColor` | its colour | a colour |
| `shadowX` | how far it moves to the right; a negative number, to the left | -64 to 64 pixels |
| `shadowY` | how far it moves down; a negative number, up | -64 to 64 pixels |
| `shadowBlur` | how soft its edge is; `0` is a clean edge | 0 to 64 pixels |
| `shadowOpacity` | how strong it is | 0 to 1 |

What you do not write comes from the `shadow` of the piece. Without `shadow`, it comes from `soft`:

| `shadow` | `shadowX` | `shadowY` | `shadowBlur` | `shadowOpacity` |
|---|---|---|---|---|
| `soft` | 0 | 2 | 6 | 0.22 |
| `deep` | 0 | 8 | 18 | 0.34 |
| `hard` | 5 | 5 | 0 | 0.85 |

- With the `dark` theme, `soft` and `deep` are stronger: 0.6.
- `shadow: none` wins: there is no shadow, also with a `shadowColor`.

## Thick lines, dashes and heads

```oak
flow right format 2
a "Shop"
b "Orders"
c "Bank"
d "Mail"
a -> b : a number [weight: 6]
b -> c : your own dashes [weight: 3, dash: [2, 8], color: blue]
c -> d : a big head [headSize: 2.5]
```

![Three arrows: a very thick one, a blue one made of points, and a thin one with a big head](../images/en/styles-lines.svg)

| Field | Values |
|---|---|
| `weight` | also a number, from 0.5 to 24 pixels. The head grows with it, and the label stays beside the line |
| `dash` | your own dashes, `[line, gap]`: 2 to 6 numbers, from 0.5 to 64 pixels |
| `headSize` | how many times bigger the head is: 0.5 to 4 |
| `opacity` | 0 to 1 |
| `travel` | `forward`, `back`, `both`: the way of an [arrow that moves](animation.md#one-arrow-that-moves) with `dashes`, `dot` or `carry` |
| `carry`, `every` | a [packet that always passes](scenes.md#packets) through the connection, and the time between two of them |

The names of `weight` in pixels:

| `weight` | A connection | The border of a piece | A free shape |
|---|---|---|---|
| `thin` | 1 | 1 | 1 |
| `normal` | 1.4 | 1.25 | 1.5 |
| `thick` | 2.4 | 2.4 | 2.5 |

## Blur and glow

`blur` puts a piece out of focus and `glow` puts light around it, in the colour of its border. They are only for things that move: you write them in a `set`, in a [`motion`](scenes.md#your-own-animations) or in a [`transition`](transitions.md), and they need `format 4`.

```oak animated
architecture right format 4

style .main [fill: "#fff1e8", stroke: "#c65a1e", radius: 12]

web "Web" [tech: react]
api "Orders" [tech: nestjs, class: main]
db "Orders DB" [tech: postgres]
web -> api -> db

animate scene
  step : "Everything in focus" hold 1s
  step : "Look at the service" hold 3s
    set api [glow: 16, scale: 1.06, over: 500ms]
    set web [blur: 3, opacity: 0.6, over: 500ms]
    set db [blur: 3, opacity: 0.6, over: 500ms]
```

![The box in the middle grows a little and gets an orange light around it, while the other two go out of focus](../images/en/styles-focus.svg)

| Field | Values |
|---|---|
| `blur` | 0 to 12 pixels |
| `glow` | 0 to 24 pixels |

- In `style` and in a piece they are an error. For a light that is always there, use [your own shadow](#your-own-shadow) with `shadowX: 0` and `shadowY: 0`.
- They work in the pieces and in the free shapes, and not in the connections. Up to 20 pieces can blur or glow at the same time.

## A palette with two tones

Inside a [package](packages.md) you can say what each name of the palette is on a light page and on a dark one. It needs `format 4`. Then `fill: teal` is pale by day and dark by night, and the text changes too:

```oak
architecture right format 4

package acme/tones 1 [title: "Acme tones"]
  palette teal "#d7eef2" "#0e3b45"
  palette amber "#f9ecd0" "#4a3500"
  palette gray "#f3f2f0" "#24211d"
  color line "#1f8a80"
  style node [fill: gray, stroke: line, radius: 10]
  style .data [fill: teal]
  style .money [fill: amber, stroke: "#a87200"]
  style edge [color: line, weight: 2]

web "Web" [tech: react]
api "Orders" [tech: nestjs, class: data]
bank "Payments" [icon: payment, stereotype: "with cards", class: money]
web -> api -> bank
```

![A grey, a pale teal and a pale amber box with dark text](../images/en/styles-palette-light.svg)

```oak theme=dark
architecture right format 4

package acme/tones 1 [title: "Acme tones"]
  palette teal "#d7eef2" "#0e3b45"
  palette amber "#f9ecd0" "#4a3500"
  palette gray "#f3f2f0" "#24211d"
  color line "#1f8a80"
  style node [fill: gray, stroke: line, radius: 10]
  style .data [fill: teal]
  style .money [fill: amber, stroke: "#a87200"]
  style edge [color: line, weight: 2]

web "Web" [tech: react]
api "Orders" [tech: nestjs, class: data]
bank "Payments" [icon: payment, stereotype: "with cards", class: money]
web -> api -> bank
```

![The same three boxes on a dark page: dark grey, dark teal and dark amber, with white text](../images/en/styles-palette-dark.svg)

`palette name "#light" "#dark"`. The name is one of the six: `teal`, `green`, `amber`, `red`, `gray`, `blue`. The two colours are solid.

- The name changes everywhere in the file, also in the lines. A pale tone is good for the inside of a box and bad for an arrow, so give the lines a `color` with a middle tone, as here.
- If the text of a tone has a contrast below 4.5, there is a notice with the number.
- `palette` goes only inside a `package`. Outside, that line is read as a box with the name `palette`.
- A `color` has one tone only. It is the same on both pages.

## Who takes what

Here, “a piece” is a piece of flow, architecture or state, a table of er or a class of class.

| Field | A piece | A connection | A relation of er or class | A [free shape](shapes-and-comments.md#free-shapes) | A free arrow |
|---|---|---|---|---|---|
| `fill` | a colour | no | no | `true` or `false` | no |
| `fillTo`, `fillAngle`, `stroke` | yes | no | no | no | no |
| `radius` | yes | no | no | yes | no |
| `color` | no | yes | yes | yes | yes |
| `textColor`, `font`, `fontSize` | yes | no | no | yes | yes |
| `align`, `valign` | yes | no | no | yes | no |
| `shadow` and the fields of [your own shadow](#your-own-shadow) | yes | no | no | yes | no |
| `line`, `dash` | yes | yes | no | yes | yes |
| `weight`, `opacity` | yes | yes | yes | yes | yes |
| `start`, `end` | no | yes | no | no | yes |
| `headSize` | no | yes | yes | no | yes |
| `route`, `speed`, `travel` | no | yes | yes | no | yes |
| `motion` | `none` or an [animation](scenes.md#your-own-animations) of your own | yes | yes | the same as a piece | yes |
| `carry`, `every` | no | yes | yes | no | no |

- In er and class, the line and its ends say the kind of the relation. So `line`, `dash`, `start` and `end` are an error in a relation and in `style edge`. If they come from a `class`, they do nothing.
- In a free shape, `fill` only turns the inside on or off. The colour goes in `color`. In the shape and in `style shape` you can also write `fill` alone, `on` or `off`. In a style with a name write `true` or `false`: there, `on` is the name of a colour.
- In a style with a name, a field that an element does not take does nothing. In `style node`, `style edge` and `style shape` it is an error.
- `status`, `z`, `rotate`, the sizes and the icons are written in each piece. A [template](format4.md#templates) can carry them, and a style cannot.
- Zones, lanes and namespaces take [none of these fields](#zones).

## Theme and background

The theme is not in the text. You choose it when you draw, so one text works on a light page and on a dark one:

```oak theme=dark
architecture right
web "Web" [tech: react]
api "API" [tech: nestjs]
db "Orders" [tech: postgres, box3d]
web -> api : REST
api -> db : SQL
```

![The same kind of diagram with the dark theme](../images/en/styles-dark.svg)

```ts
import { render } from 'oak-format';

const text = `flow right
a "Order"
b "Paid"
a -> b`;

const { svg } = await render(text, { theme: 'dark', background: 'solid' });
```

| `theme` | What changes |
|---|---|
| `light` | white paper and dark text; the default |
| `dark` | dark paper. What has no colour of its own changes; [your colours](#colours-for-light-and-dark) stay |
| `print` | only greys, thin lines and no shadow, for a black and white printer |

`background` is `solid` or `transparent`.

A diagram in your page is solid, so it can be read on any colour. An SVG or a canvas with the light theme is transparent: on a dark page its dark letters cannot be read, so write `theme: 'dark'` or `background: 'solid'`. See the [API](api.md#options).
