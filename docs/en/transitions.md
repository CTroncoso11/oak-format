# Transitions

How a piece appears, and how it disappears.

| I want… | Page |
|---|---|
| a ready movement for the whole drawing | [Animation](animation.md) |
| a piece that appears or disappears | **Transitions** |
| a piece that says something: success, error, alarm | [Effects](effects.md) |
| to decide each step: packets, texts and camera | [Scenes](scenes.md) |

Oak has seven ready transitions, and with `format 4` you make your own.

- [The shortest transition](#the-shortest-transition)
- [Seven ready transitions](#seven-ready-transitions)
- [Time and easing](#time-and-easing)
- [One piece after another](#one-piece-after-another)
- [Change one piece for another](#change-one-piece-for-another)
- [Your own transition](#your-own-transition)
- [Twelve transitions to copy](#twelve-transitions-to-copy)
- [Transitions for each kind of piece](#transitions-for-each-kind-of-piece)
- [Transitions between pages](#transitions-between-pages)
- [Limits and traps](#limits-and-traps)

## The shortest transition

```oak animated
architecture right format 4
shop "Shop" [tech: react]
api "Orders" [tech: nestjs, fill: "#e4f3e9", stroke: green]
shop -> api
animate
  step hold 4s
    show shop -> api [with: draw]
      show api [with: grow]
```

![A shop; an arrow is drawn from it, and at its end a green orders service grows from its centre](../images/en/transitions-first.svg)

`show` makes a piece appear, and `with` says how. `show api [with: grow]` is all that you need: an arrow that you do not name waits for its two boxes and is drawn with the last one. Here the line above it brings the arrow before, so that the box grows at its point. More indentation means “after”.

To make a piece disappear, write `hide` in place of `show`. They are [actions of a step](scenes.md#the-actions-of-a-step), and they need `format 2` or higher at the end of the first line.

## Seven ready transitions

Each piece disappears and appears again with the transition that it has as its name, one after another.

```oak animated
architecture right format 4

color sky "#e0f2fe"
color leaf "#e4f3e9"
color sand "#fff1e8"
style node [radius: 14, shadow: soft, weight: 1.6]

zone boxes "Boxes and free shapes"
  fade "fade" [lines: ["little by little"], fill: sky, stroke: blue] @ 20,40
  grow "grow" [lines: ["from its centre"], fill: sky, stroke: blue] @ 20,140
  left "slide-left" [lines: ["towards the left"], fill: leaf, stroke: green] @ 200,40
  right "slide-right" [lines: ["towards the right"], fill: leaf, stroke: green] @ 380,40
  up "slide-up" [lines: ["towards the top"], fill: leaf, stroke: green] @ 200,140
  down "slide-down" [lines: ["towards the bottom"], fill: leaf, stroke: green] @ 380,140
zone lines "Connections"
  shop "Shop" [lines: ["it pays"], fill: sand, stroke: amber] @ 600,40
  bank "Bank" [lines: ["it charges"], fill: sand, stroke: amber] @ 600,140
shop -> bank : draw [weight: 3, color: amber]

animate scene
  step hold 10s
    hide fade [with: fade, over: 600ms]
      show fade [with: fade, over: 900ms]
    hide grow [with: grow, over: 600ms, delay: 600ms]
      show grow [with: grow, over: 900ms]
    hide left [with: slide-left, over: 600ms, delay: 1200ms]
      show left [with: slide-left, over: 900ms]
    hide right [with: slide-right, over: 600ms, delay: 1800ms]
      show right [with: slide-right, over: 900ms]
    hide up [with: slide-up, over: 600ms, delay: 2400ms]
      show up [with: slide-up, over: 900ms]
    hide down [with: slide-down, over: 600ms, delay: 3000ms]
      show down [with: slide-down, over: 900ms]
    hide shop -> bank [with: draw, over: 600ms, delay: 3600ms]
      show shop -> bank [with: draw, over: 900ms]
```

![Six boxes that disappear and appear again one after another, each one in its own way, and an arrow between a shop and a bank that goes back and is drawn again](../images/en/transitions.svg)

| `with` | It appears | It disappears | Good for |
|---|---|---|---|
| `fade` | little by little | little by little | everything; it is the one without `with` |
| `grow` | from its centre | to its centre | something new: a copy, an alarm, a note |
| `draw` | the line is drawn from its start | the line goes back | connections and free arrows |
| `slide-left`, `slide-right` | it moves a little to that side | it goes on to the same side | things that follow a path |
| `slide-up`, `slide-down` | the same, up or down | the same | layers, versions, lists |

A slide says where the piece **goes to**, not where it starts: `slide-left` appears from the right.

## Time and easing

```oak animated
flow right format 4

style node [radius: 18, textColor: "#ffffff", shadow: soft]
a "linear" [sub: "always the same speed", fill: "#5a6b6f", stroke: "#5a6b6f", w: 170] @ 0,0
b "in" [sub: "starts slowly", fill: "#2f6db5", stroke: "#2f6db5", w: 170] @ 0,70
c "out" [sub: "ends slowly", fill: "#0b4f59", stroke: "#0b4f59", w: 170] @ 0,140
d "smooth" [sub: "both: the usual one", fill: "#3e7d2c", stroke: "#3e7d2c", w: 170] @ 0,210
e "back" [sub: "goes a little too far", fill: "#a8560f", stroke: "#a8560f", w: 170] @ 0,280
f "[0.9, 0, 0.1, 1]" [sub: "a curve of your own", fill: "#8f2f3d", stroke: "#8f2f3d", w: 170] @ 0,350
shape goal rect [width: 186, height: 422, color: green, line: dashed, radius: 24] @ 412,-8

animate scene
  step hold 3s
    set a [x: 420, over: 1600ms, delay: 400ms, ease: linear]
    set b [x: 420, over: 1600ms, delay: 400ms, ease: in]
    set c [x: 420, over: 1600ms, delay: 400ms, ease: out]
    set d [x: 420, over: 1600ms, delay: 400ms, ease: smooth]
    set e [x: 420, over: 1600ms, delay: 400ms, ease: back]
    set f [x: 420, over: 1600ms, delay: 400ms, ease: [0.9, 0, 0.1, 1]]
  step hold 2s
    set a [x: 0, over: 1600ms, ease: linear]
    set b [x: 0, over: 1600ms, ease: in]
    set c [x: 0, over: 1600ms, ease: out]
    set d [x: 0, over: 1600ms, ease: smooth]
    set e [x: 0, over: 1600ms, ease: back]
    set f [x: 0, over: 1600ms, ease: [0.9, 0, 0.1, 1]]
```

![Six boxes in a race to a dashed goal: they leave and arrive at the same time, but each one goes at its own pace, and the one named back goes past the goal and returns](../images/en/transitions-ease.svg)

All six leave together and arrive together. Only the way is different.

| Option | What it says | Without it |
|---|---|---|
| `over` | how long it takes: `over: 600ms` | in `show` and `hide`, 400 ms or the time of [your own transition](#your-own-transition); in `set`, 250 ms |
| `delay` | how long it waits before it starts | nothing |
| `ease` | how it goes: `linear`, `in`, `out`, `smooth`, `back` or four numbers | `smooth` |

- To make a piece appear, `out` and `back` look good: the piece is fast at the start and rests at the end. To make it disappear, use `in`.
- From 300 to 700 ms is a good time for a box. Below 200 ms people do not see it, and above one second they wait.
- The four numbers are the ones of `cubic-bezier` in CSS. The first and the third go from 0 to 1. The second and the fourth go from -2 to 3: out of 0 to 1, the piece goes too far and comes back.
- `ease` works in the same way in `send`, `set` and `camera`, and in the [points of an animation](scenes.md#your-own-animations).

## One piece after another

An action that is more indented waits for the one above it. Actions with the same indentation start together, and a `delay` makes a cascade.

```oak animated
architecture right format 4

style node [radius: 12, shadow: soft]
style edge [weight: 2, color: blue]

shop "Shop" [tech: react]
api "API" [tech: nestjs]
zone services "Services"
  orders "Orders" [tech: postgres, fill: "#e0f2fe", stroke: blue]
  search "Search" [tech: elasticsearch, fill: "#e4f3e9", stroke: green]
  sessions "Sessions" [tech: redis, fill: "#fff1e8", stroke: amber]
shop -> api
api -> orders
api -> search
api -> sessions

animate scene
  step : "First, the way in" hold 2600ms
    show shop [with: slide-right]
      show shop -> api [with: draw]
        show api [with: grow, ease: back]
  step : "Then the services, one behind another" hold 4s
    show api -> orders [with: draw]
    show api -> search [with: draw, delay: 200ms]
    show api -> sessions [with: draw, delay: 400ms]
    show orders [with: slide-right, delay: 300ms]
    show search [with: slide-right, delay: 500ms]
    show sessions [with: slide-right, delay: 700ms]
```

![A shop appears, an arrow is drawn to the API, and then three services appear one behind another, each one with its arrow](../images/en/transitions-cascade.svg)

- In the first step each thing waits for the end of the one before.
- In the second step each arrow starts 200 ms after the one above it, and its box comes when the arrow is almost there.
- From 100 to 200 ms between two pieces is enough. With many pieces, make it shorter.
- One line can bring several pieces at once: `show orders, search, sessions [with: grow]`.

## Change one piece for another

Put two pieces in the same place. In one step, hide the first and show the second.

```oak animated
architecture right format 4

packet visit [size: 12, color: teal]
style node [radius: 12, shadow: soft]
style edge [weight: 2]

people "Customers" [icon: user, stereotype: "on the web"] @ 0,0
entry "Entry" [tech: lb] @ 260,0
old "Shop 1.8" [tech: docker, fill: "#eceae6", stroke: gray] @ 520,0
new "Shop 2.0" [tech: docker, fill: "#e4f3e9", stroke: green] @ 520,0
people -> entry
entry -> old [color: gray]
entry -> new [color: green]

animate scene
  step : "Everybody uses version 1.8" hold 3s
    send visit people -> entry -> old [count: 3, every: 400ms]
  step : "Version 2.0 takes its place" hold 1800ms
    hide entry -> old [with: draw, over: 300ms]
    hide old [with: slide-up, over: 600ms, ease: in]
    show new [with: slide-up, over: 600ms, delay: 250ms, ease: out]
    show entry -> new [with: draw, delay: 400ms]
  step : "And nobody sees a cut" hold 3500ms
    send visit people -> entry -> new [count: 3, every: 400ms]
```

![Visits go to the version 1.8 of a shop; the box goes up and disappears, the box of the version 2.0 appears from below in the same place, and the visits go to it](../images/en/transitions-swap.svg)

- Use the same transition in both, and the eye follows one single movement.
- A `delay` in the second one lets the first one go away before the texts are one over another.
- The arrow of the old one does not go away by itself. Hide it too, as here.
- The still drawing has both pieces. The one that comes later in the file is in front, so write the new one below.

## Your own transition

With `format 4` you say how a piece looks at each moment of its way in. Then you use the name in `with`.

```oak animated
architecture right format 4

transition settle 900ms
  at 0% [y: -46, scale: 0.8, rotate: -8, opacity: 0]
  at 60% [y: 6, scale: 1.06, rotate: 2, opacity: 1]
  at 100% [y: 0, scale: 1, rotate: 0, ease: out]

style .moment [line: dashed, stroke: gray, radius: 14]
start "at 0%" [lines: ["above, small, turned"], class: moment] @ 0,60
middle "at 60%" [lines: ["a little too far"], class: moment] @ 200,60
final "at 100%" [lines: ["in its place"], class: moment] @ 400,60
order "New order" [icon: container, lines: ["the three together"], fill: "#fff1e8", stroke: amber, radius: 14, shadow: soft] @ 640,60

animate scene
  step hold 3200ms
    set start [y: -46, scale: 0.8, rotate: -8, opacity: 0.5, over: 1ms]
    set middle [y: 6, scale: 1.06, rotate: 2, over: 1ms]
    show order [with: settle, delay: 300ms]
  step
    hide order [with: settle]
```

![Three dashed boxes show the moments of a transition: above, small and turned; a little too far; and in its place. At their side, an order appears with the three together, and disappears backwards](../images/en/transitions-own.svg)

`transition name time`, and below it one line for each moment: `at 60% [how it is]`.

1. **`at 0%`** is how the piece is before you see it. Write here where it comes from.
2. **A point in the middle** is optional. Use it to go a little too far and come back.
3. **`at 100%`** is the piece in its place. Without this line the piece ends as it is, so many transitions need only one line, `at 0%`.

`show` goes from the first point to the last one, and `hide` goes backwards. You write one transition and you have both.

| Property | What it does | Values |
|---|---|---|
| `x`, `y` | moves it, in pixels to the right and down | up to 4000 to each side |
| `scale` | its size | 0 to 4 |
| `scaleX`, `scaleY` | only its width, or only its height; a negative number turns it over | -4 to 4 |
| `rotate` | degrees, like the hands of a clock | up to 3600 to each side |
| `opacity` | from nothing to all of it | 0 to 1 |
| `blur` | out of focus | 0 to 12 |
| `glow` | light around it, with the colour of its border | 0 to 24 |
| `fill`, `stroke`, `textColor`, `color` | it starts with another colour | a colour |
| `weight`, `radius`, `shadowBlur` and the rest of the shadow | it starts with another border, corner or shadow | as in [styles](style-fields.md#who-takes-what) |

- `ease` in a point says how the piece **gets to** that point. In the first point it does nothing.
- The piece always appears little by little too, even if you do not write `opacity`. To see it from the first moment, write `opacity: 1` in `at 0%`.
- The time goes from `100ms` to `60s`, with up to 20 points. An `over` in the action wins over the time of the transition.

## Twelve transitions to copy

These six are calm, for pieces of every day. The buttons under the code copy one each. Paste it below the first line of your file, which needs `format 4`.

```oak animated pieces
architecture right format 4

# rise: from below
transition rise 500ms
  at 0% [y: 36, opacity: 0]
  at 100% [y: 0, ease: out]
# drop: falls and stops
transition drop 600ms
  at 0% [y: -44, opacity: 0]
  at 70% [y: 5, opacity: 1]
# glide: from a side, blurred
transition glide 550ms
  at 0% [x: -60, opacity: 0, blur: 5]
  at 100% [x: 0, blur: 0, ease: out]
# focus: from a blur
transition focus 700ms
  at 0% [scale: 1.08, opacity: 0, blur: 12]
# settle: a soft arrival
transition settle 650ms
  at 0% [scale: 0.9, opacity: 0]
  at 60% [scale: 1.04, opacity: 1]
# unfold: opens like a blind
transition unfold 500ms
  at 0% [scaleY: 0, opacity: 0]
  at 75% [scaleY: 1.06, opacity: 1]

style .calm [radius: 14, shadow: soft, fill: "#e0f2fe", stroke: blue]
zone calm "Calm"
  a "rise" [lines: ["from below"], class: calm] @ 20,60
  b "drop" [lines: ["falls and stops"], class: calm] @ 200,60
  c "glide" [lines: ["from a side, blurred"], class: calm] @ 380,60
  d "focus" [lines: ["from a blur"], class: calm] @ 20,160
  e "settle" [lines: ["a soft arrival"], class: calm] @ 200,160
  f "unfold" [lines: ["opens like a blind"], class: calm] @ 380,160

animate scene
  step hold 10s
    hide a [with: rise, over: 600ms]
      show a [with: rise, over: 900ms]
    hide b [with: drop, over: 600ms, delay: 600ms]
      show b [with: drop, over: 900ms]
    hide c [with: glide, over: 600ms, delay: 1200ms]
      show c [with: glide, over: 900ms]
    hide d [with: focus, over: 600ms, delay: 1800ms]
      show d [with: focus, over: 900ms]
    hide e [with: settle, over: 600ms, delay: 2400ms]
      show e [with: settle, over: 900ms]
    hide f [with: unfold, over: 600ms, delay: 3000ms]
      show f [with: unfold, over: 900ms]
```

![Six blue boxes that disappear and appear again one behind another: from below, falling, from a side, from a blur, growing a little, and opening like a blind](../images/en/transitions-calm.svg)

And these six ask for attention. Use one, for the piece that matters:

```oak animated pieces
architecture right format 4

# tilt: leans and recovers
transition tilt 700ms
  at 0% [scale: 0.9, rotate: -14, opacity: 0]
  at 60% [scale: 1.03, rotate: 3, opacity: 1]
# zoom: from far away
transition zoom 550ms
  at 0% [scale: 0.4, opacity: 0, blur: 8]
  at 70% [scale: 1.06, opacity: 1, blur: 0]
# flip: turns like a card
transition flip 650ms
  at 0% [scaleX: -1, opacity: 0]
  at 50% [scaleX: 0, opacity: 1, ease: in]
  at 100% [scaleX: 1, ease: out]
# spin: half a turn
transition spin 750ms
  at 0% [rotate: -180, scale: 0, opacity: 0]
# neon: a lamp that lights up
transition neon 900ms
  at 0% [opacity: 0, glow: 0]
  at 20% [opacity: 1, glow: 24]
  at 35% [opacity: 0.3, glow: 4]
  at 55% [opacity: 1, glow: 20]
# stamp: hits the paper
transition stamp 500ms
  at 0% [scale: 1.5, opacity: 0]
  at 60% [scale: 0.94, opacity: 1, ease: in]

style .strong [radius: 14, shadow: soft, fill: "#fff1e8", stroke: amber]
zone strong "With character"
  a "tilt" [lines: ["leans and recovers"], class: strong] @ 20,60
  b "zoom" [lines: ["comes from far away"], class: strong] @ 200,60
  c "flip" [lines: ["turns like a card"], class: strong] @ 380,60
  d "spin" [lines: ["half a turn"], class: strong] @ 20,160
  e "neon" [lines: ["a lamp that lights up"], class: strong] @ 200,160
  f "stamp" [lines: ["hits the paper"], class: strong] @ 380,160

animate scene
  step hold 10s
    hide a [with: tilt, over: 600ms]
      show a [with: tilt, over: 900ms]
    hide b [with: zoom, over: 600ms, delay: 600ms]
      show b [with: zoom, over: 900ms]
    hide c [with: flip, over: 600ms, delay: 1200ms]
      show c [with: flip, over: 900ms]
    hide d [with: spin, over: 600ms, delay: 1800ms]
      show d [with: spin, over: 900ms]
    hide e [with: neon, over: 600ms, delay: 2400ms]
      show e [with: neon, over: 900ms]
    hide f [with: stamp, over: 600ms, delay: 3000ms]
      show f [with: stamp, over: 900ms]
```

![Six orange boxes that disappear and appear again one behind another: leaning, from far away, turning like a card, spinning, blinking like a lamp, and falling like a stamp](../images/en/transitions-strong.svg)

To use the same ones in many files, put them in a [package](packages.md).

## Transitions for each kind of piece

```oak animated
architecture right format 4

transition rise 500ms
  at 0% [y: 36, opacity: 0]
transition ink 700ms
  at 0% [opacity: 0, color: amber, weight: 8]

style node [radius: 12, shadow: soft]
style edge [weight: 2]

entry "Entry" [tech: lb] @ 0,90
zone north "North"
  api1 "Orders" [tech: nestjs] @ 260,40
  db1 "Data" [tech: postgres] @ 480,40
zone south "South, for emergencies"
  api2 "Orders" [tech: nestjs, fill: "#e4f3e9", stroke: green] @ 260,190
  db2 "Copy" [tech: postgres, fill: "#e4f3e9", stroke: green] @ 480,190
entry -> api1
entry -> api2 [color: green]
api1 -> db1
api2 -> db2 [color: green]
shape why note "Changed at 14:05" [color: amber, fill, width: 150, height: 56, rotate: -4] @ 10,190

animate scene
  step : "The north does not answer" hold 2s
    set api1 [stroke: red, opacity: 0.4, over: 500ms]
    set db1 [stroke: red, opacity: 0.4, over: 500ms]
    set entry -> api1 [color: red, opacity: 0.4, over: 500ms]
    set api1 -> db1 [color: red, opacity: 0.4, over: 500ms]
  step : "The south takes its place" hold 5s
    show south [with: fade]
      show api2, db2 [with: rise]
        show api2 -> db2 [with: draw]
        show entry -> api2 [with: ink]
          show why [with: grow, ease: back]
```

![The boxes of the north become pale; then the area of the south appears, its two boxes appear from below, the arrows are drawn, and a note grows at the left](../images/en/transitions-pieces.svg)

| Piece | Ready transitions | From your own transition it takes |
|---|---|---|
| a box, a state, a table, a class | all but `draw` | everything |
| a [free shape](shapes-and-comments.md#free-shapes) | all but `draw` | everything, with `color` in the place of `fill`, `stroke` and `textColor` |
| a connection, a relation, a free arrow | `fade`, `draw` | `opacity`, `color` and `weight` |
| a zone, a lane, a namespace | `fade` | `opacity` |

What a piece cannot do is seen as `fade`, without a warning. So one transition can bring boxes and arrows in the same line. Only `draw` on something that is not a line gives a warning.

A zone appears without its boxes, and a box appears without its arrows. Name all of them, as in this example.

## Transitions between pages

In a file with [several pages](pages.md), the line `transition pages` says how each page appears. It needs `[format: 4]`.

```oak
pages "Online shop" [format: 4]

transition turn 500ms
  at 0% [x: 90, rotate: 3, opacity: 0]
  at 100% [x: 0, rotate: 0, ease: out]
transition pages turn

page map "Map"
  architecture right
  web "Web" [tech: react]
  api "API" [tech: nestjs]
  db "Orders" [tech: postgres]
  web -> api -> db

page order "Order"
  flow right
  pay "Pay"
  pack "Pack"
  send "Send"
  pay -> pack -> send
```

![The first page: the map of the shop, with a web, an API and a database](../images/en/transitions-pages.svg)

| I write | The new page |
|---|---|
| `transition pages fade` | appears little by little |
| `transition pages slide` | appears from the right |
| `transition pages zoom` | appears a little nearer |
| `transition pages turn` | appears with your transition `turn` |
| nothing | is there at once |

You see it in a viewer, when the page changes. A picture has only one page, so it is not in the SVG of `render`.

```ts
import { mount } from 'oak-format';

export function withButton(place: HTMLElement, next: HTMLButtonElement, text: string): void {
  const viewer = mount(place, text);
  next.addEventListener('click', () => void viewer.showPage('order'));
}
```

- The line goes before the first `page`, once for all of them.
- The ready transitions take 400 ms. Yours takes the time that it says.
- The new page appears; the one before disappears at once.
- The transitions of the file are for the pages too: each page can use `turn` in its own steps.

## Limits and traps

**Hidden or not at the start.** The first action of a piece decides. If it is `show`, the piece is hidden from the start of the round. If it is `hide`, `set` or `play`, or if there is none, it is there. When the round starts again, everything is as at the start.

**A still drawing has all the pieces**, also the ones that a `show` brings later. So does the one that a person sees who [asks for less motion](animation.md#play-and-stop-an-animation).

**A round that ends empty looks broken.** If you hide everything at the end, people see a blank drawing before it starts again. Leave the last step with something to read and a `hold`. To show how it disappears too, `hide` first and `show` after, as in [seven ready transitions](#seven-ready-transitions).

**The step does not wait for the text.** A step with actions lasts what they last. If it has a text, write a `hold` of 2 or 3 seconds.

**Names.** `fade`, `grow`, `draw` and the slides are always the ones of Oak in `show` and `hide`, and `fade`, `slide` and `zoom` in `transition pages`. Give another name to yours. A name that does not exist is seen as `fade`, with a warning.

**In a state diagram** a transition is a connection between states, so you cannot write this one there. Put it in a [package](packages.md), or before the pages of a file with pages.

**`blur` and `glow`** are heavy to draw. Up to 20 pieces can have them at the same time; the others appear without them, with a warning.
