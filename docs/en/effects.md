# Effects

An effect makes a piece say something: it worked, it failed, look here. To make a box appear or disappear, go to [Transitions](transitions.md).

| I want… | Page |
|---|---|
| a ready movement for the whole drawing | [Animation](animation.md) |
| a piece that appears or disappears | [Transitions](transitions.md) |
| a piece that says something: success, error, alarm | **Effects** |
| to decide each step: packets, texts and camera | [Scenes](scenes.md) |

An effect is a small set of actions with a name. You write it once and you run it on any piece.

All of this needs [`format 4`](format4.md) at the end of the first line.

- [A first effect](#a-first-effect)
- [Where to run an effect](#where-to-run-an-effect)
- [What an effect can hold](#what-an-effect-can-hold)
- [Sparks](#sparks)
- [Rings and light](#rings-and-light)
- [Glow and blur](#glow-and-blur)
- [Eleven effects to copy](#eleven-effects-to-copy)
- [Share effects in a package](#share-effects-in-a-package)
- [Limits and traps](#limits-and-traps)

## A first effect

```oak animated
architecture right format 4

motion shake 450ms
  at 20% [x: -8]
  at 40% [x: 8]
  at 60% [x: -5]
  at 80% [x: 5]
motion party 1200ms [burst: 10, burstColor: amber, burstFigure: star, ripple: 2]
  at 35% [scale: 1.1, ease: out]

effect fail target
  set target [stroke: red, fill: "#fdecec", weight: 3]
  play shake on target
effect win target
  play party on target
  set target [stroke: green, fill: "#e4f3e9", weight: 3]

packet order "Order" [shape: pill, color: teal, size: 20]
style node [radius: 12, shadow: soft]
style edge [weight: 2]

shop "Shop" [tech: react]
card "Card" [icon: payment, stereotype: "bank"]
wallet "Wallet" [icon: lock, stereotype: "balance", stroke: green]
mail "Receipt" [icon: mail, stereotype: "by mail"]
shop -> card
shop -> wallet
card -> mail
wallet -> mail

animate scene
  step : "The card is refused" hold 2800ms
    send order shop -> card
      run fail on card
  step : "The wallet pays, and the receipt arrives" hold 5s
    send order shop -> wallet
      run win on wallet
        send order wallet -> mail
          set mail [stroke: green, weight: 3]
```

![An order goes to a card, that shakes and turns red; then it goes to a wallet, that jumps with stars and rings and turns green, and a receipt arrives](../images/en/effects.svg)

1. `effect name target` opens it. The word `target` is always the same: it is the place of the piece.
2. Below it go [actions](scenes.md#the-actions-of-a-step), as in a step, with `target` where the id goes.
3. `run fail on card`, in a step, plays them on that piece.

If you change the effect, it changes in all the places that run it.

## Where to run an effect

```oak animated
architecture right format 4

motion knock 500ms
  at 40% [scale: 1.08]
motion wave 1s [ripple: 2]

effect wake target
  play knock on target
    set target [stroke: green, fill: "#e4f3e9", weight: 3]
    play wave on target
effect pass target
  set target [color: green, weight: 4, over: 400ms]
    set target [weight: 2.4, over: 400ms]

style node [radius: 12, shadow: soft]

sensor "Sensor" [icon: chip, stereotype: "at the door", stroke: green]
events "Events" [tech: kafka, stroke: green]
rules "Rules" [tech: python, stroke: green]
phone "Phone" [tech: mobile, stroke: green]
sensor -> events -> rules -> phone

animate scene
  step : "One behind another" hold 4800ms
    run wake on sensor
      run pass on sensor -> events
        run wake on events
  step : "And the rest with a small wait between them" hold 4500ms
    run pass on events -> rules
    run wake on rules [delay: 400ms]
    run pass on rules -> phone [delay: 800ms]
    run wake on phone [delay: 1200ms]
```

![A sensor beats, throws a ring and turns green; then the arrow, the events box, and all the rest of the path to a phone](../images/en/effects-run.svg)

| I write | What it does |
|---|---|
| `run wake on sensor` | on a box, or on any [piece that moves](transitions.md#transitions-for-each-kind-of-piece) |
| `run pass on sensor -> events` | on a connection |
| `run wake on rules [delay: 400ms]` | waits, and then plays all of the effect |
| an action more indented than a `run` | starts when the last action of the effect ends |

A `run` takes one piece and only `delay`. It has no `over`: the times are inside the effect.

A box and a connection do not take the same fields: a box has `stroke` and `fill`, and a connection has `color`. So write one effect for the boxes and another for the arrows, as here. A `set` with a field that the piece does not have gives a warning. A [motion](scenes.md#your-own-animations) gives it only when the piece can take nothing of it: a `scale` alone on a connection, for example.

## What an effect can hold

| Action | In an effect |
|---|---|
| `play shake on target` | an [animation of your own](scenes.md#your-own-animations) |
| `set target [stroke: red]` | a look that stays until the round ends |
| `show target [with: rise]`, `hide target` | with any [transition](transitions.md) |
| `camera target [zoom: 1.5]` | the camera comes near |
| `write target "Down"`, `count target 0 -> 90` | it changes the [text of the piece](data.md#actions-that-change-data) |

- The indentation and `delay` work as in a step: more indented is “after”, the same is “together”.
- `target` is the only piece that an effect can name. An action with another id is an error.
- An effect cannot run another one. To join two, write two `run` lines.

## Sparks

`burst` throws sparks from the centre of the piece. It goes in the line of a `motion`.

```oak animated
architecture right format 4

motion drops 1500ms [burst: 8]
  at 30% [scale: 1.1]
motion circles 1500ms [burst: 8, burstColor: blue, burstFigure: circle]
  at 30% [scale: 1.1]
motion squares 1500ms [burst: 8, burstColor: teal, burstFigure: square]
  at 30% [scale: 1.1]
motion stars 1500ms [burst: 8, burstColor: amber, burstFigure: star]
  at 30% [scale: 1.1]
motion hearts 1500ms [burst: 8, burstColor: red, burstFigure: heart]
  at 30% [scale: 1.1]
motion many 1500ms [burst: 20, burstColor: "#7c3aed", burstFigure: star]
  at 30% [scale: 1.1]

style node [radius: 14, shadow: soft]
a "drop" [lines: ["the usual one"], stroke: gray] @ 0,0
b "circle" [lines: ["8 sparks"], stroke: blue] @ 250,0
c "square" [lines: ["8 sparks"], stroke: teal] @ 500,0
d "star" [lines: ["8 sparks"], stroke: amber] @ 0,170
e "heart" [lines: ["8 sparks"], stroke: red] @ 250,170
f "star" [lines: ["20 sparks"], stroke: "#7c3aed"] @ 500,170

animate scene
  step hold 2800ms
    play drops on a
    play circles on b [delay: 150ms]
    play squares on c [delay: 300ms]
    play stars on d [delay: 450ms]
    play hearts on e [delay: 600ms]
    play many on f [delay: 750ms]
```

![Six boxes that throw sparks: drops of many colours, blue circles, teal squares, amber stars, red hearts and many violet stars](../images/en/effects-burst.svg)

| Field | Values | Without it |
|---|---|---|
| `burst` | how many: 4 to 40 | no sparks |
| `burstFigure` | `drop`, `circle`, `square`, `star`, `heart` | `drop` |
| `burstColor` | the palette, `"#rrggbb"` or [a colour of the file](styles.md#your-own-colours-and-styles) | five warm and green colours |

- `burst` by itself needs `format 3` or higher. Its colour and its figure need `format 4`.
- The sparks go up to 100 pixels out of the piece, and the drawing grows to have room for them. Put the piece far from the border.
- From 8 to 16 is enough. Each spark makes the file about 1 KB bigger.
- On a connection they start at its middle.

## Rings and light

```oak animated
architecture right format 4

motion one 1600ms [ripple: 1]
motion three 1600ms [ripple: 3]
motion five 1600ms [ripple: 5]
motion light 1600ms [shine]
motion both 1600ms [ripple: 2, shine]

style node [radius: 14, shadow: soft]
a "ripple: 1" [lines: ["one ring"], stroke: blue, fill: "#e0f2fe"] @ 0,0
b "ripple: 3" [lines: ["three rings"], stroke: blue, fill: "#e0f2fe"] @ 240,0
c "ripple: 5" [lines: ["the most"], stroke: blue, fill: "#e0f2fe"] @ 480,0
d "shine" [lines: ["a band of light"], stroke: teal, fill: "#0b4f59"] @ 0,140
e "ripple and shine" [lines: ["the two together"], stroke: amber, fill: "#fff1e8"] @ 240,140
f "In an arrow" [lines: ["from its middle"], stroke: green, fill: "#e4f3e9"] @ 480,140
e -> f [weight: 2, color: green, motion: three]

animate scene
  step hold 2600ms
    play one on a [delay: 300ms]
    play three on b [delay: 300ms]
    play five on c [delay: 300ms]
    play light on d [delay: 300ms]
    play both on e [delay: 300ms]
```

![Boxes with one, three and five rings that grow and go away, a dark box that a band of light crosses, one with both, and an arrow with rings in its middle](../images/en/effects-rings.svg)

| Field | Values | What it is |
|---|---|---|
| `ripple` | 1 to 5 | rings with the form of the piece, that grow and go away |
| `shine` | the word alone | a band of light that crosses the piece once. It is best seen on a dark `fill` |

A `motion` with one of them needs no points: `motion light 1600ms [shine]` is complete. The rings have the colour that the border of the piece has at the start, not the one of a `set`; in a connection, the colour of the line. `shine` does nothing in a line.

With `[motion: three]` in the piece, the rings never stop, as in the arrow of the example. Use it for “this is alive” or “somebody is here”.

## Glow and blur

They go in the points of a `motion` or of a [transition](transitions.md#your-own-transition), and in `set`.

```oak animated
architecture right format 4

style node [radius: 14, stroke: blue, fill: "#e0f2fe"]
style .far [stroke: amber, fill: "#fff1e8"]
a "glow: 4" [lines: ["a hint"]] @ 0,0
b "glow: 10" [lines: ["look here"]] @ 220,0
c "glow: 24" [lines: ["the most"]] @ 440,0
d "blur: 1" [lines: ["a little far"], class: far] @ 0,130
e "blur: 3" [lines: ["far away"], class: far] @ 220,130
f "blur: 12" [lines: ["the most"], class: far] @ 440,130

animate scene
  step hold 3200ms
    set a [glow: 4, over: 900ms]
    set b [glow: 10, over: 900ms]
    set c [glow: 24, over: 900ms]
    set d [blur: 1, over: 900ms]
    set e [blur: 3, over: 900ms]
    set f [blur: 12, over: 900ms]
  step hold 1200ms
    set a [glow: 0, over: 700ms]
    set b [glow: 0, over: 700ms]
    set c [glow: 0, over: 700ms]
    set d [blur: 0, over: 700ms]
    set e [blur: 0, over: 700ms]
    set f [blur: 0, over: 700ms]
```

![Three blue boxes with a light around them, from a hint to the most, and three orange boxes out of focus, from a little to unreadable](../images/en/effects-glow.svg)

- `glow` goes from 0 to 24 and `blur` from 0 to 12. Boxes and free shapes take them.
- The light has the colour of the border **that the piece has at the start**, not the one of a `set`. For a red light on any box, use the shadow: `shadowColor: red`, as in `alert` below.
- To put one piece in front, blur the others a little and leave that one as it is.

## Eleven effects to copy

These five say how something went. The buttons under the code copy one each, with the `motion` that it plays. Paste it below the first line of your file, which needs `format 4`.

```oak animated pieces
architecture right format 4

# success: it nods and stays green
effect success target
  play nod on target
  set target [fill: "#e4f3e9", stroke: green, weight: 3]
motion nod 500ms
  at 40% [scale: 1.08, ease: out]

# error: it shakes and stays red
effect error target
  set target [fill: "#fdecec", stroke: red, weight: 3]
  play shake on target
motion shake 450ms
  at 20% [x: -8]
  at 40% [x: 8]
  at 60% [x: -5]
  at 80% [x: 5]

# alert: a red light, three times
effect alert target
  set target [stroke: red, weight: 3]
  play siren on target [times: 3]
motion siren 700ms
  at 0% [shadowColor: red, shadowX: 0, shadowY: 0, shadowBlur: 0, shadowOpacity: 0.9]
  at 100% [shadowColor: red, shadowX: 0, shadowY: 0, shadowBlur: 44, shadowOpacity: 0, ease: out]

# warning: rings and an amber border
effect warning target
  set target [fill: "#fff6df", stroke: amber, weight: 3]
  play rings on target [times: 2]
motion rings 1200ms [ripple: 3]

# celebrate: a jump, stars and a light
effect celebrate target
  play joy on target
  set target [fill: "#fff1e8", stroke: amber, weight: 3]
motion joy 1200ms [burst: 12, burstFigure: star, burstColor: amber, shine]
  at 15% [scale: 0.94]
  at 35% [scale: 1.12, rotate: -3, ease: out]
  at 60% [rotate: 2]

style node [radius: 14, shadow: soft]
a "success" [icon: check, lines: ["it nods, stays green"]] @ 0,0
b "error" [icon: alert, lines: ["it shakes, stays red"]] @ 220,0
c "alert" [icon: bell, lines: ["a red light"]] @ 440,0
d "warning" [icon: shield, lines: ["rings, amber border"], stroke: amber] @ 100,120
e "celebrate" [icon: payment, lines: ["a jump and stars"]] @ 340,120

animate scene
  step hold 5s
    run success on a [delay: 200ms]
    run error on b [delay: 700ms]
    run alert on c [delay: 1200ms]
    run warning on d [delay: 1700ms]
    run celebrate on e [delay: 2200ms]
```

![Five boxes, one behind another: one nods and turns green, one shakes and turns red, one gives a red light, one throws amber rings and one jumps with stars](../images/en/effects-results.svg)

And these six say what a piece is doing, or where to look:

```oak animated pieces
architecture right format 4

# focus: it comes near, with a blue light
effect focus target
  set target [scale: 1.1, shadowColor: blue, shadowX: 0, shadowY: 0, shadowBlur: 28, shadowOpacity: 0.7, over: 500ms, ease: back]

# heartbeat: two beats and a rest
effect heartbeat target
  play heart on target [times: 4]
motion heart 1100ms
  at 12% [scale: 1.1, ease: out]
  at 24% [scale: 1]
  at 36% [scale: 1.07, ease: out]
  at 55% [scale: 1]

# loading: a light passes while it works, and then it is ready
effect loading target
  play work on target [times: 3]
    set target [stroke: green, weight: 3]
motion work 1s [shine]
  at 0% [opacity: 0.55]
  at 50% [opacity: 0.8]
  at 100% [opacity: 0.55]

# polish: a band of light and a soft glow
effect polish target
  play gloss on target [times: 2]
motion gloss 1300ms [shine]
  at 50% [glow: 12]

# sleep: it goes to the back
effect sleep target
  set target [opacity: 0.4, blur: 1.5, scale: 0.94, over: 700ms]

# approve: a stamp
effect approve target
  play press on target
  set target [rotate: -4, stroke: green, weight: 4, over: 450ms]
motion press 450ms
  at 0% [scale: 1.35, rotate: -8]
  at 60% [scale: 0.95, rotate: -4, ease: in]
  at 100% [scale: 1, rotate: -4]

style node [radius: 14, shadow: soft]
a "focus" [icon: search, lines: ["near, with a blue light"]] @ 0,0
b "heartbeat" [icon: monitor, lines: ["two beats and a rest"]] @ 220,0
c "loading" [icon: sync, lines: ["it works, it is ready"]] @ 440,0
d "polish" [icon: layers, lines: ["a band of light"], fill: "#0b4f59", stroke: teal] @ 0,120
e "sleep" [icon: clock, lines: ["it goes to the back"]] @ 220,120
f "approve" [icon: cert, lines: ["a stamp"]] @ 440,120

animate scene
  step hold 5s
    run focus on a [delay: 200ms]
    run heartbeat on b [delay: 200ms]
    run loading on c [delay: 200ms]
    run polish on d [delay: 600ms]
    run sleep on e [delay: 1s]
    run approve on f [delay: 1500ms]
```

![Six boxes: one comes near with a blue light, one beats, one works and then turns green, one shines, one goes pale and one gets a green stamp](../images/en/effects-work.svg)

For something that never stops, do not use an effect. Write the movement in the piece: `api "API" [motion: heart]`. More in [your own animations](scenes.md#your-own-animations).

## Share effects in a package

Put the effects that you use every day in a [package](packages.md), with their motions. Then you paste one block in each file.

```oak animated
architecture right format 4

package acme/signals 1 [title: "Signals", author: "Acme", license: "MIT"]
  motion ping 900ms [ripple: 2]
    at 40% [scale: 1.06]
  transition arrive 500ms
    at 0% [y: 30, opacity: 0, blur: 3]
  effect ok target
    play ping on target
    set target [fill: "#e4f3e9", stroke: green, weight: 3]
  effect down target
    set target [fill: "#fdecec", stroke: red, weight: 3, opacity: 0.6, over: 500ms]

style node [radius: 12, shadow: soft]
style edge [weight: 2]
entry "Entry" [tech: lb]
one "Copy 1" [tech: docker, stroke: green]
two "Copy 2" [tech: docker, stroke: green]
three "Copy 3" [tech: docker, stroke: green]
db "Orders" [tech: postgres]
entry -> one
entry -> two
entry -> three
one -> db
two -> db
three -> db

animate scene
  step : "Two copies work" hold 2200ms
    run ok on one
    run ok on two
  step : "One of them falls" hold 2200ms
    run signals.down on two
  step : "Another one takes its place" hold 4s
    show three [with: arrive]
      show entry -> three, three -> db [with: draw]
        run ok on three
```

![Two copies of a service throw a green ring; one of them turns red and pale, and a third one appears from below and turns green](../images/en/effects-package.svg)

Use the names as they are: `run ok`, `with: arrive`. If the file or another package has the same name, write the last part of the name of the package before it: `run signals.down`. Who wins is in [packages](packages.md#who-wins).

If the file has a `motion` with the same name as one of the package, the effect plays the one of the file. So give your motions names that nobody else uses.

## Limits and traps

| Thing | Limit |
|---|---|
| effects, transitions | 100 of each one in a file |
| the actions of a diagram | 200, counted after each `run` is opened: an effect of 3 actions that runs 10 times is 30 |
| one action below another | 8 levels |
| pieces that blur or glow at the same time | 20; the others are seen without it, with a warning |

- **A look that you set stays** until the round ends. To go back, use another `set`.
- **`play` and `set` together.** While a `play` lasts, it wins. If both change the same thing, put the `set` below the `play`, more indented.
- **Reserved words.** With `format 4`, `effect`, `transition`, `template`, `value` and `package` start a line of their own. In architecture and flow, a box with one of those ids is written `node effect "Effect"`.
- **A name that does not exist** gives a warning with its line, and that `run` does nothing.
- **Still drawings and less motion.** Nothing of an effect is seen there: no colour, no ring. If it matters that something failed, write `[status: risk]` in the box too.
