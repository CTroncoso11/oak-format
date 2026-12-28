# Animation

A diagram can show itself step by step, or have arrows that move.

| I want… | Page |
|---|---|
| a ready movement for the whole drawing | **Animation** |
| a piece that appears or disappears | [Transitions](transitions.md) |
| a piece that says something: success, error, alarm | [Effects](effects.md) |
| to decide each step: packets, texts and camera | [Scenes](scenes.md) |

This page says which movement to use, and how to play it.

- [Choose a movement](#choose-a-movement)
- [The animate block](#the-animate-block)
- [Build: one piece after another](#build-one-piece-after-another)
- [Walkthrough: a guided visit](#walkthrough-a-guided-visit)
- [Pulse: it is alive](#pulse-it-is-alive)
- [Scene: something happens](#scene-something-happens)
- [Steps of an animation](#steps-of-an-animation)
- [One arrow that moves](#one-arrow-that-moves)
- [Move the view with a camera](#move-the-view-with-a-camera)
- [Make a good animation](#make-a-good-animation)
- [Play and stop an animation](#play-and-stop-an-animation)
- [When a person asks for less motion](#when-a-person-asks-for-less-motion)

## Choose a movement

| I want | I use | Needs format |
|---|---|---|
| to show the pieces one after another | [`animate build`](#build-one-piece-after-another) | — |
| to explain a big diagram part by part | [`animate walkthrough`](#walkthrough-a-guided-visit) | — |
| to say “this works all the time” | [`animate pulse`](#pulse-it-is-alive) | — |
| to tell a story: something arrives, something changes | [`animate scene`](#scene-something-happens) | 2 |
| only one arrow that moves | [`motion: dot`](#one-arrow-that-moves) in that arrow | — |
| something that travels: an order, a file, a coin | a [packet](scenes.md#packets) with `send` | 2 |
| packets that pass without end | [`carry`](scenes.md#packets) in the connection | 2 |
| a piece that beats, shakes or turns | a [`motion` of your own](scenes.md#your-own-animations) | 2 |
| a piece that appears or disappears | [`show` and `hide`](transitions.md) | 2 |
| to come near to a part | [`camera`](#move-the-view-with-a-camera) | 3 |
| a number that goes up, a table that gets a row | [actions that change data](data.md#actions-that-change-data) | 3 |
| a movement when a person touches a piece | [`on tap`](interaction.md#touch-a-piece) | 3 |
| the same reaction in many pieces: an alarm, a success | an [effect](effects.md) | 4 |
| sparks, rings, light | [`burst`, `ripple`, `shine`, `glow`](effects.md#sparks) | 4 |
| a soft change between two pages | [`transition pages`](transitions.md#transitions-between-pages) | 4 |

The format is the number at the end of the first line. A new file has `format 4`, as in `architecture right format 4`, and there all the rows work. An old one needs the number of the row or a higher one, and a dash means that any is good.

## The animate block

`animate [preset] [time] [loop|once]`, on a line without indentation. Every part is optional. Below it go the [steps](#steps-of-an-animation).

| Preset | What you see | Texts of the steps |
|---|---|---|
| `build` | the pieces appear one after another | yes |
| `walkthrough` | one step is near and bright, and the rest is dim; the lines stay in sight | yes |
| `pulse` | everything is there and the connections move | no |
| `scene` | everything is there and only the [actions of the steps](scenes.md) move | yes |

- The time is for one whole round: `8s` or `800ms`. Without it, each step takes its own time.
- `loop` repeats (the default) and `once` stops at the end, with the last picture there.
- Without a preset, all the arrows run and the steps are not used. So if you write steps, write a preset too. Only a file with actions does not need it: it plays `scene`.
- A diagram has one `animate`. For several stories in the same drawing, use [scenarios](interaction.md#scenarios-several-stories).

`build` and `walkthrough` work in all the types, but some [charts](types/chart.md) stay still. `pulse` needs connections: flow, architecture, state, er, class and sankey. `scene` and the actions need `format 2` or higher.

## Build: one piece after another

Use it to explain how something is made, or a path that people see for the first time.

```oak animated
architecture right format 4

style node [radius: 12, shadow: soft]
style edge [weight: 2]

web "Web" [tech: react]
api "API" [tech: nestjs]
db "Orders" [tech: postgres, fill: "#e0f2fe", stroke: blue]
queue "Queue" [tech: rabbitmq, fill: "#fff1e8", stroke: amber]
store "Warehouse" [icon: warehouse, stereotype: "packs it", fill: "#e4f3e9", stroke: green]
web -> api
api -> db
api -> queue
queue -> store

animate build
  step web, api : "1. The order arrives"
  step api -> db : "2. We save it"
  step api -> queue, queue -> store : "3. The warehouse gets it" hold 4s
```

![Boxes and arrows that appear one after another, with a text below for each step: the order arrives, we save it, the warehouse gets it](../images/en/animation.svg)

- The place of everything is decided from the start, so nothing jumps when a new piece comes.
- What no step names appears at the end, all together.
- To choose how each piece appears, use `scene` with [`show`](transitions.md) in the place of `build`.

## Walkthrough: a guided visit

Use it when the diagram is big and people do not know where to look. The drawing comes near to each step, and the rest becomes dim.

```oak animated
architecture right format 4

style node [radius: 12, shadow: soft]
style edge [weight: 2]

person "Customer" [icon: user, stereotype: "on the phone"]
login "Login" [tech: keycloak]
api "API" [tech: nestjs]
sessions "Sessions" [tech: redis]
accounts "Accounts" [tech: postgres]
person -> login [motion: dot]
login -> accounts [motion: dot]
login -> sessions [motion: dot]
person -> api [motion: dot]
api -> sessions [motion: dot]

animate walkthrough
  step person -> login : "The person writes the password"
  step login -> accounts, login -> sessions : "Login finds the account and opens a session" hold 3500ms
  step person -> api, api -> sessions : "From then on, the API asks only the sessions" hold 4s
```

![The drawing comes near to one part after another, with the rest pale, a point that travels in each arrow, and a text for each step](../images/en/animation-walkthrough.svg)

- A step with few pieces is seen nearer than a step with many.
- What no step names is always dim. Name the most important things.
- If you want to choose the place and the distance yourself, use the [camera](#move-the-view-with-a-camera).

## Pulse: it is alive

Use it for a system that never stops. There are no steps and no texts: the lines run.

```oak animated
architecture right format 4

style node [radius: 12, shadow: soft]
style edge [weight: 2.4]

meters "Meters" [icon: chip, stereotype: "in the street"]
readings "Readings" [tech: kafka]
totals "Totals" [tech: flink]
history "History" [icon: bucket, stereotype: "files"]
board "Dashboard" [tech: grafana]
meters -> readings [color: teal]
readings -> totals [color: blue]
readings -> history [color: gray, speed: slow]
totals -> board [color: amber, speed: fast]

animate pulse
```

![Meters that send readings, with dashes that run in all the arrows, slowly to the history and fast to the dashboard](../images/en/animation-pulse.svg)

`speed` in a connection says how fast it runs: `slow`, `normal` or `fast`. To leave one still, write `motion: none` in it.

## Scene: something happens

Use it to tell what happens. Everything is there from the start, and only what you write moves. The whole language of the scenes is in [Scenes](scenes.md).

```oak animated
architecture right format 4

packet order "Order" [shape: pill, color: teal, size: 20]
packet yes "Paid" [shape: pill, color: green, size: 20]
motion beat 500ms
  at 40% [scale: 1.1, ease: out]

style node [radius: 12, shadow: soft]
style edge [weight: 2]

shop "Shop" [tech: react]
api "Orders" [tech: nestjs]
bank "Bank" [icon: lock, stereotype: "outside"]
shop -> api
api -> bank

animate scene
  step : "The order asks the bank for the money" hold 3s
    send order shop -> api -> bank
      play beat on bank
  step : "The bank says yes, and the order is paid" hold 4s
    send yes bank -> api
      play beat on api
      set api [fill: "#e4f3e9", stroke: green, weight: 3]
```

![An order travels from the shop to the bank and the bank beats; then the word Paid comes back and the orders box turns green](../images/en/animation-scene.svg)

The same actions can play in the other presets too: see [actions with each preset](scenes.md#actions-with-each-preset).

## Steps of an animation

Each `step` goes indented below `animate`. They play in the order of the lines.

| I write | What it does |
|---|---|
| `step a, b` | shows these pieces, and the connections between the ones that are there |
| `step a -> b` | shows the two pieces and their connection |
| `step a -> b, b -> c` | shows a longer path |
| `step a : "Text"` | writes the text below the drawing while the step lasts |
| `step a -> b : "Text" hold 2s` | the same, and it stays 2 seconds |
| `step : "Text"` | only a text; it needs `format 2` or higher |

**Time.** How long a step lasts, from the simplest to the most complete:

| The step has | It lasts |
|---|---|
| only pieces | 1.7 seconds |
| pieces and a text | 2.6 seconds |
| [actions](scenes.md#the-actions-of-a-step) | what they last; the text does not make it longer |
| a `hold` | that time. If its actions last longer, what they last |

A time in the `animate` line makes all the steps longer or shorter, so that they fill it. If you want the exact time of each `hold`, do not write that one.

**What no step names.** In `build` it appears at the end, all together. In `walkthrough` it stays dim. In `scene` it is there, as everything else. Zones, lanes, namespaces, states with other states inside, and free shapes are always there, and a step cannot name them. An action [can](transitions.md#transitions-for-each-kind-of-piece).

**Without steps**, the engine follows the connections. If there are none, it goes from top to bottom.

**A message of a sequence** has no id, so use its place: `step steps.0` is the first one.

An id in a step that is not in the diagram is ignored, and the step still takes its time. The diagram is drawn, and `validate` gives a warning with the line.

## One arrow that moves

`motion` in a connection moves only that one, without any `animate` block.

```oak animated
architecture right format 4

style edge [weight: 2.4]
style .from [radius: 12, shadow: soft, fill: "#e0f2fe", stroke: blue]
style .to [radius: 12, shadow: soft]

sensor "Sensor" [icon: chip, class: from] @ 0,0
shop "Shop" [icon: store, class: from] @ 0,80
bank "Bank" [icon: lock, class: from] @ 0,160
cache "Cache" [icon: cache, class: from] @ 0,240
archive "Archive" [icon: file, class: from] @ 0,320
readings "Readings" [icon: stream, class: to] @ 420,0
orders "Orders" [icon: db, class: to] @ 420,80
alerts "Alerts" [icon: bell, class: to] @ 420,160
data "Data" [icon: db, class: to] @ 420,240
tape "Tape" [icon: history, class: to] @ 420,320
sensor -> readings : dashes [motion: dashes]
shop -> orders : dot [motion: dot, color: teal]
bank -> alerts : glow [motion: glow, color: amber]
cache -> data : dot, both ways [motion: dot, travel: both, color: green]
archive -> tape : none [motion: none, color: gray]
```

![Five arrows: one with dashes that run, one with a point that travels, one that lights up and down, one with a point that goes and comes back, and one that is still](../images/en/animation-motion.svg)

| Field | Values |
|---|---|
| `motion` | `dashes` run along the line, `dot` travels to the other end, `glow` lights the line up and down, `none` is always still |
| `speed` | `slow`, `normal` (the default), `fast` |
| `travel` | `forward`, `back`, `both`; it needs `format 2` or higher, and works with `dashes` and `dot` |

They work in the connections of flow, architecture and state, in the relations of er and class, and in [free arrows](shapes-and-comments.md#free-shapes).

What you write in an arrow wins over the preset:

| Preset | A connection with `motion` | The other connections |
|---|---|---|
| none | moves all the time | run too |
| `pulse` | moves all the time | run too |
| `build` | moves after it appears | appear and stay still |
| `walkthrough` | moves all the time, dim outside its step | are still |
| `scene` | moves all the time | are still |

- A free arrow moves only if it has `motion`. Then it moves all the time, never dim.
- `once` does not stop an arrow with `motion`.
- To see only one arrow move, use `build`, `walkthrough` or `scene`, or write `motion: none` in the others.
- `speed` without `motion` changes the speed of a connection that runs anyway: with `pulse` or without a preset.
- `speed` also changes a [packet](scenes.md#packets), but not an [animation of your own](scenes.md#your-own-animations): its time is on its line `motion`.
- You can write the words alone: `[dot, fast]`. Write the key for `motion: none` and `speed: normal`, because other fields know those words too.

## Move the view with a camera

`camera` is an action of a step: the drawing comes near to a piece, follows a packet or goes back. It needs `format 3` or higher.

```oak animated
architecture right format 4

packet alarm "!" [color: red, size: 24]
motion shake 450ms
  at 25% [x: -6]
  at 75% [x: 6]

style node [radius: 12, shadow: soft]
style edge [weight: 2]

web "Web" [tech: react] @ 0,0
api "API" [tech: nestjs] @ 240,0
queue "Queue" [tech: rabbitmq] @ 480,0
person "On call" [icon: user, stereotype: "at night"] @ 0,170
worker "Worker" [tech: python] @ 240,170
db "Orders" [tech: postgres] @ 480,170
web -> api
api -> queue
queue -> worker
worker -> db
worker -> person [color: red]

animate scene
  step : "The whole system" hold 1500ms
  step : "The worker stops" hold 3s
    camera worker [zoom: 2, over: 900ms]
      set worker [stroke: red, fill: "#fdecec", weight: 3]
      play shake on worker [times: 2]
  step : "The person on call gets the alarm" hold 3s
    camera follow alarm [zoom: 1.7]
    send alarm worker -> person [over: 1600ms, delay: 300ms]
  step : "And we see everything again" hold 3s
    camera all [over: 900ms]
```

![The drawing comes near to a worker that shakes and turns red, follows an alarm to the person on call, and goes back to the whole system](../images/en/animation-camera.svg)

| I write | What it does |
|---|---|
| `camera worker [zoom: 2]` | comes near to a piece. `zoom` goes from 1 to 4 |
| `camera follow alarm [zoom: 1.7]` | goes with a packet, while a `send` of the same step carries it |
| `camera all` | goes back to the whole drawing |

It takes 800 ms, or what you say with `over`. `cut` alone in the brackets changes at once: `camera all [cut]`. The texts of the steps do not move.

## Make a good animation

This one has one idea in each step, a reason for each colour, and time to read at the end:

```oak animated
architecture right format 4

packet ask "Product?" [shape: pill, color: teal, size: 20]
packet answer "Shoes" [shape: pill, color: green, size: 20]
transition arrive 600ms
  at 0% [y: 40, opacity: 0, blur: 4]
  at 70% [y: -4, opacity: 1, blur: 0]
motion joy 900ms [ripple: 2]
  at 40% [scale: 1.08]
effect good target
  play joy on target
  set target [fill: "#e4f3e9", stroke: green, weight: 3]

style node [radius: 12, shadow: soft]
style edge [weight: 2]

web "Web" [tech: react] @ 0,60
api "API" [tech: nestjs, stroke: green] @ 260,60
db "Products" [tech: postgres] @ 540,0
cache "Cache" [tech: redis, stroke: green] @ 540,130
web -> api
api -> db
api -> cache [color: green]

animate scene
  step : "1. Each visit asks the database, and it is slow" hold 4s
    send ask api -> db [over: 1500ms]
      send answer db -> api [over: 1500ms]
  step : "2. We put a cache next to it" hold 2800ms
    show cache [with: arrive]
      show api -> cache [with: draw]
  step : "3. Now the answer comes at once" hold 5s
    set db [opacity: 0.45, over: 500ms]
    set api -> db [opacity: 0.35, over: 500ms]
    send ask api -> cache [over: 500ms]
      send answer cache -> api [over: 500ms]
        run good on api
```

![A question goes slowly to the database and comes back; a cache appears from below; then the question goes to the cache, the answer is there at once and the API turns green](../images/en/animation-good.svg)

1. **Write the texts first.** If you can read the steps alone and understand the story, the movement is easy.
2. **One idea in each step.** One thing travels, or one thing changes. If the text has an “and also”, make two steps.
3. **From 3 to 6 steps**, and from 8 to 20 seconds in all. More than that is two animations, or [scenarios](interaction.md#scenarios-several-stories).
4. **One movement at a time.** The eye follows one thing. If two things start together, it must be because they happen together.
5. **Give time to read.** About 2.5 seconds for a short text, and 4 or 5 in the last step, before it starts again.
6. **Colours that mean something.** Green for “it is fine” and red for “it failed”, the same in all the drawing.
7. **Things leave when they do not matter.** Make them pale with `set db [opacity: 0.45]`, do not hide them.
8. **The still drawing must be good too.** Many people see only that one: on paper, or because they ask for [less motion](#when-a-person-asks-for-less-motion).

Sparks and jumps are for the most important moment. If each step has one, none is important.

## Play and stop an animation

In a page, a diagram that can move waits with a play button. To start at once, write `<pre class="oak" data-animated>`, or use `animated: true` in your code:

```ts
import { mount, render } from 'oak-format';

const text = `flow right format 4
a "Order"
b "Paid"
a -> b`;

const moving = await render(text, { animated: true });

const place = document.querySelector<HTMLElement>('#diagram');
if (place) {
  const viewer = mount(place, text);
  viewer.play('walkthrough');
}
console.log(moving.svg.length);
```

| Where | How it moves |
|---|---|
| your page, with `run` or `<oak-diagram>` | the play button; `animated` starts it |
| `mount` | the same, and `play()` and `stop()` from your code |
| an SVG file, with `render` and `animated: true` | alone, also inside an `<img>` or in a README. It has no buttons |
| a canvas, with `paint` | it does not move |
| a GIF or a video | the library does not make them. The [Oak editor](https://editor.openarchkit.dev) exports a diagram as GIF, WebP, WebM and MP4 |

- `play()` in the viewer uses the preset of the text. `play('build')` uses another one, and `play('scene')` plays only the actions. `stop()` ends it.
- The viewer has a play button if there is something to play: an `animate` block, an arrow with its own `motion` or `speed`, a piece with `motion`, or a connection with `carry`.
- After an animation with `once`, the same button plays it again.
- `controls: false` hides the buttons, and `interactive: false` leaves a drawing without zoom and without buttons. With `animated: true` it still moves.
- With texts in the steps, the drawing that moves is taller: they go in a band below it.

**Still drawings.** Without `animated`, and on a canvas, the drawing is whole and still. `motion`, `speed`, the packets, the actions and the texts of the steps are not in it. A piece that a step shows later is in it.

## When a person asks for less motion

Some people ask their computer for less motion, because it makes them feel sick or they cannot concentrate. For them nothing moves, and the viewer has no play button. They see the whole drawing, without the packets and without the texts of the steps.

You do not have to do anything for it to work, also in an SVG file. But write what is important in the diagram too, not only in the animation.

If nothing moves on your own computer, or the play button is not there, look at that setting first. In Windows it is Settings > Accessibility > Visual effects > Animation effects.
