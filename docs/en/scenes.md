# Scenes

A scene tells what happens in your diagram.

| I want… | Page |
|---|---|
| a ready movement for the whole drawing | [Animation](animation.md) |
| a piece that appears or disappears | [Transitions](transitions.md) |
| a piece that says something: success, error, alarm | [Effects](effects.md) |
| to decide each step: packets, texts and camera | **Scenes** |

A packet travels, a box beats when it arrives, a border turns green. Everything is there from the start, and only what you write moves.

In a new file, write [`format 4`](format4.md) at the end of the first line: all the actions work there. In an old one, `send`, `play`, `set`, `show` and `hide` need [`format 2`](language.md#format-2) or higher, `run` needs `format 4`, and the other actions need `format 3` or higher.

- [A first scene](#a-first-scene)
- [Packets](#packets)
- [Long ways and many packets](#long-ways-and-many-packets)
- [Your own animations](#your-own-animations)
- [The actions of a step](#the-actions-of-a-step)
- [Actions one after another, or together](#actions-one-after-another-or-together)
- [Show and hide](#show-and-hide)
- [Count a number](#count-a-number)
- [Write a text](#write-a-text)
- [Move the view](#move-the-view)
- [Messages of a sequence](#messages-of-a-sequence)
- [Actions with each preset](#actions-with-each-preset)
- [The drawing without movement](#the-drawing-without-movement)
- [Which change wins](#which-change-wins)
- [Names and limits](#names-and-limits)

## A first scene

```oak animated
architecture right format 4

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

In your page a scene waits for its play button. To make it start at once, write `<pre class="oak" data-animated>`. In code it is `render(text, { animated: true })`. More in [Play it](animation.md#play-and-stop-an-animation).

First you say what you will use: a packet and an animation. Then each `step` has its **actions**, indented below it.

An action that is more indented waits for the one above it. So the API beats **when** the order arrives.

A step can have only a text: write `step : "Text"`. The rest of a step, and the line `animate`, are in [Animation](animation.md).

## Packets

A packet is what travels along a connection.

```oak animated
flow right format 4

packet visit [size: 12, trail]
packet order "Order" [shape: pill, color: amber, size: 20]
packet money "$" [color: green, size: 24]
packet parcel [icon: own:box, shape: square, color: "#a8703a", size: 28]

icon box "<svg viewBox='0 0 24 24'><path d='M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10' fill='none' stroke='currentColor' stroke-width='2'/></svg>"

style node [radius: 12, shadow: soft]
style edge [weight: 2]

web "Web" [tech: react] @ 0,0
api "API" [tech: nestjs] @ 0,90
shop "Shop" [icon: store] @ 0,180
stock "Stock" [icon: warehouse] @ 0,270
users "Visitors" [icon: user] @ 420,0
bank "Bank" [icon: lock] @ 420,90
till "Till" [icon: payment] @ 420,180
home "Home" [icon: server] @ 420,270
web -> users : trail [carry: visit, every: 600ms, travel: back]
api -> bank : pill [carry: order]
shop -> till : circle [carry: money, every: 2s, speed: slow]
stock -> home : square [carry: parcel]
```

![Four arrows, one below another; in each one a packet passes again and again: points with a trail, ovals with the word Order, circles with a dollar sign and squares with a box](../images/en/scenes-packets.svg)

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

## Long ways and many packets

One `send` can cross several connections, and it can send several packets one after another.

```oak animated
architecture right format 4

packet order "Order" [shape: pill, color: amber, size: 20]
packet item [color: teal, size: 14, trail]

web "Web shop" [tech: react] @ 0,0
api "Orders API" [tech: nestjs] @ 290,0
queue "Queue" [tech: rabbitmq] @ 580,0
worker "Worker" [tech: docker] @ 580,170
db "Orders" [tech: postgres] @ 290,170
web -> api : POST
api -> queue : publish
queue -> worker : consume
worker -> db : save

animate scene
  step : "One order crosses the whole system" hold 4s
    send order web -> api -> queue -> worker -> db [over: 3200ms, ease: linear]
      set db [stroke: green, weight: 3]
  step : "Five items, one every 250 ms" hold 4s
    send item web -> api -> queue [count: 5, every: 250ms, over: 1600ms]
```

![An order travels through five boxes, and the database border turns green; then five small points go one behind the other to the queue](../images/en/scenes-long.svg)

| I write | What happens |
|---|---|
| `send order web -> api -> queue` | one packet goes through both connections, without stopping |
| `[over: 3200ms]` | the whole way takes this time; without it, 900 ms for each connection |
| `[count: 5, every: 250ms]` | five packets, one starts 250 ms after the one before; without them, 1 packet, and 200 ms |
| `[ease: linear]` | the same speed all the way; without it, `smooth` |

- A way has from 2 to 13 pieces.
- Each pair of neighbours needs a connection.

## Your own animations

```oak animated
architecture right format 4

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
| `scaleX`, `scaleY` | pieces and free shapes | the width or the height alone, `-4` to `4` |
| `blur`, `glow` | pieces and free shapes | it needs `format 4`: see [effects](effects.md) |
| `rotate` | pieces and free shapes | degrees, added to the turn that it has |
| `x`, `y` | pieces and free shapes | pixels to the right and down |
| `radius` | pieces and free shapes | the round corners |
| `shadowColor`, `shadowX`, `shadowY`, `shadowBlur`, `shadowOpacity` | pieces and free shapes | the shadow |
| `fill`, `stroke`, `textColor` | pieces | the colours |
| `color` | connections, relations, arrows and free shapes | the colour |
| `opacity` | all of them | from `0`, which nobody sees, to `1` |
| `weight` | all of them | how thick the line is |

One animation can be for pieces and for arrows: each one takes only what it knows. Zones, lanes and namespaces take only `opacity`, and only from the actions of a step. The colours, the shadow, `weight` and `radius` take the same values as in [styles](style-fields.md#who-takes-what).

`scaleX` and `scaleY` are the size of one side only, from `-4` to `4`, and need `format 3` or higher. A negative value turns the piece over, as a mirror. A motion can also have `burst`, from 4 to 40 sparks that leave the piece; it needs `format 3` or higher. [Effects](effects.md) has the colour and the figure of the sparks, rings, light and blur.

```oak animated
architecture right format 4

motion flip 900ms
  at 50% [scaleX: -1]
  at 100% [scaleX: 1]

motion squash 600ms
  at 30% [scaleX: 1.15, scaleY: 0.82]
  at 60% [scaleX: 0.93, scaleY: 1.08]

motion ring 900ms [burst: 14]
  at 40% [scale: 1.1]

coupon "Coupon" [icon: payment, fill: "#fff3d6"]
cart "Cart" [icon: server]
done "Order placed" [icon: check, fill: "#e4f3e9"]
coupon -> cart
cart -> done

animate scene
  step : "scaleX turns the box over" hold 1500ms
    play flip on coupon
  step : "scaleX and scaleY squash it" hold 1500ms
    play squash on cart [times: 2]
  step : "burst throws sparks" hold 2s
    play ring on done
```

![A coupon turns over, a cart is squashed two times and a green box throws sparks](../images/en/scenes-squash.svg)

`scale`, `scaleX`, `scaleY`, `rotate`, `x` and `y` move only the piece. Its arrows stay where they are.

## The actions of a step

These are all the actions. Each one is a line indented below a `step`.

| Action | What it does | Its own options | `over` without it | Needs format |
|---|---|---|---|---|
| `send order shop -> api -> db` | a packet travels | `count`, `every`, `ease` | 900 ms for each connection | 2 |
| `play beat on api` | plays an animation in a piece, or `on shop -> api` | `times` | the time of the animation | 2 |
| `set api [fill: green]` | changes the look, or a [meter](data.md#meters), until the round ends | `ease` | 250 ms | 2 |
| `show api, shop -> api` | makes them appear | `with`, `ease` | 400 ms | 2 |
| `hide api, shop -> api` | makes them disappear | `with`, `ease` | 400 ms | 2 |
| `count sales 0 -> 1000` | [a number goes up or down](#count-a-number) | `before`, `after`, `with`, `ease` | 1200 ms | 3 |
| `write api "Paid"` | [changes a text](#write-a-text) | `with`, `on` | 500 ms | 3 |
| `camera api` | [moves the view](#move-the-view) | `zoom`, `cut`, `ease` | 800 ms | 3 |
| `insert orders 1004, Hat, 20, paid` | [adds a row](data.md#actions-that-change-data) | | 400 ms | 3 |
| `update orders 1002 [state: paid]` | changes cells of a row | | 400 ms | 3 |
| `delete orders 1002` | takes a row away | | 400 ms | 3 |
| `select orders [state: paid]` | marks rows until the step ends | | 400 ms | 3 |
| `data order "POST /charges" [id: 7]` | [changes a packet](interaction.md#packets-with-fields) | | 250 ms | 3 |
| `value stock 2` | [changes a datum of a scenario](interaction.md#data-that-live-in-the-drawing) | | 400 ms | 3 |
| `run alert on db` | runs an [effect](effects.md) of yours | | the time of the effect | 4 |

The options go in brackets at the end. In `set` they go with the look: `set api [fill: green, over: 1s]`.

| Option | What it says | Without it |
|---|---|---|
| `delay` | how long it waits before it starts; all actions take it | nothing |
| `over` | how long it takes; all but `run` | the time of the table above |
| `ease` | how it goes, as [in an animation](#your-own-animations) | `smooth`; in `count`, `out` |
| `count`, `every` | how many packets, and the time between them | 1, and 200 ms |
| `times` | how many times it repeats | 1 |
| `with` | [how it appears](#show-and-hide), [how it counts](#count-a-number) or [how it writes](#write-a-text) | `fade`, `up`, `fade` |

- Every time has its unit: `over: 1s` or `over: 800ms`.
- `play`, `set` and `run` take one piece or one connection. `show` and `hide` take several.
- `set` changes the same properties as an animation, and four more that change at once: `line` and `dash`, in all but the relations of er and class; `shadow`, in pieces and free shapes; and `fillTo`, in pieces.
- A packet can go against the arrow: with `api -> db`, `send ok db -> api` works.
- If several connections join the same two pieces, you get the first one of the file that goes in the direction that you write. If there is none, you get the first one in the other direction.
- `send` needs connections, so it works in flow, architecture, state, er and class, and in [sequences](#messages-of-a-sequence) it needs `format 3` or higher. In the other types, actions work only on the [free shapes](shapes-and-comments.md#free-shapes).

## Actions one after another, or together

```oak animated
architecture right format 4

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
architecture right format 4

entry "Entry" [tech: lb]
v1 "Version 1" [tech: docker]
v2 "Version 2" [tech: docker]
entry -> v1
entry -> v2

animate scene
  step : "Version 2 appears" hold 2s
    show v2 [with: grow]
      show entry -> v2 [with: draw]
  step : "Version 1 disappears" hold 2s
    hide v1, entry -> v1 [with: slide-down]
```

![A box appears and its arrow is drawn; then another box and its arrow disappear](../images/en/scenes-show.svg)

If the first action of a piece is `show`, the piece is hidden from the start of the round.

An arrow does not disappear with its piece, and a piece does not disappear with its zone. Name them too, as here `entry -> v1`.

| `with` | What you see |
|---|---|
| `fade` | it appears or disappears little by little |
| `grow` | it grows from its centre, or shrinks to it |
| `draw` | the line is drawn; only for connections and free arrows |
| `slide-left`, `slide-right`, `slide-up`, `slide-down` | it moves a little to that side while it appears or disappears |

Only pieces and free shapes grow and slide. In a connection, a zone, a lane or a namespace, those look like `fade`.

With `format 4` you can also use here the name of a transition of your own. All of them are in [Transitions](transitions.md).

## Count a number

For sales, visits or anything that grows. `count piece from -> to` changes the number in the title of a box, or in the text of a free shape.

```oak animated
architecture right format 4

visits "0 visits" [tech: react, width: 210]
sales "$0 sold" [tech: nestjs, width: 210]
orders "0 orders" [tech: postgres, width: 210]
visits -> sales
sales -> orders

animate scene
  step : "The day of the sale" hold 4s
    count visits 0 -> 12480 [over: 2400ms]
    count sales 0 -> 8950 [with: wheel, before: "$", over: 2400ms]
    count orders 0 -> 318 [with: jump, over: 2400ms]
```

![Three boxes whose numbers grow: one counts up, one turns like an old counter and one counts and hops](../images/en/scenes-count.svg)

| Option | Values | Without it |
|---|---|---|
| `with` | `up`: the number counts; `wheel`: the digits turn; `jump`: it counts fast and the box hops | `up` |
| `before`, `after` | a text around the number: `before: "$"`, `after: " ms"` | nothing |
| `ease` | as in an animation | `out` |

- Only the number of the title changes, so write the title with its words: `"0 visits"`.
- The number takes the separators of the language of the drawing, and the decimals of the two ends.
- Give the box a `width` if the last number is much longer than the first one.

## Write a text

For a state that changes: waiting, paid, sent. `write piece "Text"` changes the small text of a box; with `on: title`, the title.

```oak animated
architecture right format 4

order "Order 1042" [tech: nestjs, stereotype: "Waiting", width: 220]
pay "Payment" [icon: payment, stereotype: "Not started", width: 220]
box "Parcel" [icon: cloud, stereotype: "In the store", width: 220]
order -> pay
pay -> box

animate scene
  step : "The bank is asked" hold 2s
    write order "Paying"
    write pay "Charging the card…" [with: type, over: 900ms]
  step : "The bank says yes" hold 2s
    write pay "Paid" [with: flip]
      write box "On its way" [with: type]
        write order "Ready to send"
  step : "The title changes too" hold 3s
    write order "Order 1042 done" [on: title, with: flip]
```

![Three boxes of an order whose small texts and title change: the payment is typed, turns over and ends as paid](../images/en/scenes-write.svg)

| Option | Values | Without it |
|---|---|---|
| `with` | `fade`: the old one disappears and the new one appears; `type`: letter by letter; `flip`: it turns over | `fade` |
| `on` | `title` or `subtitle` | `subtitle` |

- A free shape has only one text, and `write` changes it.
- `count` and `write` work in boxes and free shapes, not in connections, zones or lanes.
- A box without a small text keeps no place for it: give it one, as here with `stereotype`.

## Move the view

For a big diagram: come near to what is happening. The view never goes out of the drawing.

```oak animated
architecture right format 4

packet order "Order" [shape: pill, color: amber, size: 20]

web "Web shop" [tech: react]
api "Orders API" [tech: nestjs]
db "Orders" [tech: postgres]
queue "Queue" [tech: rabbitmq]
worker "Worker" [tech: docker]
mail "Mail" [icon: mail]
web -> api
api -> db
api -> queue
queue -> worker
worker -> mail

animate scene
  step : "camera api · to a piece" hold 1500ms
    camera api [zoom: 1.8]
  step : "camera follow order · with a packet" hold 500ms
    camera follow order [zoom: 1.8]
    send order api -> queue -> worker -> mail [delay: 800ms, over: 3s]
  step : "camera all · the whole drawing" hold 1500ms
    camera all
  step : "camera worker [cut] · at once" hold 1500ms
    camera worker [zoom: 2, cut]
  step : "and back" hold 2s
    camera all
```

![The view comes near to the API, goes with an order to the mail, shows the whole drawing and jumps to the worker](../images/en/scenes-camera.svg)

| I write | What you see |
|---|---|
| `camera api` | the view comes near to that piece |
| `camera follow order` | it goes with the packet of the next `send` of `order` |
| `camera all` | the whole drawing again |
| `[zoom: 1.8]` | how near, from 1 to 4; without it, 1.6 |
| `[cut]` | it changes at once, without the trip |

- The view stays until the next `camera`, or until the round ends.
- `follow` needs a `send` of that packet at the same time or later. Put a `delay` in the `send` so that the view arrives first.

## Messages of a sequence

A packet can travel along the messages of a [sequence](types/sequence.md), and `set` can mark who takes part. This needs `format 3` or higher.

```oak animated
sequence format 4

packet request "GET /cart" [shape: pill, color: amber, size: 20]
packet reply "200" [shape: pill, color: green, size: 20]
packet query [color: blue, size: 14, trail]

actor web "Web shop" [tech: react]
service api "Orders API" [tech: nestjs]
database db "Orders" [tech: postgres]

web -> api : asks for the cart
api -> db : reads the rows
db --> api : rows
api --> web : the cart

animate scene
  step : "The request goes in" hold 800ms
    send request web -> api
      set api [stroke: amber, weight: 3]
  step : "The database is asked" hold 800ms
    send query api -> db [count: 3, every: 250ms]
      send query db -> api
  step : "The answer comes back" hold 3s
    send reply api -> web
      set web [fill: "#e4f3e9", stroke: green]
```

![A request goes from the shop to the API, three points go to the database and back, and the answer turns the shop green](../images/en/scenes-sequence.svg)

- A `send` takes the next message between those two, in the order of the file. When there are no more, it starts again with the first one.
- An answer can go against a message: if there is no message in that direction, the packet goes back along the other one.

## Actions with each preset

The same actions can play in another preset of [`animate`](animation.md#the-animate-block):

| Preset | What you see |
|---|---|
| `scene` | everything is there, and only the actions move. The pieces that a step names itself, as in `step a, b`, change nothing |
| `build` | the pieces of a step and of its actions appear, and half a second later the actions start |
| `walkthrough` | the step is near and bright, and its actions play there |
| `pulse` | the connections move. It has no steps, so the actions do not play |
| none | the same as `scene`, if a step has actions |

`carry`, and `motion` in a piece, move in all of them, and `once` does not stop them. The same is true of an arrow with `motion: dot`, `dashes` or `glow`.

## The drawing without movement

A still drawing is the whole diagram as it is before the first action. All the pieces are there, also the ones that a `show` brings later. There are no packets and no texts of the steps.

A person who [asks for less motion](animation.md#play-and-stop-an-animation) sees the same. So the diagram must say what is important without its scene too.

## Which change wins

If two things change the same property of the same piece, you see the strongest. From the weakest:

1. Its own look, with its styles.
2. Its `motion`, the one that never stops.
3. `set`, `show` and `hide`, until the round ends.
4. `play`, only while it lasts. Then you see again what was below.

Of two that are equal, the one that starts later wins. When the round starts again, everything is as at the start.

## Names and limits

A name that does not exist, or a `send` between two pieces without a connection, does not stop the drawing. `render` tells you in [`warnings`](api.md#render) and `validate` gives it as a [problem](limits.md#common-errors), with its line. A packet without a definition is drawn as a point.

| What | Limit |
|---|---|
| one round with actions | up to 60 seconds |
| actions in a diagram | 200 |
| actions indented one below another | 8 levels |
| pieces in the way of one `send` | 13 |
| `count` of a `send`, `times` of a `play` | 600 |
| packets on the screen at the same time | 60 |
| size of a packet | 6 to 64 pixels |
| time of an animation | 100 ms to 60 s |
| points of an animation | 20 |
| `zoom` of the camera | 1 to 4 |

The other numbers are in [Limits](limits.md#limits-of-what-you-define).

Two complete scenes to copy are in the recipes: [an order that travels](recipes.md#send-an-order-as-a-packet) and [an alarm that pulses](recipes.md#show-an-alarm-that-pulses).
