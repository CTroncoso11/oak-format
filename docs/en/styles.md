# Styles and colours

A diagram looks good without any style. Use styles to say something, not to decorate.

- [Status](#status)
- [Colours of a piece](#colours-of-a-piece)
- [Text of a piece](#text-of-a-piece)
- [Shadow and turn](#shadow-and-turn)
- [Connections](#connections)
- [Your own colours and styles](#your-own-colours-and-styles)
- [Corners, borders and gradients](#corners-borders-and-gradients)
- [Your own shadow](#your-own-shadow)
- [Thick lines, dashes and heads](#thick-lines-dashes-and-heads)
- [Who takes what](#who-takes-what)
- [Theme and background](#theme-and-background)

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
- On a dark `fill` the text becomes white by itself.
- A `fill` and a `stroke` can let you see what is behind them. Read [Transparent colours](#transparent-colours).
- `z` is a whole number. If two pieces overlap, the higher one is in front. The default is 0.

They work in the pieces of flow, architecture and state, in the tables of er and in the classes of class. In a table and in a class, `fill` colours only the top part, with the name.

### Transparent colours

Two more digits at the end of a colour say how much it covers: `00` is nothing and `ff` is all. `#rrggbbaa` is the long form and `#rgba` is the short one: `"#2f6db580"` is a blue that covers half.

- Only the inside and the border take it: `fill`, `fillTo` and `stroke`. They take it in an element, in a [style](#your-own-colours-and-styles), in a `set` and, without `fillTo`, in the frames of [your own animations](scenes.md#your-own-animations).
- The text, the connections, the free shapes, the packets and the shadows take only solid colours. With transparency they give a [problem](limits.md#common-errors). A name of a transparent colour is drawn solid there, with a notice.
- The text of a transparent box is dark or white by the colour that you see: the one of the box over the paper of the theme. If the box is over something else, such as a dark zone, write `textColor`.
- `opacity` is another thing: it makes all the piece pale, with its text. The two can go together.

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
architecture right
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
architecture right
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

Then change only what you need:

| Field | Values |
|---|---|
| `route` | `ortho` (the default), `curved`, `straight` |
| `line` | `solid`, `dashed`, `dotted` |
| `weight` | `thin`, `normal`, `thick` |
| `color` | `teal`, `green`, `amber`, `red`, `gray`, `blue` or `"#rrggbb"` |
| `start`, `end` | the end of the line: `none`, `arrow`, `open`, `triangle`, `diamond`, `circle`, `cross`, `slash`, and also `triangle-filled`, `diamond-filled` and `circle-filled` |
| `motion`, `speed` | the arrow [moves](animation.md#one-arrow-that-moves) |

You can write the words alone: `a -> b [curved, dashed, red]`.

These fields work in flow, architecture and state. `route`, `motion` and `speed` also work in the relations of er and class. For a width by number, your own dashes or a bigger head, see [thick lines, dashes and heads](#thick-lines-dashes-and-heads).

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
- `fill`, `fillTo`, `stroke`, `color`, `textColor` and `shadowColor` take your names and the palette: `teal`, `green`, `amber`, `red`, `gray`, `blue`. You cannot change the palette.
- An element can have several styles: `[class: [critical, old]]`.
- These lines go without indentation, before or after the pieces that use them.

**Who wins**, from the weakest to the strongest: the theme, the `kind` and the `status`; then `style node`, `style edge` or `style shape`; then the styles of `class`, in the order of their lines in the file; then what the element says itself. In the example, `payments` is white although its style is not.

**What goes in a style.** All the fields of the table [who takes what](#who-takes-what). Each element takes only what it knows, so one style can dress a box and an arrow. `rotate`, `z`, positions, sizes, icons and texts do not go in a style.

- Without `format 2` nothing changes: a box can still have the name `color` or `style`.
- In gantt, sequence, mindmap, gitgraph, chart and wireframe, styles work only on the free shapes.
- A name that does not exist does not stop the drawing. `render` tells you in [`warnings`](api.md#render), and `validate` gives it as a [problem](limits.md#common-errors) with its line.
- Several [pages](pages.md#styles-for-all-the-pages) can share their styles.

`format 2` also opens the looks of the next three sections. Write them in a style or in one element.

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
architecture right format 2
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
architecture right format 2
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
- Zones, lanes and namespaces take none of these fields.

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

`theme` is `light`, `dark` or `print` (greys, for paper). `background` is `solid` or `transparent`.

A diagram in your page is solid, so it can be read on any colour. An SVG or a canvas with the light theme is transparent: on a dark page its dark letters cannot be read, so write `theme: 'dark'` or `background: 'solid'`. See the [API](api.md#options).
