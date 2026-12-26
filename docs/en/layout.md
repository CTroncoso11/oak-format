# Layout

The engine places everything. These are the ways to help it, from the smallest to the largest.

- [Direction and proportion](#direction-and-proportion)
- [Fixed positions](#fixed-positions)
- [Routes by hand](#routes-by-hand)

## Direction and proportion

```oak
flow right
aspect 1.8
a "One"
b "Two"
c "Three"
d "Four"
e "Five"
f "Six"
a -> b
b -> c
c -> d
d -> e
e -> f
```

![Six steps in more than one row](../images/en/layout-aspect.svg)

- `flow right` or `flow down` turns the whole drawing.
- `aspect` is the width divided by the height that you want. It breaks a long row into several. It works in flow, and in architecture without zones.
- The order of the lines also counts. If two arrows cross, change the order of the pieces.

## Fixed positions

```oak
architecture right
web "Web" @ 0,0
api "API" @ 280,0 locked
db "Database" @ 280,160
web -> api
api -> db
```

![Three boxes in the places that the text gives](../images/en/layout-positions.svg)

`@ x,y` at the end of the line fixes the top left corner of a piece. One unit is one pixel at 100 %. The other pieces are still placed by the engine.

- It works in flow, architecture, er, class and state.
- `locked` tells an editor not to move the piece. It does not change the drawing.
- You can also put all the positions together at the end:

```oak
architecture right
web "Web"
api "API"
web -> api

positions
  web 0, 0
  api 320, 80
```

![Two boxes placed by the positions block](../images/en/layout-positions-block.svg)

Start without positions. Add one only when you do not like the result.

## Routes by hand

```oak
architecture right
a "Orders" @ 0,0
b "Payments" @ 320,140
a -> b : over [exit: right, enter: top]
a -> b : under [via: [75 160], exit: bottom, enter: left, labelAt: 0.7]
```

![Two connections between Orders and Payments: one goes over and one goes under](../images/en/layout-routes.svg)

| Field | Values |
|---|---|
| `via` | the points where the line passes: `[x y, x y]`, 64 at most |
| `exit` | the side where it leaves: `top`, `right`, `bottom`, `left` |
| `enter` | the side where it arrives |
| `labelAt` | where the label goes on the line, from `0` (start) to `1` (end) |

They work in flow, architecture, state, er and class. Write the key: `exit: right`, not `right` alone.

Use `via` together with fixed positions. If the engine moves the pieces, the points stay where they are.

Keep the points between the pieces: the drawing is as large as its pieces, so a line that goes outside is cut. With [`format 2`](language.md#format-2) it is not cut: the drawing grows until the lines and their labels fit.
