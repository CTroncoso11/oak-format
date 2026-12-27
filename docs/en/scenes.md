# Scenes

A scene tells what happens in your diagram. A packet travels, a box beats when it arrives, a border turns green. Everything is there from the start, and only what you write moves.

For all of this, write [`format 2`](language.md#format-2) at the end of the first line.

- [A first scene](#a-first-scene)
- [Packets](#packets)
- [Your own animations](#your-own-animations)
- [The actions of a step](#the-actions-of-a-step)
- [One after another, or together](#one-after-another-or-together)
- [Show and hide](#show-and-hide)
- [With each preset](#with-each-preset)
- [Without movement](#without-movement)
- [Who wins](#who-wins)
- [Names and limits](#names-and-limits)

## A first scene

```oak animated
architecture right format 2

packet order "Order" [color: amber]

motion beat 500ms
  at 50% [scale: 1.1]

shop "Shop" [tech: react]
api "API" [tech: nestjs]
db "Orders" [tech: postgres]
shop -> api
api -> db

animate scene
  step : "The order arrives"
    send order shop -> api
      play beat on api
  step : "We save it" hold 2s
    send order api -> db
      set db [stroke: green, weight: 3]
```

![An orange point travels from the shop to the API and the API beats; then it goes to the database, and its border turns green](../images/en/scenes.svg)

In your page a scene waits for its play button. To make it start at once, write `<pre class="oak" data-animated>`. In code it is `render(text, { animated: true })`. More in [Play it](animation.md#play-it).

First you say what you will use: a packet and an animation. Then each `step` has its **actions**, indented below it.

An action that is more indented waits for the one above it. So the API beats **when** the order arrives.

A step can have only a text: write `step : "Text"`. The rest of a step, and the line `animate`, are in [Animation](animation.md).

## Packets

A packet is what travels along a connection.

```oak animated
flow right format 2

packet visit [size: 10, trail]
packet order "Order" [shape: pill, color: amber, size: 20]
packet money "$" [color: green, size: 24]
packet parcel [icon: own:box, shape: square, color: "#a8703a", size: 28]

icon box "<svg viewBox='0 0 24 24'><path d='M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10' fill='none' stroke='currentColor' stroke-width='2'/></svg>"

shop "Shop"
web "Web"
bank "Bank"
mail "Mail"
home "Home"
shop -> web : trail [carry: visit, every: 600ms, travel: back]
shop -> bank : pill [carry: order]
shop -> mail : circle [carry: money, every: 2s, speed: slow]
shop -> home : square [carry: parcel]
```

![A shop with four arrows; in each one a packet passes again and again: points with a trail, ovals with the word Order, circles with a dollar sign and squares with a box](../images/en/scenes-packets.svg)

`packet name "Text" [attributes]`. The text and the attributes are optional: `packet visit` alone is a point.

| Attribute | Values | Without it |
|---|---|---|
| `shape` | `circle`, `square`, `diamond`, `hexagon`, `pill`, or `none` to see only the icon | `circle` |
| `color` | the palette, `"#rrggbb"` or [a colour of the file](styles.md#your-own-colours-and-styles) | the usual colour of the connections |
| `textColor` | the same, for the text | light or dark, the one that you can read |
| `size` | 6 to 64 pixels | 14 |
| `icon` | any [icon](icons.md), or one of yours | no icon |
| `trail` | the word alone: it leaves a trail | no trail |

In a `pill` the text goes inside, and the pill grows. In the other shapes a very short text goes inside, and a longer one goes above.

There are two ways to use a packet:

| I write | What it does |
|---|---|
| `send order shop -> api`, in a step | it travels once and disappears when it arrives |
| `[carry: order]`, in a connection | one passes every 1.2 seconds, without end |

**With `carry`** you can also write `every` (from `200ms` to `60s`), `speed` (`slow`, `normal`, `fast`) and `travel` (`forward`, `back`, `both`). It works in the connections of flow, architecture and state, and in the relations of er and class. It does not work in a free arrow, or together with `motion: dot`.

Here `speed` is for the packet: an [animation of your own](#your-own-animations) in the same connection keeps its time. Without `carry`, `speed` and an animation of your own do not go together.

`carry` does not need an `animate` block. But without one, the connections that have no packet run too. To see only the packets move, add the line `animate scene`.

The last packet has [an icon of its own](icons.md#your-own-icons): a line `icon box "<svg …>"`, and then `own:box`.

## Your own animations

```oak animated
architecture right format 2

motion breathe 2400ms
  at 50% [scale: 1.06]

motion shake 400ms
  at 25% [x: -6]
  at 75% [x: 6]

api "API" [tech: nestjs, motion: breathe]
db "Orders" [tech: postgres]
api -> db : SQL

animate scene
  step hold 2400ms
    play shake on db [times: 2]
```

![A box that grows and shrinks slowly all the time, and another one that shakes for a moment](../images/en/scenes-motion.svg)

`motion name time`, and below it one line for each point: `at 50% [what changes]`.

- The points go in order, from `0%` to `100%`. The engine draws what is between them.
- If you do not write `0%` or `100%`, the piece starts or ends as it is.
- `ease` in a point says how it gets there: `linear`, `in` (starts slowly), `out` (ends slowly), `smooth` (both, the default) or `back` (goes a little too far and comes back). For example, `at 50% [scale: 1.1, ease: out]`. Four numbers make your own curve, as in the `cubic-bezier` of CSS: `ease: [0.2, 0.9, 0.3, 1.2]`.
- An animation that never stops goes at the time that you write, and so does the `every` of a `carry`. If there are several different times, Oak can change them a little, almost always 2 % or less, so that all of them start together again. With steps, or with a total time in the line `animate`, they go a bit faster or slower, to fit a whole number of times in that round. A round is never shorter than the slowest of them.
- `none`, `dashes`, `dot` and `glow` are [names of Oak](animation.md#one-arrow-that-moves). Choose another one.

There are two ways to use it:

| I write | What it does |
|---|---|
| `[motion: breathe]`, in a piece, a connection, a free shape or a style | it repeats without end |
| `play shake on db`, in a step | it plays once, or as many `times` as you say |

What can change:

| Property | In | What it is |
|---|---|---|
| `scale` | pieces and free shapes | the size: `1` is the normal one, up to 4 |
| `rotate` | pieces and free shapes | degrees, added to the turn that it has |
| `x`, `y` | pieces and free shapes | pixels to the right and down |
| `radius` | pieces and free shapes | the round corners |
| `shadowColor`, `shadowX`, `shadowY`, `shadowBlur`, `shadowOpacity` | pieces and free shapes | the shadow |
| `fill`, `stroke`, `textColor` | pieces | the colours |
| `color` | connections, relations, arrows and free shapes | the colour |
| `opacity` | all of them | from `0`, which nobody sees, to `1` |
| `weight` | all of them | how thick the line is |

One animation can be for boxes and for arrows: each one takes only what it knows. Zones, lanes and namespaces take only `opacity`, and only from the actions of a step. The colours, the shadow, `weight` and `radius` take the same values as in [styles](styles.md#who-takes-what).

`scale`, `rotate`, `x` and `y` move only the piece. Its arrows stay where they are.

## The actions of a step

| Action | What it does |
|---|---|
| `send order shop -> api -> db` | the packet travels through these connections |
| `play beat on api` | plays an animation in a piece, or in a connection: `on shop -> api` |
| `set api [fill: green]` | changes the look of a piece or of a connection, and leaves it so until the round ends |
| `show api, shop -> api` | makes them appear |
| `hide api, shop -> api` | makes them disappear |

The options go in brackets at the end. In `set` they go with the look: `set api [fill: green, over: 1s]`.

| Option | In | What it says | Without it |
|---|---|---|---|
| `over` | all | how long it takes: the whole trip, one repetition or the change | `send` 900 ms for each connection, `play` the time of its animation, `set` 250 ms, `show` and `hide` 400 ms |
| `delay` | all | how long it waits before it starts | nothing |
| `ease` | all but `play` | how it goes, as in an animation | `smooth` |
| `count`, `every` | `send` | how many packets go, and the time between them | 1, and 200 ms |
| `times` | `play` | how many times it repeats | 1 |
| `with` | `show`, `hide` | [how it appears](#show-and-hide) | `fade` |

- Every time has its unit: `over: 1s` or `over: 800ms`.
- `play` and `set` take one piece or one connection. `show` and `hide` take several.
- `set` changes the same properties as an animation, and four more that change at once: `line` and `dash`, in all but the relations of er and class; `shadow`, in pieces and free shapes; and `fillTo`, in pieces.
- A packet can go against the arrow: with `api -> db`, `send ok db -> api` works.
- If several connections join the same two pieces, you get the first one of the file that goes in the direction that you write. If there is none, you get the first one in the other direction.
- `send` needs connections, so it works in flow, architecture, state, er and class. In the other types, actions work only on the [free shapes](shapes-and-comments.md#free-shapes).
- With `format 3` there are [actions that change data](data.md#actions-that-change-data). One of them is `value stock 2`: it changes a [datum that lives in the drawing](interaction.md#data-that-live-in-the-drawing) and takes 400 ms.

## One after another, or together

```oak animated
architecture right format 2

packet pay [icon: payment, color: teal, size: 26]
packet ok "OK" [shape: pill, color: green, size: 20]

web "Web" [tech: react]
api "Payments" [tech: nestjs]
bank "Bank" [icon: lock]
mail "Mail" [icon: mail]
web -> api
api -> bank
api -> mail

animate scene
  step : "The payment goes to the bank"
    send pay web -> api
      send pay api -> bank
        send ok bank -> api [delay: 300ms]
  step : "Two answers at the same time" hold 3s
    send ok api -> web
    send ok api -> mail [count: 3, every: 300ms]
      set mail [stroke: green, weight: 3]
```

![A payment goes from the web to the payments service and to the bank, and an OK comes back; then the OK goes to the web and to the mail at the same time](../images/en/scenes-order.svg)

| I want | I write |
|---|---|
| one after another | the second one, more indented than the first |
| two at the same time | both with the same indentation |
| one a little later | the same indentation, and a `delay` |
| to wait for all of them | the next `step` |

**How long a step takes.** A step with actions ends when its last action ends. A `hold` can make it longer, but never shorter. The text does not make it longer, so give the last step a `hold 3s`: people need time to read.

A `send` with a `count` ends when its **last** packet arrives. A `play` ends after its last repetition.

A time in the line `animate scene 8s` makes everything longer or shorter, also the actions, so that one round lasts that.

## Show and hide

```oak animated
architecture right format 2

entry "Entry" [tech: lb]
v1 "Version 1" [tech: docker]
v2 "Version 2" [tech: docker]
entry -> v1
entry -> v2

animate scene
  step : "Version 2 appears" hold 2s
    show v2 [with: grow]
      show entry -> v2 [with: draw]
  step : "Version 1 goes away" hold 2s
    hide v1, entry -> v1 [with: slide-down]
```

![A box appears and its arrow is drawn; then another box and its arrow go away](../images/en/scenes-show.svg)

If the first action of a piece is `show`, the piece is hidden from the start of the round.

An arrow does not go away with its box, and a box does not go away with its zone. Name them too, as here `entry -> v1`.

| `with` | What you see |
|---|---|
| `fade` | it appears or goes away little by little |
| `grow` | it grows from its centre, or shrinks to it |
| `draw` | the line is drawn; only for connections and free arrows |
| `slide-left`, `slide-right`, `slide-up`, `slide-down` | it moves a little to that side while it appears or goes away |

Only pieces and free shapes grow and slide. In a connection, a zone, a lane or a namespace, those look like `fade`.

## With each preset

The same actions can play in another preset of [`animate`](animation.md#the-animate-block):

| Preset | What you see |
|---|---|
| `scene` | everything is there, and only the actions move. The pieces that a step names itself, as in `step a, b`, change nothing |
| `build` | the pieces of a step and of its actions appear, and half a second later the actions start |
| `walkthrough` | the step is near and bright, and its actions play there |
| `pulse` | the connections move. It has no steps, so the actions do not play |
| none | the same as `scene`, if a step has actions |

`carry`, and `motion` in a piece, move in all of them, and `once` does not stop them. The same is true of an arrow with `motion: dot`, `dashes` or `glow`.

## Without movement

A still drawing is the whole diagram as it is before the first action. All the pieces are there, also the ones that a `show` brings later. There are no packets and no texts of the steps.

A person who [asks for less motion](animation.md#play-it) sees the same. So the diagram must say what is important without its scene too.

## Who wins

If two things change the same property of the same piece, you see the strongest. From the weakest:

1. Its own look, with its styles.
2. Its `motion`, the one that never stops.
3. `set`, `show` and `hide`, until the round ends.
4. `play`, only while it lasts. Then you see again what was below.

Of two that are equal, the one that starts later wins. When the round starts again, everything is as at the start.

## Names and limits

A name that does not exist, or a `send` between two pieces without a connection, does not stop the drawing. `render` tells you in [`warnings`](api.md#render) and `validate` gives it as a [problem](limits.md#common-errors), with its line. A packet without a definition is drawn as a point.

One round with actions lasts up to 60 seconds. The other numbers are in [Limits](limits.md#what-you-define).

Two complete scenes to copy are in the recipes: [an order that travels](recipes.md#send-an-order-as-a-packet) and [an alarm that pulses](recipes.md#show-an-alarm-that-pulses).
