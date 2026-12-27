# Animation

A diagram can show itself step by step, or have arrows that move. If you want packets that travel and boxes that change, read this page and then [Scenes](scenes.md).

- [The animate block](#the-animate-block)
- [Steps](#steps)
- [One arrow that moves](#one-arrow-that-moves)
- [Play it](#play-it)

## The animate block

```oak animated
architecture right
web "Web" [tech: react]
api "API" [tech: nestjs]
db "Orders" [tech: postgres]
web -> api : new order
api -> db : save

animate build 8s loop
  step web
  step web -> api : "The order arrives" hold 2s
  step api -> db : "We save it"
```

![Boxes and arrows that appear one after another, with a text below for each step](../images/en/animation.svg)

`animate [preset] [time] [loop|once]`. Every part is optional.

| Preset | What you see | Texts of the steps |
|---|---|---|
| `build` | the pieces appear one after another | yes |
| `walkthrough` | one step is near and bright, and the rest is dim; the lines stay in sight | yes |
| `pulse` | everything is there and the connections move | no |
| `scene` | everything is there and only the [actions of the steps](scenes.md) move | yes |

`scene` and the actions need `format 2` at the end of the first line.

The time is for one whole round: `8s` or `800ms`. `loop` repeats (the default) and `once` stops at the end. In `pulse` they do not change how the connections run: that has no end.

Without a preset, all the arrows run and the steps are not used. So if you write steps, write a preset too. Only a file with actions does not need it: it plays `scene`.

## Steps

Each `step` goes indented below `animate`. They play in the order of the lines.

| I write | What it does |
|---|---|
| `step a, b` | shows these pieces, and the connections between the ones that are there |
| `step a -> b` | shows the two pieces and their connection |
| `step a -> b, b -> c` | shows a longer path |
| `step a : "Text"` | writes the text below the drawing while the step lasts |
| `step a -> b : "Text" hold 2s` | the same, and it stays 2 seconds |

**Time.** Without `hold`, a step lasts 1.7 seconds, or 2.6 seconds if it has a text. A step with actions [lasts what they last](scenes.md#one-after-another-or-together). A time in the `animate` line makes all the steps longer or shorter, so that they fill it. If you want the exact time of each `hold`, do not write that one.

**What no step names.** In `build` it appears at the end, all together. In `walkthrough` it stays dim. In `scene` it is there, as everything else. Zones, lanes, namespaces, states with other states inside, and free shapes are always there, and a step cannot name them. An action [can](scenes.md#show-and-hide).

**Without steps**, the engine follows the connections. If there are none, it goes from top to bottom.

**A message of a sequence** has no id, so use its place: `step steps.0` is the first one.

An id in a step that is not in the diagram is ignored, and the step still takes its time. The diagram is drawn, and `validate` gives a notice with the line.

## One arrow that moves

```oak animated
flow right
shop "Shop"
api "Orders"
bank "Bank"
mail "Mail"
log "Log"
shop -> api : dashes [motion: dashes]
api -> bank : dot [motion: dot]
bank -> mail : glow [motion: glow]
mail -> log : none [motion: none]
```

![Four arrows: one with dashes that run, one with a dot that travels, one that glows and one that is still](../images/en/animation-motion.svg)

| Field | Values |
|---|---|
| `motion` | `dashes` run along the line, `dot` travels to the other end, `glow` lights the line up and down, `none` is always still |
| `speed` | `slow`, `normal` (the default), `fast` |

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

## Play it

```ts
import { mount, render } from 'oak-format';

const text = `flow right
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

- `render` with `animated: true` gives an SVG that moves alone, also inside an `<img>`.
- `play()` in the viewer uses the preset of the text. `play('build')` uses another one, and `play('scene')` plays only the actions. `stop()` ends it.
- The viewer has a play button if there is something to play: an `animate` block, an arrow with its own `motion` or `speed`, a piece with `motion`, or a connection with `carry`.
- With texts in the steps, the drawing that moves is taller: they go in a band below it.

**Still drawings.** Without `animated`, and on a canvas, the drawing is whole and still. `motion`, `speed`, the packets, the actions and the texts of the steps are not in it. A piece that a step shows later is in it.

**Less motion.** If a person asks the computer for less motion, nothing moves and the viewer has no play button. They see the whole drawing, without the packets and without the texts of the steps. So write what is important in the diagram too.

If nothing moves on your own computer, or the play button is not there, look at that setting first. In Windows it is Settings > Accessibility > Visual effects > Animation effects.
