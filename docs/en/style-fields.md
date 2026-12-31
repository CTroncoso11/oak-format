# Style fields

All the fields of a look, with their values and limits, and the things that you need less often. To start, read [Styles and colours](styles.md).

- [Who takes what](#who-takes-what)
- [Who wins, and what goes in a style](#who-wins-and-what-goes-in-a-style)
- [Transparent colours](#transparent-colours)
- [Text](#text)
- [Corners and borders](#corners-and-borders)
- [Shadow and turn](#shadow-and-turn)
- [Your own shadow](#your-own-shadow)
- [Lines](#lines)
- [Thick lines, dashes and heads](#thick-lines-dashes-and-heads)
- [The ends of a line](#the-ends-of-a-line)
- [Zones](#zones)
- [Blur and glow](#blur-and-glow)
- [A palette with two tones](#a-palette-with-two-tones)

## Who takes what

The column “A piece” is for pieces of flow, architecture or state, tables of er and classes of class.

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
- In a style with a name, a field that a piece does not take does nothing. In `style node`, `style edge` and `style shape` it is an error.
- `status`, `z`, the sizes and the icons are written in each piece, and so is `rotate` before `format 5`. A [template](format4.md#templates) can carry them, and a style cannot.
- With `format 5`, zones and the pieces of the other types take a look too, and there are more fields: `figure`, `glow`, `labelFill`… They are in [The full look](full-look.md).

## Who wins, and what goes in a style

**Which value wins**, from the weakest to the strongest: the theme, the `kind` and the `status`; then `style node`, `style edge` or `style shape`; then the styles of `class`, in the order of their lines in the file; then the fields of its [template](format4.md#templates); then what the piece says itself.

**What goes in a style.** All the fields of the table [who takes what](#who-takes-what). Each piece takes only what it knows, so one style can dress a box and an arrow. `z`, positions, sizes, icons and texts do not go in a style. `rotate` goes in one with `format 5`.

- Without `format 2` nothing changes: a box can still have the name `color` or `style`.
- In gantt, sequence, mindmap, gitgraph, chart, wireframe, sankey and topic, styles work only on the free shapes, until [`format 5`](full-look.md#the-pieces-of-each-type).
- A name that does not exist does not stop the drawing. `render` tells you in [`warnings`](api.md#render), and `validate` gives it as a [problem](limits.md#common-errors) with its line.
- Several [pages](pages.md#styles-for-all-the-pages) can share their styles.

## Transparent colours

Two more digits at the end of a colour say how much it covers: `00` is nothing and `ff` is all. `#rrggbbaa` is the long form and `#rgba` is the short one: `"#2f6db580"` is a blue that covers half.

- Only the inside and the border take it: `fill`, `fillTo` and `stroke`, and in [`format 5`](full-look.md) also `titleFill`, `iconFill`, `labelFill`, `labelStroke`, `patternColor`, `aura`, `auraTo` and `surface`. They take it in a piece, in a [style](styles.md#your-own-colours-and-styles), in a `set` and, without `fillTo`, in the frames of [your own animations](scenes.md#your-own-animations).
- The text, the connections, the free shapes, the packets and the shadows take only solid colours. With transparency they give a [problem](limits.md#common-errors). A name of a transparent colour is drawn solid there, with a warning.
- The text of a transparent box is dark or white by the colour that you see: the one of the box over the paper of the theme. If the box is over something else, such as a dark zone, write `textColor`.
- `opacity` is another thing: it makes all the piece pale, with its text. The two can go together.

## Text

| Field | Values |
|---|---|
| `textColor` | `teal`, `green`, `amber`, `red`, `gray`, `blue` or `"#rrggbb"`. It wins over the white that a dark `fill` gives |
| `font` | `sans`, `serif`, `mono`, `hand` |
| `fontSize` | 8 to 48; the box grows with it |
| `align` | `left`, `center`, `right` |
| `valign` | `top`, `middle`, `bottom` |

## Corners and borders

They need `format 2` or higher. [See them drawn](styles.md#corners-borders-and-gradients).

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
- If a piece has `line` and `dash`, `dash` wins. But the `line` of a piece wins over the `dash` of its style.
- Over two colours, the text is dark or white by the average of both. If you cannot read it, write `textColor`.

## Shadow and turn

[See them drawn](styles.md#shadow-and-turn). Not every piece takes them:

| Piece | `shadow` | `rotate` |
|---|---|---|
| a piece of flow, architecture or state | yes | yes |
| a table of er, a class of class | yes | yes |
| a [free shape](shapes-and-comments.md#free-shapes) | yes | yes |
| a state with other states inside | yes | it is kept, but it is not drawn |
| a free arrow | an error | an error |
| a zone, a lane, a namespace, and the pieces of the other types | an error | an error |

- What you write wins over the theme. But the `print` theme draws no shadow at all.
- `rotate` is a number of degrees. A positive one turns the piece around its centre like the hands of a clock.
- The shadow always falls to the same side, also when the piece is turned.
- `@ x,y` is the corner of the piece before the turn.
- You can write the shadow alone: `[deep]`. But write the key for `shadow: soft` in architecture and for `shadow: none` in a free shape, because other fields know those words too.

## Your own shadow

It needs `format 2` or higher.

```oak
flow right format 4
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

## Lines

```oak
flow right format 4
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

| Field | Values |
|---|---|
| `route` | `ortho` (the default), `curved`, `straight` |
| `line` | `solid`, `dashed`, `dotted` |
| `weight` | `thin`, `normal`, `thick` |
| `color` | `teal`, `green`, `amber`, `red`, `gray`, `blue` or `"#rrggbb"` |
| `start`, `end` | [the two ends of the line](#the-ends-of-a-line) |
| `motion`, `speed` | the arrow [moves](animation.md#one-arrow-that-moves) |

You can write the words alone: `a -> b [curved, dashed, red]`.

These fields work in flow, architecture and state. `route`, `motion` and `speed` also work in the relations of er and class.

## Thick lines, dashes and heads

A number in `weight` and the fields of this table need `format 2` or higher.

```oak
flow right format 4
a "Shop"
b "Orders"
c "Bank"
d "Mail"
a -> b : a number [weight: 6]
b -> c : your own dashes [weight: 3, dash: [2, 8], color: blue]
c -> d : a big arrow head [headSize: 2.5]
```

![Three arrows: a very thick one, a blue one made of points, and a thin one with a big arrow head](../images/en/styles-lines.svg)

| Field | Values |
|---|---|
| `weight` | also a number, from 0.5 to 24 pixels. The arrow head grows with it, and the label stays beside the line |
| `dash` | your own dashes, `[line, gap]`: 2 to 6 numbers, from 0.5 to 64 pixels |
| `headSize` | how many times bigger the arrow head is: 0.5 to 4 |
| `opacity` | 0 to 1 |
| `travel` | `forward`, `back`, `both`: the way of an [arrow that moves](animation.md#one-arrow-that-moves) with `dashes`, `dot` or `carry` |
| `carry`, `every` | a [packet that always passes](scenes.md#packets) through the connection, and the time between two of them |

The names of `weight` in pixels:

| `weight` | A connection | The border of a piece | A free shape |
|---|---|---|---|
| `thin` | 1 | 1 | 1 |
| `normal` | 1.4 | 1.25 | 1.5 |
| `thick` | 2.4 | 2.4 | 2.5 |

## The ends of a line

`start` is the end where the line leaves, and `end` is the one where it arrives.

```oak
flow right format 4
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

A zone is the place where the pieces are. You choose its `kind`, and the colours come with it. With [`format 5`](full-look.md#zones) you can also write your own.

```oak
architecture right format 4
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

- Before `format 5`, `fill`, `stroke`, `class` and the other fields of this page are an error in a zone, in a lane and in a namespace. There, to give an area a colour of yours, put a [free shape](shapes-and-comments.md#free-shapes) behind it, or [a box with `z: -1`](looks.md#glass).
- The colours of a zone change with the theme, so its title can always be read.
- A zone of architecture takes `kind` and `note`, a small text below its title. All the kinds are in [Architecture](types/architecture.md#zones).
- In a scene, a zone can take `opacity`, `fill`, `stroke`, `weight` and what moves it with [`set`](scenes.md#the-actions-of-a-step), to make a part of the diagram pale or to point at it.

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

Inside a [package](packages.md) you can say what each name of the palette is on a light page and on a dark one. It needs `format 4`. Then `fill: teal` is pale by day and dark by night, and the text changes too. Here it is on a dark page:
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

![Three boxes on a dark page: dark grey, dark teal and dark amber, with white text](../images/en/styles-palette-dark.svg)

The same look on both pages is in [Put a look in a package](looks.md#put-a-look-in-a-package).

`palette name "#light" "#dark"`. The name is one of the six: `teal`, `green`, `amber`, `red`, `gray`, `blue`. The two colours are solid.

- The name changes everywhere in the file, also in the lines. A pale tone is good for the inside of a box and bad for an arrow, so give the lines a `color` with a middle tone, as here.
- If the text of a tone has a contrast below 4.5, there is a warning with the number.
- `palette` goes only inside a `package`. Outside, that line is read as a box with the name `palette`.
- A `color` has one tone only. It is the same on both pages.
