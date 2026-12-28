# Amounts that split (sankey)

How an amount is shared out from one stage to the next. The wider the band, the bigger the amount. Use it for money, visits, orders or energy that splits and joins.

- [A first sankey](#a-first-sankey)
- [Stages and amounts](#stages-and-amounts)
- [Colours and direction](#colours-and-direction)
- [From data](#from-data)
- [Animate the flow](#animate-the-flow)
- [Traps](#traps)

## A first sankey

```oak
sankey right format 4
title "Where the orders go"
unit "$"
web "Web"
app "App"
card "Card"
transfer "Transfer"
paid "Paid" [color: green]
refused "Refused" [color: red]
web -> card : 420
web -> transfer : 180
app -> card : 260
card -> paid : 610
card -> refused : 70
transfer -> paid : 140
transfer -> refused : 40
```

![Bands that go from the web and the app to the card and the transfer, and from there to paid and refused](../../images/en/type-sankey.svg)

## Stages and amounts

| Line | What it is |
|---|---|
| `sankey right format 4` | the first line; `right` or `down`. It needs `format 3` or higher |
| `id "Title" [color: green]` | a stage |
| `a -> b : 420` | an amount from one stage to another; more than 0 |
| `unit "$"` | written with each number |

Each stage shows its amount and its share of the whole.

## Colours and direction

`color` takes `teal`, `green`, `amber`, `red`, `gray`, `blue` or `"#rrggbb"`. `down` draws the flow from top to bottom.

```oak
sankey down format 4
unit "k€"
sales "Sales" [color: blue]
web "Web" [color: "#7b4fc9"]
shop "Shop"
cost "Costs" [color: red]
profit "Profit" [color: green]
web -> sales : 60
shop -> sales : 40
sales -> cost : 70
sales -> profit : 30
```

![Bands from the web and the shop down to the sales, and from there to costs and profit](../../images/en/type-sankey-down.svg)

## From data

A [table of data](../data.md#a-table-of-data) can give the bands. `steps` has the column of each stage, and the columns become titles.

```oak
sankey right format 4
dataset orders "Orders"
  columns id number, city text, payment text, state text, total number
  row 1001, Santiago, Card, paid, 46
  row 1002, Temuco, Transfer, refused, 13
  row 1003, Temuco, Card, paid, 30
data orders [steps: [city, payment, state], sum: total, color: state]
```

![Bands from two cities to two ways to pay, and from there to paid and refused](../../images/en/type-sankey-data.svg)

| Field | What it says |
|---|---|
| `steps` | the columns of the stages, two or more |
| `sum`, `avg` or `count` | what is measured; only one of them |
| `color` | the column that gives the colour of the bands |

With `data`, you do not write stages or connections by hand.

## Animate the flow

```oak animated
sankey right format 4
unit "$"
web "Web"
card "Card"
paid "Paid" [color: green]
refused "Refused" [color: red]
web -> card : 610
card -> paid : 540
card -> refused : 70

animate build 6s
```

![The stages and the bands appear from left to right](../../images/en/type-sankey-play.svg)

## Traps

- The first line needs `format 3` or higher.
- The bands cannot go in a circle.

```oak invalid
sankey right format 4
a "Web"
b "Card"
a -> b : 3
b -> a : 1
```

```text
5:1 The flow cannot go back: a -> b -> a.
```
