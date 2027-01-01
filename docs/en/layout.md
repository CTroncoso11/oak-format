# Layout

The engine places everything. These are the ways to help it, from the smallest to the largest. Start with none of them and add one only when you do not like the result.

- [Direction and proportion](#direction-and-proportion)
- [The order of the lines](#the-order-of-the-lines)
- [Fixed positions](#fixed-positions)
- [The shape of a line](#the-shape-of-a-line)
- [Routes by hand](#routes-by-hand)
- [Traps](#traps)

## Direction and proportion

`right` or `down` on the first line turns the whole drawing. `aspect` is the width divided by the height that you want: it breaks a long row into several.

```oak
flow right format 4
aspect 1.8
a "Cart"
b "Address"
c "Payment"
d "Check"
e "Pack"
f "Send"
a -> b
b -> c
c -> d
d -> e
e -> f
```

![Six steps in more than one row](../images/en/layout-aspect.svg)

`aspect` works in flow, state, ER and class, and in architecture without zones.

## The order of the lines

The order in which you write pieces and connections counts. Here `yes` is written first, so it goes to the left. What you write first goes at the left or at the top, unless that crosses more lines. If two arrows cross, change the order of the lines.

```oak
flow down format 4
start order "Order"
pay "Charge the card"
decision ok "Paid?"
pack "Pack it" [icon: container]
sorry "Tell the customer" [icon: mail]
end done "Done"
order -> pay
pay -> ok
ok -> pack : yes
ok -> sorry : no
pack -> done
sorry -> done
```

![A flow from top to bottom with a decision that splits into two ways and joins again](../images/en/layout-order.svg)

## Fixed positions

`@ x,y` at the end of a line fixes the top left corner of a piece. One unit is one pixel at 100 %. The other pieces are still placed by the engine.

```oak
architecture right format 4
web "Web" @ 0,0
api "API" @ 280,0 locked
db "Database" @ 280,160
web -> api
api -> db
```

![Three boxes in the places that the text gives](../images/en/layout-positions.svg)

- It works in flow, architecture, er, class and state. The other types place everything alone.
- `locked` tells an editor not to move the piece. It does not change the drawing.

You can also put all the positions together at the end:

```oak
architecture right format 4
web "Web"
api "API"
web -> api

positions
  web 0, 0
  api 320, 80
```

![Two boxes placed by the positions block](../images/en/layout-positions-block.svg)

## The shape of a line

`route` says how a connection goes from one side to the other.

```oak
architecture right format 4
a "Shop" [tech: react] @ 0,0
b "ortho" @ 340,70
a -> b : ortho [route: ortho]
c "Shop" [tech: react] @ 0,190
d "curved" @ 340,260
c -> d : curved [route: curved]
e "Shop" [tech: react] @ 0,380
f "straight" @ 340,450
e -> f : straight [route: straight]
```

![Three connections: one with square corners, one curved and one straight](../images/en/layout-route-kinds.svg)

| `route` | The line |
|---|---|
| `ortho` | goes with square corners |
| `curved` | is a soft curve |
| `straight` | goes direct from one end to the other |

## Routes by hand

`exit` and `enter` choose the sides. `via` gives the points where the line passes.

```oak
architecture right format 4
orders "Orders" [tech: nestjs] @ 0,100
pay "Payments" [tech: nestjs] @ 340,100
orders -> pay : top [exit: top, enter: top]
orders -> pay : right to left [exit: right, enter: left]
orders -> pay : bottom, near the start [exit: bottom, enter: bottom, labelAt: 0.25]
```

![Three connections between two boxes: one goes over them, one straight across and one below](../images/en/layout-sides.svg)

```oak
architecture right format 4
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

They work in flow, architecture, state, er and class.

## Traps

- Write the key: `exit: right`, not `right` alone.
- Use `via` together with fixed positions. If the engine moves the pieces, the points stay where they are.
- A point far from the pieces is not cut: the drawing grows until it fits. Then the pieces look small, so keep the points near.
