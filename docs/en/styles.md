# Styles and colours

A diagram looks good without any style. Use styles to say something, not to decorate.

This page has what you need every day. All the fields, with their values and limits, are in [Style fields](style-fields.md). To change the background, the zones, the outlines and the pieces of any type, read [The full look](full-look.md). If you want a finished look to copy, go to [Looks to copy](looks.md).

- [Where to write a look](#where-to-write-a-look)
- [Status](#status)
- [Colours of a piece](#colours-of-a-piece)
- [Colours for light and dark](#colours-for-light-and-dark)
- [Your own colours and styles](#your-own-colours-and-styles)
- [Several styles, and styles based on others](#several-styles-and-styles-based-on-others)
- [Text of a piece](#text-of-a-piece)
- [Corners, borders and gradients](#corners-borders-and-gradients)
- [Shadow and turn](#shadow-and-turn)
- [Connections](#connections)
- [Theme and background](#theme-and-background)
- [Rules for colour and style](#rules-for-colour-and-style)

## Where to write a look

The same orange border can be written in five places. Take the first one that is enough:

| I want | I write | It needs |
|---|---|---|
| to say what state a thing is in | [`status`](#status), or the `kind` of a [connection](#connections) | nothing |
| to change one piece | the field in the piece: `[stroke: red]` | nothing |
| the same look in many pieces | [`style .critical […]`](#your-own-colours-and-styles) and `[class: critical]` | `format 2` or higher |
| the same technology, size and look in many boxes | a [`template`](format4.md#templates) and `[as: service]` | `format 4` |
| the same look in many files | a [package](packages.md) | `format 4` |

## Status

```oak
flow right format 4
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
flow right format 4
a "Light" [fill: "#e0f2fe", stroke: "#2f6db5"]
b "Dark" [fill: "#0b4f59"]
c "Only the border" [stroke: "#b23a48"]
a -> b
b -> c
```

![Three boxes with their own colours; the text on the dark one is white](../images/en/styles-colours.svg)

- `fill` is the inside and `stroke` is the border. Both take `#rrggbb`, or `#rgb` for short, with or without quotes. With [`format 2`](#your-own-colours-and-styles) or higher they take names too.
- The text is dark or white by itself: the one that you can read on that `fill`.
- With two more digits, `#rrggbbaa`, a colour lets you see what is behind it. Read [Transparent colours](style-fields.md#transparent-colours).
- `z` is a whole number. If two pieces overlap, the higher one is in front. The default is 0.

They work in the pieces of flow, architecture and state, in the tables of er and in the classes of class. In a table and in a class, `fill` colours only the top part, with the name.

## Colours for light and dark

One text can be drawn on a light page and on a dark one. Here is the same diagram on both:

```oak
architecture right format 4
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
architecture right format 4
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
- For a box that is pale on a light page and dark on a dark one, make [a palette with two tones](style-fields.md#a-palette-with-two-tones).

## Your own colours and styles

With [`format 2`](language.md#format-2) or higher, you can give a name to a colour and to a look, and use them in many pieces. You change the look in one place.

```oak
architecture right format 4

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
| `color brand "#c33c00"` | gives a name to a colour, `#rrggbb` or `#rgb`. With [transparency](style-fields.md#transparent-colours), `#rrggbbaa` or `#rgba` |
| `style .critical […]` | a style with a name; you use it with `[class: critical]`, without the dot |
| `style node […]` | the look of all the pieces: also the tables of er and the classes of class |
| `style edge […]` | the look of all the connections |
| `style shape […]` | the look of all the [free shapes](shapes-and-comments.md#free-shapes) |

- A name starts with a small letter. It has only small letters without accents, numbers and `-`, up to 40 characters.
- `fill`, `fillTo`, `stroke`, `color`, `textColor` and `shadowColor` take your names and the palette: `teal`, `green`, `amber`, `red`, `gray`, `blue`. Only a [package](style-fields.md#a-palette-with-two-tones) changes the palette.
- These lines go without indentation, before or after the pieces that use them.
- What a piece says itself wins over its styles: `payments` is white although its style is not. The whole order is in [who wins](style-fields.md#who-wins-and-what-goes-in-a-style).

## Several styles, and styles based on others

There are two ways to build a look from smaller ones.

**Several in one piece** (`format 2` or higher). Each style says one thing, and a piece joins the ones that it needs:

```oak
architecture right format 4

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

Change `radius` in `.card` and the three boxes change. The limit is four levels, like the ones here: one more is an error, and so is [a circle of styles](limits.md#common-errors).

- A style can be based on several: `[class: [card, blue]]`.
- `style node`, `style edge` and `style shape` cannot be based on another one, and nothing can be based on them.
- `[class: critcal]`, with a letter missing, does not stop the drawing. The [warning](api.md#render) says which name you wanted.

## Text of a piece

```oak
flow right format 4
a "Serif, big" [font: serif, fontSize: 20]
b "Mono, on the left" [font: mono, align: left, sub: "small line below"]
c "By hand, in red" [font: hand, textColor: red]
a -> b
b -> c
```

![Three boxes with different fonts, sizes and text colours](../images/en/styles-text.svg)

`font` is `sans`, `serif`, `mono` or `hand`. The box grows with `fontSize`. You also choose where the text goes: [the fields of the text](style-fields.md#text).

## Corners, borders and gradients

```oak
flow right format 4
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

Write them in a style or in one piece. Each value is in [corners and borders](style-fields.md#corners-and-borders).

## Shadow and turn

`shadow` lifts a piece from the page, and `rotate` turns it with its text:

```oak
flow right format 4
a "No field"
b "None" [shadow: none]
c "Soft" [shadow: soft]
d "Deep" [shadow: deep]
e "Hard" [shadow: hard]
f "Turned" [shadow: hard, rotate: -8]
a -> b
b -> c
c -> d
d -> e
e -> f
```

![Six boxes: one without the field, one flat, one with a soft shadow, one with a deep shadow, one with a hard shadow and one that leans to the left](../images/en/styles-shadow.svg)

| `shadow` | Look |
|---|---|
| `none` | flat; it also takes away the very small shadow that most boxes have |
| `soft` | small |
| `deep` | large |
| `hard` | moved to one side, with a clean edge |

- To choose the colour and the place of the shadow, make [your own shadow](style-fields.md#your-own-shadow). With `shadowX: 0` and `shadowY: 0` it is a light around the box.
- `rotate` is in degrees, from -360 to 360, and the arrows still arrive at the border. [Which pieces take them](style-fields.md#shadow-and-turn).

## Connections

First choose the `kind`. It gives a complete look:

```oak
architecture right format 4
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

Then change only what you need: `a -> b [curved, dashed, red]`. The fields are `route`, `line`, `weight` and `color`, and the two [ends of the line](style-fields.md#the-ends-of-a-line). See them drawn in [lines](style-fields.md#lines).

## Theme and background

The theme is not in the text. You choose it when you draw, so one text works on a light page and on [a dark one](#colours-for-light-and-dark):

```ts
import { render } from 'oak-format';

const text = `flow right format 4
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

`background` is `solid` or `transparent`. To write the background in the text, with its colours and its pattern, use [`style page`](full-look.md#the-page).

A diagram in your page is solid, so it can be read on any colour. An SVG or a canvas with the light theme is transparent: on a dark page its dark letters cannot be read, so write `theme: 'dark'` or `background: 'solid'`. See the [API](api.md#options).

## Rules for colour and style

- **One strong colour**, for what matters. The rest stays quiet: grey borders and white boxes.
- **A colour has one meaning** in the whole drawing. Green for “it works” is not also green for “team B”.
- **Never only a colour.** Many people do not tell red from green, and a paper print has no colours. Add a word, a dashed line or a thicker border, as in [status by colour](looks.md#status-by-colour).
- **A style says one thing**: `.late`, `.team-a`. Join two in a box, and do not write `.team-a-late`.
- **Look at it on both pages**, the light one and the dark one, before you share it.
